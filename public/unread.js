// Unread counters per channel. The server keeps how far each person has read (GET /api/unread, POST /api/channels/:id/read);
// with an older server that has no such routes we count per device, in localStorage 'tav-read:<userId>'.
// A channel's number is `base` (what the last snapshot said) plus `live` (messages counted from the socket since, with their time).
const COUNTED_MAX = 500, FLUSH_MS = 250, RELOAD_MS = 150;
export function createUnread({ api, userId, onChange }) {
  const state = new Map(), counted = new Set(), pending = new Map(), key = 'tav-read:' + userId;
  let local = false, store = null, timer, reloadTimer, ids = [], loading = false, loads = 0, during = null, reloadAfterFlush = false;
  const blank = lastRead => ({ base: 0, live: [], lastRead });
  const entry = id => { let s = state.get(id); if (!s) state.set(id, s = blank(local ? store.ch[id] ?? store.base : 0)); return s; };
  const size = s => s.base + s.live.length;
  const total = () => [...state.values()].reduce((sum, s) => sum + size(s), 0);
  const changed = () => onChange(total());
  const remember = id => { counted.add(id); if (counted.size > COUNTED_MAX) counted.delete(counted.values().next().value); };
  const saveStore = st => { try { localStorage.setItem(key, JSON.stringify(st)); } catch {} };
  const readStore = () => { try { const v = JSON.parse(localStorage.getItem(key)); return v && typeof v.base === 'number' && v.ch && typeof v.ch === 'object' ? v : null; } catch { return null; } };
  // Fresh snapshot from the server; null when the routes are missing (older server) or fail. It counts exactly the messages
  // created before `at`, which tells socket messages it already includes apart from newer ones.
  async function fromServer() {
    try { const r = await api('/unread'), at = Number.isFinite(r.at) ? r.at : Infinity; return { at, next: new Map(Object.entries(r.channels).map(([id, v]) => [id, { ...blank(Number(v.lastRead)), base: Number(v.count) }])) }; } catch { return null; }
  }
  async function fromDevice() {
    // A channel that fails to load counts as empty; the next load retries.
    const lists = await Promise.all(ids.map(id => api(`/channels/${id}/messages?q=`).then(m => [id, m], () => [id, []])));
    // First run on this device: everything already there counts as read. Server timestamps, so a skewed local clock cannot matter.
    const st = readStore() ?? { base: Math.max(0, ...lists.flatMap(([, m]) => m.map(x => x.created))), ch: {} };
    const next = new Map(), seen = new Set();
    for (const [id, msgs] of lists) {
      const lastRead = st.ch[id] ?? st.base, fresh = msgs.filter(m => m.user_id !== userId && m.created > lastRead);
      next.set(id, { ...blank(lastRead), base: fresh.length }); for (const m of fresh) seen.add(m.id);
    }
    return { next, st, seen };
  }
  async function flush() {
    const batch = [...pending]; pending.clear();
    // A failed POST leaves the local number at zero; the next load() takes the server's word.
    await Promise.all(batch.map(([id, until]) => api(`/channels/${id}/read`, 'POST', { until }).catch(() => {})));
    if (reloadAfterFlush) { reloadAfterFlush = false; load(ids); }
  }
  // Socket messages and reads that land while the snapshot is in flight are kept in `during` and replayed on top of it.
  async function load(list) {
    ids = list; const run = ++loads; loading = true; during = { messages: [], reads: new Map(), remote: new Map() };
    try {
      const server = await fromServer(), device = server ? null : await fromDevice();
      if (run !== loads) return;
      const replay = during; during = null; loading = false;
      // The store is ready before the local mode is visible to entry().
      if (device) { store = device.st; saveStore(store); }
      local = !!device; counted.clear(); for (const id of device?.seen || []) remember(id); state.clear(); for (const [id, s] of (server || device).next) state.set(id, s);
      for (const m of replay.messages) {
        if (server ? !m.isNew || m.created < server.at : device.seen.has(m.id)) { remember(m.id); continue; }
        const s = entry(m.channel_id); if (m.created > s.lastRead && !counted.has(m.id)) { remember(m.id); s.live.push({ id: m.id, created: m.created }); }
      }
      for (const [id, at] of replay.remote) remoteRead(id, at);
      for (const [id, until] of replay.reads) {
        const s = state.get(id); if (s && until <= s.lastRead) continue;
        // The snapshot predates this read and its count may hold messages on both sides of the mark: ask again once it is saved.
        if (server && s?.base) reloadAfterFlush = true;
        applyRead(id, until);
      }
    } finally { if (run === loads) { loading = false; during = null; } }
    changed();
  }
  function applyRead(id, until) {
    const s = entry(id), advance = until > s.lastRead; if (!advance && !size(s)) return;
    // Messages newer than the mark (one that landed while a load was in flight) stay counted.
    s.base = 0; s.live = s.live.filter(x => x.created > until); if (advance) s.lastRead = until; changed();
    if (!advance) return;
    if (local) { store.ch[id] = s.lastRead; saveStore(store); return; }
    pending.set(id, Math.max(pending.get(id) ?? 0, until)); clearTimeout(timer); timer = setTimeout(flush, FLUSH_MS);
  }
  return {
    count: id => { const s = state.get(id); return s ? size(s) : 0; },
    // (Re)reads the counters, on login and after every reconnect.
    load,
    // A socket message for a channel nobody is looking at. True when it counted (so it should also notify).
    // With the new server only creation events (`isNew`) count; an older server cannot say, so edits and reactions
    // are recognised by `edited`, reactions and an id already counted.
    receive(m, isNew = false) {
      if (m.user_id === userId || counted.has(m.id)) return false;
      const fresh = isNew || (!m.edited && !m.reactions?.length);
      // Before the snapshot lands the mode is not known yet: keep every candidate and let load() decide.
      if (during && fresh) during.messages.push({ id: m.id, channel_id: m.channel_id, created: m.created, isNew });
      if (!isNew && (!local || !fresh)) return false;
      const s = entry(m.channel_id); if (m.created <= s.lastRead) return false;
      remember(m.id); s.live.push({ id: m.id, created: m.created }); changed(); return true;
    },
    markRead(id, until) { during?.reads.set(id, Math.max(during.reads.get(id) ?? 0, until)); applyRead(id, until); },
    remoteRead,
  };
  // Read on another device: just reflect it, never POST back. Messages newer than that mark stay counted; the snapshot part
  // cannot be told apart, so it is read again from the server.
  function remoteRead(id, lastRead) {
    const at = Number(lastRead); during?.remote.set(id, Math.max(during.remote.get(id) ?? 0, at));
    const s = entry(id); if (!(at > s.lastRead)) return;
    s.lastRead = at; s.live = s.live.filter(x => x.created > at);
    if (s.base && !local) { clearTimeout(reloadTimer); reloadTimer = setTimeout(() => load(ids), RELOAD_MS); }
    else s.base = 0;
    changed();
  }
}
