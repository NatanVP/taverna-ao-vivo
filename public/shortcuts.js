// Soundboard shortcuts chosen by each person, saved on this device. Accelerators use Electron's
// format so the desktop app can register the same ones globally; elsewhere they work in focus.
const KEY = 'roda-sound-shortcuts';
const NAMED = { Space: 'Space', Enter: 'Enter', Tab: 'Tab', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', Insert: 'Insert', Delete: 'Delete', NumpadAdd: 'numadd', NumpadSubtract: 'numsub', NumpadMultiply: 'nummult', NumpadDivide: 'numdiv', NumpadDecimal: 'numdec' };

function keyName(code) {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^Numpad[0-9]$/.test(code)) return 'num' + code.slice(6);
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code)) return code;
  return NAMED[code] || null;
}
export function accelerator(e) {
  const key = keyName(e.code);
  if (!key) return null;
  return [e.ctrlKey && 'Control', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Super', key].filter(Boolean).join('+');
}
// Typing keys need Control, Alt or Super; alone (or with Shift) they would swallow text typed elsewhere.
export function allowed(accel) {
  const parts = accel.split('+'), key = parts.pop();
  return /^F\d+$|^num|^(Up|Down|Left|Right|Home|End|PageUp|PageDown|Insert|Delete)$/.test(key) || parts.some(p => p !== 'Shift');
}
export const matches = (e, accel) => !!accel && accelerator(e) === accel;
export function label(accel) { return accel ? accel.replace('Control', 'Ctrl').replace(/num(\d)/, 'Num $1').replaceAll('+', ' + ') : 'Sem atalho'; }
export function loadShortcuts() {
  try { const saved = JSON.parse(localStorage.getItem(KEY) || '{}'); return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {}; } catch { return {}; }
}
export function saveShortcut(id, accel) {
  const all = loadShortcuts();
  const conflict = accel && Object.keys(all).find(other => other !== id && all[other] === accel);
  if (conflict) return { ok: false, conflict };
  if (accel) all[id] = accel; else delete all[id];
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch {}
  globalThis.window?.dispatchEvent(new Event('roda-shortcuts-changed'));
  return { ok: true };
}

let recording = false;
// A button that records the next key combination for one shortcut.
export function shortcutControl({ id, nameOf, toast }) {
  const wrap = document.createElement('span'); wrap.className = 'shortcut-control';
  const button = document.createElement('button'); button.type = 'button'; button.className = 'shortcut-button';
  const paint = () => { const accel = loadShortcuts()[id]; button.textContent = accel ? label(accel) : 'Definir atalho'; button.title = accel ? 'Trocar atalho (Backspace remove)' : 'Definir atalho'; };
  button.onclick = () => {
    if (recording) return;
    // Global shortcuts are released while recording, so pressing a taken combination does not fire it.
    recording = true; window.dispatchEvent(new Event('roda-shortcuts-pause')); button.textContent = 'Aperte as teclas… (Esc cancela)'; button.classList.add('recording');
    const done = () => { recording = false; button.classList.remove('recording'); window.removeEventListener('keydown', listen, true); paint(); window.dispatchEvent(new Event('roda-shortcuts-changed')); };
    const listen = e => {
      e.preventDefault(); e.stopPropagation();
      if (e.code === 'Escape') return done();
      if (e.code === 'Backspace') { saveShortcut(id, null); return done(); }
      const accel = accelerator(e); if (!accel) return;
      if (!allowed(accel)) { toast('Combine com Ctrl, Alt ou Super, ou use F1–F24, o teclado numérico ou as setas.'); return done(); }
      const result = saveShortcut(id, accel);
      if (!result.ok) toast(`${label(accel)} já é o atalho de ${nameOf(result.conflict)}.`);
      done();
    };
    window.addEventListener('keydown', listen, true);
  };
  window.addEventListener('roda-shortcuts-changed', () => { if (button.isConnected && !recording) paint(); });
  paint(); wrap.append(button); return wrap;
}

// The desktop app registers shortcuts with the system (they work while gaming). In the browser, on
// Android, or for a shortcut the system refused, the page listens for the keys itself while in focus.
export function startShortcuts({ play, stop, toast }) {
  let active = false, revision = 0;
  const run = id => { if (active && !recording) return id === 'stop' ? stop() : play(id); };
  const bridge = window.rodaShortcuts;
  let global = new Set(), refused = '';
  async function sync(list) {
    const rev = ++revision; global = new Set();
    try {
      const { failed = [] } = await bridge.set(list) || {};
      if (rev !== revision) return;
      global = new Set(list.map(x => x.id).filter(id => !failed.includes(id)));
      const names = list.filter(x => failed.includes(x.id)).map(x => label(x.accelerator)).join(', ');
      if (names && names !== refused) toast(`O sistema não liberou o atalho ${names}. Ele continua valendo com o TAV em foco.`);
      refused = names;
    } catch { if (rev === revision) global = new Set(); }
  }
  const all = () => active && !recording ? Object.entries(loadShortcuts()).filter(([, a]) => typeof a === 'string').map(([id, accelerator]) => ({ id, accelerator })) : [];
  if (bridge) {
    bridge.onTrigger(id => run(id));
    window.addEventListener('roda-shortcuts-changed', () => sync(all()));
    window.addEventListener('roda-shortcuts-pause', () => sync([]));
    sync(all());
  }
  window.addEventListener('keydown', e => {
    if (!active || recording || e.repeat) return;
    const t = e.target; if (t?.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t?.tagName)) return;
    const all = loadShortcuts(), id = Object.keys(all).find(id => !global.has(id) && matches(e, all[id]));
    if (!id) return;
    e.preventDefault(); run(id);
  });
  return value => { const next = !!value; if (active === next) return; active = next; if (bridge) void sync(all()); };
}
