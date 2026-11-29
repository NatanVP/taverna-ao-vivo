import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { validShortcuts } = createRequire(import.meta.url)('../desktop/shortcuts.cjs');

test('atalhos globais: só ids e aceleradores simples chegam ao sistema', () => {
  const id = '3f2a9c1e-0b7d-4e55-9a10-6c2d8e4f1a22';
  assert.deepEqual(validShortcuts([{ id, accelerator: 'Control+Alt+1' }, { id: 'stop', accelerator: 'Shift+F9' }, { id: 'x', accelerator: 'num5' }]),
    [{ id, accelerator: 'Control+Alt+1' }, { id: 'stop', accelerator: 'Shift+F9' }, { id: 'x', accelerator: 'num5' }]);
  for (const bad of [
    null, 'Control+1', {}, [{ id: '../x', accelerator: 'F9' }], [{ id: 'a', accelerator: 'Control+Alt+1;rm' }],
    [{ id: 'a', accelerator: 'A'.repeat(41) }], [{ id: 'a'.repeat(65), accelerator: 'F9' }], [{ id: 'a', accelerator: '' }],
    [{ id: 'a', accelerator: 7 }], Array.from({ length: 65 }, (_, i) => ({ id: 'a' + i, accelerator: 'F' + (i % 24 + 1) })),
  ]) assert.throws(() => validShortcuts(bad), /atalho/i, JSON.stringify(bad)?.slice(0, 60));
  // Typing keys alone (or with Shift) would capture what the person types in other programs.
  for (const accelerator of ['A', '1', 'Shift+A', 'Space', 'Shift+;', 'Enter'])
    assert.throws(() => validShortcuts([{ id: 'a', accelerator }]), /atalho/i, accelerator);
  for (const accelerator of ['F9', 'Shift+F9', 'num5', 'Shift+num5', 'Home', 'Control+A', 'Alt+Shift+1', 'Super+Space'])
    assert.doesNotThrow(() => validShortcuts([{ id: 'a', accelerator }]), accelerator);
  assert.deepEqual(validShortcuts([]), []);
});
