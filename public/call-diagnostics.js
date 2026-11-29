// Call diagnostics, to investigate audio that drops with the screen off. Numbers and states only: no audio, no
// messages and no names besides the start of each peer id. Loaded on demand, when a call starts or in Settings.
export const INTERVAL = 2000, MAX_SAMPLES = 900; // about 30 minutes
// Voice is played through Web Audio with the element muted, and Chromium then reports zero level and energy for
// what arrives: the level is measured on the device, over windows that cover the time between reads.
const METER_MS = 300, METER_SIZE = 16384, QUIET = 0.001;
const GAP_MS = 6000, RESUME_MS = 300000, MAX_EVENTS = 300, CURRENT = 'tav-diag-current', PREVIOUS = 'tav-diag-previous';
const EVENTS = { document: ['visibilitychange', 'freeze', 'resume'], window: ['pagehide', 'pageshow', 'online', 'offline', 'roda-native-audio-route', 'roda-native-mute', 'roda-native-deafen', 'roda-native-hangup', 'roda-native-call-error'] };
const read = (store, key) => { try { return JSON.parse(store.getItem(key) || 'null'); } catch { return null; } };
const lastTime = s => s.end || s.samples.at(-1)?.t || s.start;

export function addSample(session, sample) { session.samples.push(sample); while (session.samples.length > MAX_SAMPLES) session.samples.shift(); }

// The current record and the one before it. Coming back to the same room within a few minutes continues the record.
export function openSession(store, room, now = Date.now()) {
  const saved = read(store, CURRENT), resumed = !!saved?.samples?.length && saved.room === room && now - lastTime(saved) < RESUME_MS;
  const session = resumed ? saved : { v: 1, room, start: now, samples: [], events: [] };
  const left = resumed && !!session.end; delete session.end;
  let older = !resumed && saved?.samples?.length ? saved : null;
  const save = () => {
    if (!session.samples.length) return; // an empty record never pushes a real one out
    try {
      if (older) { store.setItem(PREVIOUS, JSON.stringify(older)); older = null; }
      store.setItem(CURRENT, JSON.stringify(session)); return;
    } catch {}
    // No room: the older call goes first, then the oldest samples of this one.
    older = null; try { store.removeItem(PREVIOUS); } catch {}
    for (;;) {
      try { store.setItem(CURRENT, JSON.stringify(session)); return; } catch { if (session.samples.length <= 1) return; session.samples.splice(0, Math.ceil(session.samples.length / 4)); }
    }
  };
  return { session, resumed, left, save };
}
export function loadSessions(store = localStorage) { return [read(store, PREVIOUS), read(store, CURRENT)].filter(s => s?.samples?.length); }

export function analyze(session) {
  const samples = session.samples, result = { durationMs: samples.length ? samples.at(-1).t - samples[0].t : 0, samples: samples.length, rejoins: samples.filter(s => s.r).length, gaps: [], noPackets: [], silent: [], suspended: [] };
  const runs = new Map(), voice = peer => peer?.in?.filter(i => i.src === 'voz') || [], total = (list, key) => list.reduce((sum, i) => sum + (i[key] || 0), 0);
  // Consecutive flagged steps make a period; a gap or a return to the call ends it.
  const flag = (list, name, step, segment, from, to, speaking = false) => {
    const key = list + ':' + name, run = runs.get(key);
    if (run && run.step === step - 1 && run.segment === segment) { run.step = step; run.to = to; run.count++; run.speaking ||= speaking; } else runs.set(key, { list, name, step, segment, from, to, speaking, count: 1, done: run ? [...run.done, run] : [] });
  };
  let segment = 0;
  samples.forEach((b, i) => {
    const a = samples[i - 1], broken = !!a && (b.t - a.t > GAP_MS || !!b.r);
    if (broken) {
      segment++;
      if (!b.r) result.gaps.push({ at: a.t, ms: b.t - a.t, monoMs: b.p > a.p ? b.p - a.p : null, hidden: a.vis === 0 || session.events.some(e => e.vis === 0 && e.t >= a.t && e.t <= b.t) });
    }
    for (const name of ['playback', 'mic']) if (b.ctx?.[name] && b.ctx[name] !== 'running') flag('suspended', name, i, segment, b.t, b.t);
    if (!a || broken) return;
    for (const peer of b.peers || []) {
      const before = voice(a.peers?.find(p => p.id === peer.id)), after = voice(peer);
      if (!before.length || !after.length || !total(before, 'pr')) continue;
      if (total(after, 'pr') <= total(before, 'pr')) flag('noPackets', peer.id, i, segment, a.t, b.t);
      else if (peer.pm !== 0 && (peer.heard !== undefined ? peer.heard < QUIET
        // Without a measurement, statistics only count if they have ever moved.
        : total(before, 'energy') > 0 && total(after, 'energy') - total(before, 'energy') <= 1e-9 && Math.max(...after.map(v => v.level || 0)) < 1e-4)) flag('silent', peer.id, i, segment, a.t, b.t, peer.speaking === 1);
    }
  });
  for (const last of runs.values()) for (const run of [...last.done, last]) {
    if (run.count < 2) continue;
    if (run.list === 'suspended') result.suspended.push({ context: run.name, from: run.from, ms: run.to - run.from + INTERVAL });
    else result[run.list].push({ peer: run.name, from: run.from, ms: run.to - run.from, ...(run.list === 'silent' ? { speaking: run.speaking } : {}) });
  }
  for (const list of [result.noPackets, result.silent, result.suspended]) list.sort((x, y) => x.from - y.from);
  return result;
}

const time = t => new Date(t).toLocaleTimeString('pt-BR');
const span = ms => { const s = Math.round(ms / 1000); return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`; };
const longest = list => list.reduce((a, b) => b.ms > a.ms ? b : a);
const periods = n => n === 1 ? '1 período' : `${n} períodos`;
export function summaryLines(summary) {
  const { gaps, noPackets, silent, suspended } = summary, lines = [`Duração: ${span(summary.durationMs)} (${summary.samples} amostras).`];
  if (gaps.length) { const g = longest(gaps); lines.push(`Buracos (o app ficou parado): ${gaps.length}; o maior, de ${span(g.ms)}, às ${time(g.at)}${g.hidden ? ', com a tela apagada ou o app em segundo plano' : ''}.`); }
  for (const [list, title] of [[noPackets, 'Sem áudio chegando'], [silent, 'Áudio chegando mudo']]) if (list.length) {
    // A quiet person also sends near-silence: periods in which their device said they were talking come first.
    const talking = list.filter(p => p.speaking), p = longest(talking.length ? talking : list), who = `da pessoa ${p.peer} às ${time(p.from)}`;
    lines.push(talking.length ? `${title}: ${periods(list.length)}; ${talking.length} enquanto a pessoa aparecia falando, o maior de ${span(p.ms)}, ${who}.` : `${title}: ${periods(list.length)}; o maior, de ${span(p.ms)}, ${who}${list === silent ? ' (pode ser só a pessoa calada)' : ''}.`);
  }
  if (suspended.length) { const p = longest(suspended); lines.push(`Áudio do aparelho suspenso: ${periods(suspended.length)}; o maior, de ${span(p.ms)} (${p.context === 'mic' ? 'microfone' : 'saída'}) às ${time(p.from)}.`); }
  if (summary.rejoins) lines.push(`Saiu e voltou à chamada: ${summary.rejoins} ${summary.rejoins === 1 ? 'vez' : 'vezes'}.`);
  if (!gaps.length && !noPackets.length && !silent.length && !suspended.length) lines.push('Nenhum buraco, silêncio ou saída suspensa detectado.');
  return lines;
}

export function diagnosticsFile(sessions, date = new Date()) {
  const two = n => String(n).padStart(2, '0'), agent = globalThis.navigator?.userAgent || '';
  const device = { androidApp: !!globalThis.window?.rodaCall, mobile: /Android|iPhone|iPad/i.test(agent), android: Number(agent.match(/Android (\d+)/)?.[1]) || null, chrome: Number(agent.match(/Chrome\/(\d+)/)?.[1]) || null };
  return {
    name: `diagnostico-chamada-${date.getFullYear()}${two(date.getMonth() + 1)}${two(date.getDate())}-${two(date.getHours())}${two(date.getMinutes())}.json`,
    content: JSON.stringify({ app: 'TAV', format: 1, generatedAt: date.toISOString(), device, sessions: sessions.map(({ room, ...session }) => ({ ...session, summary: analyze(session) })) }),
  };
}

const short = id => String(id || '').slice(0, 8);
async function peerNumbers(peer) {
  const out = { id: short(peer.id), conn: peer.pc.connectionState, ice: peer.pc.iceConnectionState, pm: peer.media?.mic ? 1 : 0, speaking: peer.media?.speaking ? 1 : 0, sent: 0, in: [] };
  try {
    const stats = await peer.pc.getStats(), all = [...stats.values()];
    const screen = new Set([...peer.streams].filter(([id]) => peer.labels.get(id) === 'screen').flatMap(([, stream]) => stream.getAudioTracks().map(t => t.id)));
    for (const r of all) {
      if (r.type === 'inbound-rtp' && r.kind === 'audio') out.in.push({ src: screen.has(r.trackIdentifier) ? 'tela' : 'voz', pr: r.packetsReceived || 0, br: r.bytesReceived || 0, lost: r.packetsLost || 0, jitter: r.jitter || 0, samples: r.totalSamplesReceived || 0, concealed: r.concealedSamples || 0, silentConcealed: r.silentConcealedSamples || 0, level: r.audioLevel || 0, energy: r.totalAudioEnergy || 0 });
      else if (r.type === 'outbound-rtp' && r.kind === 'audio') out.sent += r.packetsSent || 0;
      else if (r.type === 'media-source' && r.kind === 'audio') { out.micLevel = Math.round((r.audioLevel || 0) * 10000) / 10000; out.micEnergy = Math.round((r.totalAudioEnergy || 0) * 10000) / 10000; }
    }
    const selected = all.find(r => r.type === 'transport' && r.selectedCandidatePairId)?.selectedCandidatePairId;
    const pair = (selected && stats.get(selected)) || all.find(r => r.type === 'candidate-pair' && r.nominated);
    if (pair) { out.pair = pair.state; out.rtt = pair.currentRoundTripTime ?? null; }
  } catch {}
  return out;
}
async function collect(call) {
  const sample = { t: Date.now(), p: Math.round(performance.now()), vis: document.visibilityState === 'visible' ? 1 : 0, foc: document.hasFocus() ? 1 : 0 };
  const sent = call.mic?.getAudioTracks()[0], microphone = call.mic?.rodaMicrophone, raw = microphone?.raw?.getAudioTracks()[0];
  Object.assign(sample, { mute: sent?.enabled ? 0 : 1, deaf: call.deafened ? 1 : 0, ptt: call.settings.ptt ? 1 : 0, mic: { sent: sent?.readyState || 'none', raw: raw?.readyState || 'none', rawMuted: raw?.muted ? 1 : 0 }, ctx: {} });
  for (const [name, context] of [['playback', call.playback?.context], ['mic', microphone?.context], ['sounds', call.sounds?.context], ['recording', call.recording?.context]]) if (context) sample.ctx[name] = context.state;
  const sink = call.playback?.context?.sinkId; if (sink !== undefined) sample.sink = sink ? 'escolhida' : 'padrão';
  sample.media = [...document.querySelectorAll('#videos video, #videos audio')].flatMap(m => { const key = m.closest('.video-tile')?.dataset.key || ''; return key.startsWith('local') ? [] : [{ peer: short(key), tag: m.tagName.toLowerCase(), paused: m.paused ? 1 : 0, muted: m.muted ? 1 : 0, volume: Math.round(m.volume * 100) / 100, ready: m.readyState, sink: m.sinkId ? 1 : 0 }]; });
  if (window.rodaCall?.postMessage) sample.android = { callActive: call.room || call.joining || call.rejoining ? 1 : 0, speaker: call.settings.speakerphone ? 1 : 0 };
  sample.peers = await Promise.all([...call.peers.values()].map(peerNumbers));
  return sample;
}

// Peak level of each person's voice as it enters the playback graph, since the last sample. Only the number is kept.
function voiceMeter(call) {
  const taps = new Map(), peaks = new Map(), data = new Float32Array(METER_SIZE);
  const drop = (key, tap) => { try { tap.source.disconnect(tap.analyser); } catch {} taps.delete(key); };
  const read = () => {
    const playback = call.playback; if (!playback?.context || playback.context.state !== 'running') return;
    for (const [key, tap] of taps) if (playback.nodes.get(key)?.source !== tap.source) drop(key, tap);
    for (const [key, item] of playback.nodes) {
      if (item.media) continue; // screen share audio is not someone's voice
      const peer = [...call.peers.keys()].find(id => key.startsWith(id + '-')); if (!peer) continue;
      let tap = taps.get(key);
      // The first read of a new tap would see an empty window.
      if (!tap) { const analyser = playback.context.createAnalyser(); analyser.fftSize = METER_SIZE; item.source.connect(analyser); taps.set(key, { source: item.source, analyser }); continue; }
      tap.analyser.getFloatTimeDomainData(data);
      let peak = peaks.get(peer) || 0; for (const value of data) if (Math.abs(value) > peak) peak = Math.abs(value);
      peaks.set(peer, peak);
    }
  };
  const timer = setInterval(() => { try { read(); } catch {} }, METER_MS);
  return {
    take(id) { const peak = peaks.get(id); peaks.delete(id); return peak === undefined ? undefined : Math.round(peak * 10000) / 10000; },
    stop() { clearInterval(timer); for (const [key, tap] of taps) drop(key, tap); },
  };
}

export function recordCall(call, { storage = localStorage } = {}) {
  const { session, left, save } = openSession(storage, short(call.room));
  let returned = left, busy = false, stopped = false, unsaved = 0;
  const note = type => { session.events.push({ t: Date.now(), p: Math.round(performance.now()), type, vis: document.visibilityState === 'visible' ? 1 : 0 }); if (session.events.length > MAX_EVENTS) session.events.shift(); };
  const meter = voiceMeter(call);
  const sample = async () => {
    if (busy || stopped) return; busy = true;
    try {
      const data = await collect(call); if (stopped) return;
      const full = [...call.peers.keys()];
      for (const peer of data.peers) { const id = full.find(id => short(id) === peer.id), heard = meter.take(id); if (heard !== undefined) peer.heard = heard; }
      if (returned) { data.r = 1; returned = false; }
      addSample(session, data);
      // Writing everything is the costly part: every few samples, and at once on the events below.
      if (++unsaved >= 5) { save(); unsaved = 0; }
    } catch {} finally { busy = false; }
  };
  const happened = event => { note(event.type); save(); };
  const targets = [[document, EVENTS.document], [window, EVENTS.window]];
  for (const [target, types] of targets) for (const type of types) target.addEventListener(type, happened);
  note(left ? 'voltou' : 'entrou');
  const timer = setInterval(sample, INTERVAL); sample();
  return {
    save,
    stop() {
      if (stopped) return; stopped = true; clearInterval(timer); meter.stop();
      for (const [target, types] of targets) for (const type of types) target.removeEventListener(type, happened);
      note('saiu'); session.end = Date.now(); save();
    },
  };
}

// Settings section: the summary of the last calls and the button that sends the file to the open conversation.
export function diagnosticsSection(container, { flush, conversation, send, report }) {
  const add = (tag, text) => { const node = document.createElement(tag); node.textContent = text; container.append(node); return node; };
  flush?.();
  const sessions = loadSessions();
  container.id = 'call-diagnostics';
  add('h3', 'Diagnóstico da chamada');
  add('p', 'Anota números da chamada neste aparelho para investigar quedas de áudio. Não guarda som, mensagens nem nomes.');
  if (!sessions.length) add('p', 'Ainda não há chamada registrada neste aparelho.');
  for (const [i, session] of [...sessions].reverse().entries()) {
    add('h4', `${i ? 'Chamada anterior' : 'Última chamada'} — ${new Date(session.start).toLocaleString('pt-BR')}`);
    for (const line of summaryLines(analyze(session))) add('p', line);
  }
  add('p', `Conversa atual: ${conversation}`);
  const button = add('button', 'Enviar diagnóstico na conversa atual'); button.type = 'button'; button.disabled = !sessions.length;
  button.onclick = async () => {
    button.disabled = true;
    try { flush?.(); const file = diagnosticsFile(loadSessions()); await send(new File([file.content], file.name, { type: 'application/json' })); }
    catch (error) { report(error.message); }
    finally { button.disabled = false; }
  };
}
