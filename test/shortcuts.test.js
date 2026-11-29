import { test } from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
const { accelerator, matches, loadShortcuts, saveShortcut, allowed } = await import('../public/shortcuts.js');
const key = (code, mods = {}) => ({ code, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...mods });

test('atalhos: tecla vira acelerador do Electron e volta', () => {
  assert.equal(accelerator(key('Digit1', { ctrlKey: true, altKey: true })), 'Control+Alt+1');
  assert.equal(accelerator(key('F9', { shiftKey: true })), 'Shift+F9');
  assert.equal(accelerator(key('KeyB', { metaKey: true })), 'Super+B');
  assert.equal(accelerator(key('Numpad5')), 'num5');
  assert.equal(accelerator(key('Space', { ctrlKey: true })), 'Control+Space');
  assert.equal(accelerator(key('ControlLeft', { ctrlKey: true })), null, 'só modificador ainda não é atalho');
  assert.equal(accelerator(key('IntlRo')), null, 'tecla desconhecida');
  assert.equal(matches(key('Digit1', { ctrlKey: true, altKey: true }), 'Control+Alt+1'), true);
  assert.equal(matches(key('Digit1', { ctrlKey: true }), 'Control+Alt+1'), false);
});

test('atalhos: tecla de digitação sozinha não vale (pegaria o que se digita)', () => {
  assert.equal(allowed('Control+Alt+1'), true);
  assert.equal(allowed('F9'), true);
  assert.equal(allowed('num5'), true);
  assert.equal(allowed('A'), false);
  assert.equal(allowed('Shift+A'), false);
  assert.equal(allowed('Space'), false);
});

test('atalhos: salvos neste aparelho, sem repetir a mesma combinação', () => {
  assert.deepEqual(saveShortcut('som-a', 'Control+Alt+1'), { ok: true });
  assert.deepEqual(saveShortcut('stop', 'Shift+F9'), { ok: true });
  assert.deepEqual(saveShortcut('som-b', 'Control+Alt+1'), { ok: false, conflict: 'som-a' });
  assert.deepEqual(saveShortcut('som-a', 'Control+Alt+1'), { ok: true }, 'regravar o mesmo som não conflita');
  assert.deepEqual(loadShortcuts(), { 'som-a': 'Control+Alt+1', stop: 'Shift+F9' });
  saveShortcut('som-a', null);
  assert.deepEqual(loadShortcuts(), { stop: 'Shift+F9' });
  store.set('roda-sound-shortcuts', '{quebrado');
  assert.deepEqual(loadShortcuts(), {}, 'dado corrompido não quebra a Taverna');
});
