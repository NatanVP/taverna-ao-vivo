/** Local listening controls, shared by desktop, browser and Android. */
export function createParticipantMenu({ self, fill, profile }) {
  const panel = document.createElement('dialog');
  panel.className = 'participant-menu';
  panel.setAttribute('aria-label', 'Opções do participante');
  document.body.append(panel);
  let origin;
  const close = () => { if (panel.open) panel.close(); };
  panel.addEventListener('close', () => { if (origin?.isConnected) origin.focus({ preventScroll: true }); });
  panel.addEventListener('click', event => {
    const r = panel.getBoundingClientRect();
    if (event.target === panel && (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom)) close();
  });
  function open(target, x, y) {
    const id = target.dataset.callUser;
    if (!id || id === self()?.id) return;
    close(); origin = target;
    panel.replaceChildren();
    fill(id, panel);
    const button = document.createElement('button');
    button.type = 'button'; button.textContent = 'Ver perfil';
    button.onclick = () => { close(); profile(id); };
    panel.append(button);
    panel.style.left = '8px'; panel.style.top = '8px';
    panel.showModal();
    const r = panel.getBoundingClientRect();
    panel.style.left = `${Math.max(8, Math.min(x, innerWidth - r.width - 8))}px`;
    panel.style.top = `${Math.max(8, Math.min(y, innerHeight - r.height - 8))}px`;
  }
  document.addEventListener('contextmenu', event => {
    const target = event.target.closest('[data-call-user]');
    if (!target || target.dataset.callUser === self()?.id) return;
    event.preventDefault();
    const r = target.getBoundingClientRect();
    open(target, event.clientX || r.left, event.clientY || r.bottom);
  });
  // Native contextmenu supports keyboard and long press where the platform provides it.
  window.addEventListener('resize', close);
  return { close };
}
