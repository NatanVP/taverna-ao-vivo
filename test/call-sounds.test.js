import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CallSounds } from '../public/call-sounds.js';

function fakeContext() {
  const started = [];
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} });
  return { started, state: 'running', currentTime: 0, destination: {},
    createOscillator() { const o = { frequency: param(), connect: n => n, start() { started.push(o.frequency.value); }, stop() {}, disconnect() {} }; return o; },
    createGain() { return { gain: param(), connect: n => n, disconnect() {} }; } };
}
const sounds = () => { const s = new CallSounds(); s.context = fakeContext(); return s; };

test('sons de entrar, sair, mutar e desmutar tocam dois tons cada', () => {
  for (const [kind, tones] of [['join', [523, 784]], ['leave', [659, 392]], ['mute', [440, 294]], ['unmute', [392, 587]]]) {
    const s = sounds(); s.play(kind, {}); assert.deepEqual(s.context.started, tones, kind);
  }
});

test('sons desligados nas configurações, áudio desativado ou contexto bloqueado não tocam', () => {
  let s = sounds(); s.play('join', { callSounds: false }); assert.deepEqual(s.context.started, []);
  s = sounds(); s.play('join', {}, true); assert.deepEqual(s.context.started, []);
  s = sounds(); s.context.state = 'suspended'; s.play('join', {}); assert.deepEqual(s.context.started, []);
});

test('toque de chamada repete até parar', t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const s = sounds(); s.startRing({});
  assert.equal(s.context.started.length, 4);
  t.mock.timers.tick(2000); assert.equal(s.context.started.length, 8);
  s.stopRing(); t.mock.timers.tick(4000); assert.equal(s.context.started.length, 8);
});
