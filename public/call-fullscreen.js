let expanded, docked;
const IDLE_MS = 3000;
export function isCallFullscreen(container) { return expanded?.container===container||document.fullscreenElement===container; }
export function syncFullscreenButtons(container) {
  const full=isCallFullscreen(container);
  for(const b of container.querySelectorAll('[data-fullscreen]')){
    if(b.getAttribute('aria-pressed')===String(full))continue;
    const title=full?'Sair da tela cheia':'Tela cheia';b.title=title;b.setAttribute('aria-label',title);b.setAttribute('aria-pressed',String(full));b.replaceChildren();const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS(svg.namespaceURI,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('width','20');svg.setAttribute('height','20');svg.setAttribute('aria-hidden','true');path.setAttribute('d',full?'M9 3v6H3m12-6v6h6M3 15h6v6m6 0v-6h6':'M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6');path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','2');svg.append(path);b.append(svg);
  }
}

// The control bar lives outside the fullscreen element, so it moves in while the feed is fullscreen
// and fades out after a pause, coming back on mouse move, touch or key.
export function releaseCallControls() {
  if (!docked) return;
  const { bar, marker, container, listeners, timer } = docked;
  docked = null;
  clearTimeout(timer);
  for (const [type, listener] of Object.entries(listeners)) container.removeEventListener(type, listener, true);
  container.classList.remove('controls-idle');
  if(bar)marker.replaceWith(bar);
}
function dockCallControls(container) {
  releaseCallControls();
  const bar = document.getElementById('call-controls');

  const marker = document.createComment('call controls');
  if(bar){bar.before(marker);container.append(bar);}
  // Touch: the first tap on hidden controls only reveals them and a tap on the feed hides them.
  // Revealing before the tap ends would put a button under the finger and let it take the click.
  let touch = null;
  const wake = () => {
    if (touch?.hidden) return;
    container.classList.remove('controls-idle');
    clearTimeout(docked.timer);
    docked.timer = setTimeout(() => { if (!container.querySelector(':popover-open') && !container.querySelector('input:focus')) container.classList.add('controls-idle'); }, IDLE_MS);
  };
  const listeners = {
    pointerdown: event => { touch = event.pointerType === 'mouse' ? null : { hidden: container.classList.contains('controls-idle'), menu: !!document.querySelector(':popover-open') }; wake(); },
    pointermove: event => { if (event.pointerType === 'mouse') touch = null; wake(); },
    pointercancel: () => { touch = null; },
    keydown: () => { touch = null; wake(); },
    focusin: wake,
    click: event => {
      const tap = touch; touch = null;
      if (!tap) return;
      if (!tap.hidden && !tap.menu && !event.target.closest('button,select,[popover],.call-dock')) { clearTimeout(docked.timer); container.classList.add('controls-idle'); return; }
      wake();
    },
  };
  docked = { bar, marker, container, listeners, timer: 0 };
  for (const [type, listener] of Object.entries(listeners)) container.addEventListener(type, listener, true);
  wake();
}
let watching;
function watchNativeFullscreen() {
  if (watching) return;
  watching = true;
  document.addEventListener('keydown', event=>{if(event.key==='Escape'&&document.fullscreenElement?.classList.contains('videos'))document.exitFullscreen().catch(()=>{});});
  document.addEventListener('fullscreenchange', () => {
    const element = document.fullscreenElement;
    if (element?.classList.contains('videos')) dockCallControls(element); else releaseCallControls();
    for(const container of document.querySelectorAll('.videos'))syncFullscreenButtons(container);
  });
}
// Leaves both modes: an element kept in native fullscreen with nothing to show is a black screen.
export function closeCallFullscreen(container) {
  if (globalThis.document?.fullscreenElement === container) document.exitFullscreen().catch(() => {});
  if (expanded?.container !== container) return;
  const { marker, close, escape, overflow } = expanded;
  expanded = null;
  releaseCallControls();
  marker.replaceWith(container);
  container.classList.remove('call-expanded');
  close.remove();
  syncFullscreenButtons(container);
  document.body.style.overflow = overflow;
  document.removeEventListener('keydown', escape);
}
export async function openCallFullscreen(container) {
  if (expanded?.container === container) return closeCallFullscreen(container);
  if (document.fullscreenElement === container) return document.exitFullscreen();
  watchNativeFullscreen();
  if (container.requestFullscreen && document.fullscreenEnabled) {
    try { await container.requestFullscreen(); return; } catch { /* Android WebView may reject native fullscreen. */ }
  }
  if (expanded) closeCallFullscreen(expanded.container);
  if (!container.isConnected || !container.children.length) return;
  const marker = document.createComment('call position');
  container.before(marker);
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'call-expanded-close';
  close.textContent = '⊡';
  close.setAttribute('aria-label', 'Sair da tela cheia');
  close.title = 'Sair da tela cheia';
  close.onclick = () => closeCallFullscreen(container);
  const escape = event => { if (event.key === 'Escape') closeCallFullscreen(container); };
  expanded = { container, marker, close, escape, overflow: document.body.style.overflow };
  document.body.append(container);container.append(close);
  container.classList.add('call-expanded');
  document.body.style.overflow = 'hidden';
  document.addEventListener('keydown', escape);
  dockCallControls(container);
  syncFullscreenButtons(container);
}
