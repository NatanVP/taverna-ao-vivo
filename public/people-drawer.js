/** Share the live participant list between the desktop column and mobile drawer. */
export function createPeopleDrawer() {
  const toggle = document.querySelector('#people-toggle');
  const drawer = document.querySelector('#people-drawer');
  const panel = document.querySelector('.people-panel');
  const anchor = document.createComment('desktop participants');
  panel.before(anchor);
  const shell=document.querySelector('#app');
  let hidden=false;try{hidden=localStorage.getItem('roda-people-hidden')==='true';}catch{}
  function paint(){shell.classList.toggle('participants-hidden',hidden);toggle.setAttribute('aria-expanded',String(compact.matches?drawer.open:!hidden));toggle.setAttribute('aria-label',compact.matches?'Abrir participantes':hidden?'Mostrar participantes':'Esconder participantes');toggle.title=toggle.getAttribute('aria-label');toggle.setAttribute('aria-controls',compact.matches?'people-drawer':'people');if(compact.matches)toggle.setAttribute('aria-haspopup','dialog');else toggle.removeAttribute('aria-haspopup');}
  const compact = matchMedia('(max-width: 1100px)');
  const close = () => { if (drawer.open) drawer.close(); toggle.setAttribute('aria-expanded', 'false'); };
  const layout = () => {
    close();
    if (compact.matches) drawer.append(panel);
    else anchor.after(panel);
    paint();
  };
  toggle.addEventListener('click', () => {
    if (!compact.matches) {hidden=!hidden;try{localStorage.setItem('roda-people-hidden',String(hidden));}catch{}paint();return;}
    if (drawer.open) { close(); return; }
    drawer.showModal();
    toggle.setAttribute('aria-expanded', 'true');
    document.querySelector('#people-close').focus();
  });
  document.querySelector('#people-close').addEventListener('click', close);
  drawer.addEventListener('close', () => toggle.setAttribute('aria-expanded', 'false'));
  drawer.addEventListener('click', event => {
    if (event.target !== drawer) return;
    const bounds = drawer.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) close();
  });
  compact.addEventListener('change', layout);
  layout();
  return { close };
}
