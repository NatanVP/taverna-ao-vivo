import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { validNotification, validUnread, overlayBitmap } = createRequire(import.meta.url)('../desktop/notify.cjs');

test('notificação do desktop: título e corpo viram texto curto, canal só com id simples', () => {
  assert.deepEqual(validNotification({ channelId: 'geral_1-a', title: 'Bia', body: 'oi' }), { channelId: 'geral_1-a', title: 'Bia', body: 'oi', silent: false });
  // The page plays its own chime while visible and asks for a silent toast; only a real true counts.
  assert.equal(validNotification({ channelId: 'a', title: 'a', body: 'b', silent: true }).silent, true);
  assert.equal(validNotification({ channelId: 'a', title: 'a', body: 'b', silent: 'yes' }).silent, false);
  const long = validNotification({ channelId: 'x', title: 'T'.repeat(10000), body: '<b>'.repeat(5000), extra: 1 });
  assert.equal(long.title.length, 80); assert.equal(long.body.length, 160); assert.deepEqual(Object.keys(long), ['channelId', 'title', 'body', 'silent']);
  for (const bad of [null, 'x', {}, { channelId: '', title: 'a', body: 'b' }, { channelId: 'a'.repeat(65), title: 'a', body: 'b' },
    { channelId: '../x', title: 'a', body: 'b' }, { channelId: 'a b', title: 'a', body: 'b' }, { channelId: 7, title: 'a', body: 'b' },
    { channelId: 'a', title: { toString: () => 'x' }, body: 'b' }, { channelId: 'a', title: 'a', body: ['b'] }, { channelId: 'a', body: 'b' }])
    assert.throws(() => validNotification(bad), /notificação/i, JSON.stringify(bad));
});

test('não lidas do desktop: total inteiro de 0 a 9999', () => {
  for (const ok of [0, 1, 99, 9999]) assert.equal(validUnread(ok), ok);
  for (const bad of [-1, 10000, 1.5, NaN, Infinity, '3', null, undefined])
    assert.throws(() => validUnread(bad), /não lidas/i, String(bad));
});

test('ícone de sobreposição: bitmap BGRA âmbar com cantos transparentes', () => {
  const size = 16, bytes = overlayBitmap(size);
  assert.equal(bytes.length, size * size * 4);
  const at = (x, y) => [...bytes.subarray((y * size + x) * 4, (y * size + x) * 4 + 4)];
  assert.deepEqual(at(8, 8), [0x4f, 0xa9, 0xe3, 255]);
  assert.equal(at(0, 0)[3], 0);
});
