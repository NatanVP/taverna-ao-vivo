const paths = {
  cameraSwitch: '<rect x="3" y="5" width="18" height="15" rx="3"/><path d="m8 5 2-3h4l2 3M8 12a4 4 0 0 1 7-2l2 2m0-4v4h-4M16 15a4 4 0 0 1-7 2l-2-2m0 4v-4h4"/>',
  mug: '<path d="M4 8h12v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8ZM16 9h2a3 3 0 0 1 0 6h-2M7 3v2M11 2v3"/>',

  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/>',
  headphones: '<path d="M3 14v-3a9 9 0 0 1 18 0v3"/><rect x="3" y="12" width="4" height="9" rx="2"/><rect x="17" y="12" width="4" height="9" rx="2"/>',
  camera: '<rect x="2" y="5" width="14" height="14" rx="3"/><path d="m16 10 6-4v12l-6-4"/>',
  screen: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4M12 13V7m-3 3 3-3 3 3"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  hangup: '<path d="M3 15a1.5 1.5 0 0 1-1-1.4V11c5-6 15-6 20 0v2.6a1.5 1.5 0 0 1-1 1.4l-4-1a1.5 1.5 0 0 1-1-1.4V10a13 13 0 0 0-8 0v2.6A1.5 1.5 0 0 1 7 14Z"/>',
  settings: '<path d="M4 7h16M4 17h16"/><rect x="7" y="4" width="4" height="6" rx="1"/><rect x="14" y="14" width="4" height="6" rx="1"/>',
  people: '<circle cx="9" cy="7" r="3"/><path d="M2 21v-2a7 7 0 0 1 14 0v2M16 4a3 3 0 0 1 0 6M19 14a5 5 0 0 1 3 5v2"/>',
  sound: '<path d="M9 18V5l11-2v13M9 9l11-2"/><ellipse cx="6" cy="18" rx="3" ry="3"/><ellipse cx="17" cy="16" rx="3" ry="3"/>',
  record: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3" fill="currentColor" stroke="none"/>',
  speakerphone: '<rect x="4" y="2" width="10" height="20" rx="2.5"/><path d="M8 18h2M17.5 9a4 4 0 0 1 0 6M20 6.5a8 8 0 0 1 0 11"/>',
  room: '<path d="M11 5 6 9H3v6h3l5 4Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
  signal: '<path d="M5 20v-4M10 20v-8M15 20V8M20 20V4"/>',
};

export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.dataset.icon = name;
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  // Only static, local icon markup is used here.
  svg.innerHTML = paths[name] + '<path class="icon-slash" d="m3 3 18 18"/>';
  return svg;
}

export function createCallControls() {
  const toolbar = document.querySelector('#call-controls');
  const menu = document.querySelector('#call-more-menu');
  const more = document.querySelector('#call-more');
  for (const button of document.querySelectorAll('.call-control, .call-menu button')) {
    button.prepend(icon(button.dataset.icon));
    if (button.classList.contains('call-control')) button.dataset.label = button.getAttribute('aria-label');
  }
  const indicator = document.createElement('span');
  indicator.className = 'call-recording-dot';
  indicator.setAttribute('aria-hidden', 'true');
  more.append(indicator);

  const opened = () => menu.matches(':popover-open');
  const items = () => [...menu.querySelectorAll('button')].filter(b => !b.hidden && !b.disabled);
  function position() {
    if (!opened()) return;
    const rect = more.getBoundingClientRect();
    menu.style.maxHeight = `${Math.max(100, innerHeight - 24)}px`;
    const width = menu.offsetWidth, height = menu.offsetHeight;
    menu.style.left = `${Math.max(12, Math.min(innerWidth - width - 12, rect.right - width))}px`;
    const above = rect.top - height - 12;
    menu.style.top = `${above >= 12 ? above : Math.max(12, Math.min(innerHeight - height - 12, rect.bottom + 12))}px`;
  }
  function close() { if (opened()) menu.hidePopover(); }
  more.addEventListener('click', e => {
    e.preventDefault();
    menu.togglePopover();
    more.setAttribute('aria-expanded', String(opened()));
    position();
  });
  menu.addEventListener('toggle', () => {
    more.setAttribute('aria-expanded', String(opened()));
    if (opened()) position();
  });
  // Close before a menu action opens a dialog or a system capture picker.
  menu.addEventListener('click', e => { if (e.target.closest('button')) close(); }, true);
  more.addEventListener('keydown', e => {
    if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault(); if (!opened()) menu.showPopover(); position();
      const list = items(); (e.key === 'ArrowDown' ? list[0] : list.at(-1))?.focus({ preventScroll: true });
    }
  });
  menu.addEventListener('keydown', e => {
    const list = items(), index = list.indexOf(document.activeElement);
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
      e.preventDefault();
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : (index + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
      list[next]?.focus({ preventScroll: true });
    } else if (e.key === 'Escape') { e.preventDefault(); close(); more.focus({ preventScroll: true }); }
    else if (e.key === 'Tab') { close(); more.focus({ preventScroll: true }); }
  });
  window.addEventListener('resize', position);
  document.querySelector('#call-panel').addEventListener('scroll', position);

  function state(id, label, enabled, muted = false) {
    const button = document.getElementById(id);
    if (button.getAttribute('aria-label') !== label) {
      button.setAttribute('aria-label', label);
      button.dataset.label = label;
    }
    button.setAttribute('aria-pressed', String(enabled));
    button.classList.toggle('enabled', enabled);
    button.classList.toggle('is-muted', muted);
  }
  return {
    update(call) {
      const micOn = !!call.mic?.getAudioTracks()[0]?.enabled;
      state('mic-toggle', micOn ? 'Silenciar microfone' : 'Ativar microfone', micOn, !micOn);
      state('deafen-toggle', call.deafened ? 'Ativar áudio' : 'Desativar áudio', !call.deafened, call.deafened);
      state('camera-toggle', call.camera ? 'Desligar câmera' : 'Ligar câmera', !!call.camera);
      state('screen-toggle', call.screen ? 'Parar compartilhamento' : 'Compartilhar tela', !!call.screen);
      document.querySelector('#camera-switch').hidden = !call.camera || !(window.rodaCall?.postMessage || /Android|iPhone|iPad/i.test(navigator.userAgent));
      document.querySelector('#camera-switch').disabled = call.pendingCapture.has('camera');
      document.querySelector('#change-screen').hidden = !call.screen;
      const recording = document.querySelector('#call-recording');
      recording.querySelector('span').textContent = call.recording ? 'Parar e salvar gravação' : 'Gravar';
      recording.classList.toggle('is-recording', !!call.recording);
      more.classList.toggle('is-recording', !!call.recording);
      more.setAttribute('aria-label', call.recording ? 'Mais opções · Gravação em andamento' : 'Mais opções');
      more.dataset.label = more.getAttribute('aria-label');
      if (toolbar.hidden) close(); else position();
    },
  };
}
// Shown while a dropped call waits to come back. It ships with files that are always loaded: when it is needed the network is down.
export function createCallRejoinStatus({before,cancel}){
 const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const box=node('section');box.id='call-rejoin-status';box.hidden=true;box.setAttribute('aria-label','Retorno à chamada');const info=node('div'),title=node('strong','Reconectando à chamada'),attempt=node('span'),remaining=node('span'),button=node('button','Cancelar retorno');attempt.id='rejoin-attempt';attempt.setAttribute('role','status');remaining.id='rejoin-remaining';button.type='button';button.onclick=cancel;info.append(title,attempt,remaining);box.append(info,button);before.before(box);let current=null,timer;
 function paint(){if(!current)return;const text=`Tentativa ${Math.max(1,current.attempt)} · ${current.phase||'aguardando conexão'}`;if(attempt.textContent!==text)attempt.textContent=text;const seconds=Math.max(0,Math.ceil((current.deadline-Date.now())/1000));remaining.textContent=`Tempo restante: ${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;}
 return{update(state){box.hidden=!state;if(!state){current=null;clearInterval(timer);timer=null;return;}current=state;paint();if(!timer)timer=setInterval(paint,1000);}};
}
