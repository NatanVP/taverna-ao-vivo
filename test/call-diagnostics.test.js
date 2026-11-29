import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze, summaryLines, addSample, openSession, diagnosticsFile, MAX_SAMPLES } from '../public/call-diagnostics.js';

const START = Date.parse('2026-11-28T14:00:00Z');
// One sample every 2 s; `change(sample, index)` shapes each scenario. Voice keeps arriving unless told otherwise.
function session(count, change = () => {}) {
  const samples = [];
  for (let i = 0; i < count; i++) {
    const sample = { t: START + i * 2000, p: 1000 + i * 2000, vis: 1, foc: 1, mute: 0, ctx: { playback: 'running', mic: 'running' }, media: [],
      peers: [{ id: 'abcd1234', conn: 'connected', ice: 'connected', pm: 1, sent: 100 * (i + 1), in: [{ src: 'voz', pr: 100 * (i + 1), br: 8000 * (i + 1), lost: 0, level: .2, energy: .5 * (i + 1) }] }] };
    change(sample, i); samples.push(sample);
  }
  return { v: 1, room: 'sala0000', start: START, samples, events: [] };
}

test('chamada saudável não acusa nada', () => {
  const summary = analyze(session(10));
  assert.equal(summary.durationMs, 18000); assert.equal(summary.samples, 10);
  assert.deepEqual([summary.gaps, summary.noPackets, summary.silent, summary.suspended], [[], [], [], []]);
  assert.match(summaryLines(summary).join('\n'), /Duração: 18 s/);
  assert.match(summaryLines(summary).join('\n'), /Nenhum buraco, silêncio ou saída suspensa/);
});

test('buraco de tempo mostra que o app ficou parado, com a tela apagada', () => {
  const summary = analyze(session(10, (s, i) => { if (i >= 5) { s.t += 25000; s.p += 25000; } if (i === 4) s.vis = 0; }));
  assert.deepEqual(summary.gaps, [{ at: START + 8000, ms: 27000, monoMs: 27000, hidden: true }]);
  assert.match(summaryLines(summary).join('\n'), /Buracos \(o app ficou parado\): 1; o maior, de 27 s/);
  // Leaving and coming back is not a freeze.
  assert.deepEqual(analyze(session(10, (s, i) => { if (i >= 5) s.t += 25000; if (i === 5) s.r = 1; })).gaps, []);
});

test('período sem pacotes de áudio chegando', () => {
  const summary = analyze(session(10, (s, i) => { if (i >= 3 && i <= 6) { s.peers[0].in[0].pr = 400; s.peers[0].in[0].energy = 2; s.peers[0].in[0].level = 0; } }));
  assert.deepEqual(summary.noPackets, [{ peer: 'abcd1234', from: START + 6000, ms: 6000 }]);
  assert.deepEqual(summary.silent, []);
  assert.match(summaryLines(summary).join('\n'), /Sem áudio chegando: 1 período; o maior, de 6 s.*abcd1234/);
  // A single quiet interval is not reported.
  assert.deepEqual(analyze(session(10, (s, i) => { if (i === 4) s.peers[0].in[0].pr = 400; })).noPackets, []);
});

test('pacotes chegando com nível zero, a não ser que a pessoa esteja muda', () => {
  const quiet = (s, i) => { if (i >= 3) { s.peers[0].in[0].energy = 2; s.peers[0].in[0].level = 0; } };
  assert.deepEqual(analyze(session(8, quiet)).silent, [{ peer: 'abcd1234', from: START + 6000, ms: 8000, speaking: false }]);
  assert.match(summaryLines(analyze(session(8, quiet))).join('\n'), /pode ser só a pessoa calada/);
  // Silence while the person's own device says they are talking is the suspicious one, even if it is shorter.
  const talking = session(14, (s, i) => { if (i >= 2 && i <= 7 || i >= 10) { s.peers[0].heard = 0; } else s.peers[0].heard = .3; if (i >= 11) s.peers[0].speaking = 1; });
  assert.deepEqual(analyze(talking).silent.map(p => p.speaking), [false, true]);
  assert.match(summaryLines(analyze(talking)).join('\n'), /Áudio chegando mudo: 2 períodos; 1 enquanto a pessoa aparecia falando, o maior de 8 s/);
  assert.match(summaryLines(analyze(session(8, quiet))).join('\n'), /Áudio chegando mudo: 1 período/);
  assert.deepEqual(analyze(session(8, (s, i) => { quiet(s, i); s.peers[0].pm = 0; })).silent, []);
});

test('o nível medido no próprio aparelho vale mais que o das estatísticas', () => {
  // As the app plays voice through Web Audio with the element muted, Chromium reports zero level and energy.
  const zero = heard => (s) => { s.peers[0].in[0].energy = 0; s.peers[0].in[0].level = 0; if (heard !== undefined) s.peers[0].heard = heard(s); };
  assert.deepEqual(analyze(session(8, zero(() => .3))).silent, []);
  assert.deepEqual(analyze(session(8, (s, i) => zero(() => i >= 3 ? 0 : .3)(s))).silent, [{ peer: 'abcd1234', from: START + 4000, ms: 10000, speaking: false }]);
  // Without a measurement and with statistics that never moved, silence cannot be told apart: nothing is accused.
  assert.deepEqual(analyze(session(8, zero())).silent, []);
});

test('AudioContext suspenso ou interrompido', () => {
  const summary = analyze(session(10, (s, i) => { if (i >= 2 && i <= 4) s.ctx.playback = 'suspended'; if (i >= 7) s.ctx.mic = 'interrupted'; }));
  assert.deepEqual(summary.suspended, [{ context: 'playback', from: START + 4000, ms: 6000 }, { context: 'mic', from: START + 14000, ms: 6000 }]);
  assert.match(summaryLines(summary).join('\n'), /Áudio do aparelho suspenso: 2 períodos/);
});

test('o registro é circular e guarda a chamada atual e a anterior', () => {
  const full = session(MAX_SAMPLES); addSample(full, { t: 1 }); assert.equal(full.samples.length, MAX_SAMPLES); assert.equal(full.samples.at(-1).t, 1);
  assert.ok(MAX_SAMPLES * 2000 <= 30 * 60 * 1000);
  const data = new Map(), store = { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k) };
  const first = openSession(store, 'sala0000', START); addSample(first.session, { t: START }); first.session.end = START + 1000; first.save();
  // Back within a few minutes: the same record goes on.
  const again = openSession(store, 'sala0000', START + 60000); assert.equal(again.session.samples.length, 1); assert.equal(again.resumed, true); again.save();
  const later = openSession(store, 'sala0000', START + 3600000); assert.equal(later.session.samples.length, 0); assert.equal(later.resumed, false); addSample(later.session, { t: START + 3600000 }); later.save();
  const other = openSession(store, 'outra000', START + 3601000); addSample(other.session, { t: START + 3601000 }); other.save();
  assert.equal(data.size, 2);
});

test('sem espaço no aparelho, ficam as amostras mais recentes da chamada atual', () => {
  const data = new Map([['tav-diag-previous', 'x'.repeat(3000)]]), room = () => [...data.values()].join('').length;
  const store = { getItem: k => data.get(k) ?? null, removeItem: k => data.delete(k), setItem(k, v) { if (room() - (data.get(k)?.length || 0) + v.length > 4000) throw new Error('QuotaExceededError'); data.set(k, v); } };
  const record = openSession(store, 'sala0000', START); for (let i = 0; i < 200; i++) addSample(record.session, { t: START + i * 2000, filler: 'y'.repeat(60) }); record.save();
  const saved = JSON.parse(data.get('tav-diag-current'));
  assert.ok(saved.samples.length > 10 && saved.samples.length < 200); assert.equal(saved.samples.at(-1).t, START + 199 * 2000);
  assert.equal(data.has('tav-diag-previous'), false);
});

test('o arquivo leva as sessões com resumo, sem a sala', () => {
  const file = diagnosticsFile([session(3)], new Date(2026, 10, 28, 14, 5));
  assert.equal(file.name, 'diagnostico-chamada-20261128-1405.json');
  const parsed = JSON.parse(file.content);
  assert.equal(parsed.sessions.length, 1); assert.equal(parsed.sessions[0].summary.samples, 3);
  assert.equal(file.content.includes('sala0000'), false);
});
