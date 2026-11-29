// Message notifications. The output depends on where the page runs: Android bridge, desktop bridge, or the browser's Notification.
const TITLE_MAX = 80, BODY_MAX = 160, UNREAD_MAX = 9999, SETTINGS_KEY = 'tav-notify', DEFAULTS = { messages: true, sound: true };
export const clip = (text, max) => { const s = String(text ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim(); return s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s; };
export function notifySettings() {
  try { const v = JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}; return { messages: v.messages !== false, sound: v.sound !== false }; } catch { return { ...DEFAULTS }; }
}
export function setNotifySetting(name, value) { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...notifySettings(), [name]: !!value })); } catch {} }
export function createNotifier({ openChannel }) {
  let audio, lastTotal = -1;
  const warn = e => console.warn('Notificação:', e.message);
  const open = id => { if (typeof id === 'string' && id) openChannel(id); };
  const native = () => !!(window.rodaNotify?.postMessage || window.rodaDesktopNotify);
  const post = value => window.rodaNotify.postMessage(JSON.stringify(value));
  window.rodaDesktopNotify?.onOpen?.(open);
  window.addEventListener('roda-native-open-channel', e => open(e.detail));
  // Browsers only grant permission from a user gesture: ask on the first click while it is still undecided.
  const requestPermission = () => { if (!native() && typeof Notification !== 'undefined' && Notification.permission === 'default') void Notification.requestPermission(); };
  for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => { if (notifySettings().messages) requestPermission(); }, { once: true });
  return {
    requestPermission,
    notify({ channelId, title, body, silent = false }) {
      if (!notifySettings().messages) return;
      const m = { channelId, title: clip(title, TITLE_MAX), body: clip(body, BODY_MAX), silent: !!silent };
      if (window.rodaNotify?.postMessage) return post({ type: 'message', channelId, title: m.title, body: m.body, silent: m.silent });
      if (window.rodaDesktopNotify) return void Promise.resolve(window.rodaDesktopNotify.show(m)).catch(warn);
      if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
      const n = new Notification(m.title, { body: m.body, tag: 'tav-' + channelId, icon: '/logo.svg', silent: m.silent });
      n.onclick = () => { window.focus(); open(channelId); n.close(); };
    },
    setUnread(total) {
      const t = Math.min(total, UNREAD_MAX); if (t === lastTotal) return; lastTotal = t;
      if (window.rodaNotify?.postMessage) post({ type: 'unread', total: t }); else if (window.rodaDesktopNotify) void Promise.resolve(window.rodaDesktopNotify.setUnread?.(t)).catch(warn);
    },
    // A short "tlim": two quick notes, no audio file.
    chime() {
      const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx || !notifySettings().sound) return;
      audio ||= new Ctx(); void audio.resume?.();
      const t = audio.currentTime, osc = audio.createOscillator(), gain = audio.createGain();
      osc.frequency.setValueAtTime(988, t); osc.frequency.setValueAtTime(1319, t + 0.09);
      gain.gain.setValueAtTime(0.0001, t); gain.gain.linearRampToValueAtTime(0.08, t + 0.01); gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      osc.connect(gain); gain.connect(audio.destination); osc.start(t); osc.stop(t + 0.25);
    },
  };
}
