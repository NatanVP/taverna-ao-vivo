import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUnread } from '../public/unread.js';

// A server snapshot we hand out when the test says so, and a log of read marks the client posts.
function fakeServer() {
  const posts = [], waiting = [];
  const api = (path, method, body) => {
    if (path === '/unread') return new Promise(resolve => waiting.push(resolve));
    if (method === 'POST') { posts.push([path, body.until]); return Promise.resolve({ lastRead: body.until }); }
    return Promise.reject(Error('inesperado ' + path));
  };
  return { api, posts, answer: snapshot => waiting.shift()(snapshot), pending: () => waiting.length };
}
const tick = ms => new Promise(r => setTimeout(r, ms));

test('leitura feita durante a carga não apaga mensagem mais nova que veio no retrato', async () => {
  const s = fakeServer(), u = createUnread({ api: s.api, userId: 'ana', onChange() {} });
  const loading = u.load(['g']); await tick(0);
  // Ana read up to 10 and left; message 20 is in the snapshot taken at 30, which still has her old mark.
  u.markRead('g', 10);
  s.answer({ at: 30, channels: { g: { count: 2, lastRead: 0 } } }); await loading;
  // The mark reached the server; the client asks again instead of guessing which of the 2 was read.
  await tick(300); assert.deepEqual(s.posts, [['/channels/g/read', 10]]);
  assert.equal(s.pending(), 1, 'deveria reler as não lidas depois de gravar a leitura');
  s.answer({ at: 40, channels: { g: { count: 1, lastRead: 10 } } }); await tick(0);
  assert.equal(u.count('g'), 1);
});

test('mensagem que chega durante a carga conta uma vez, esteja ou não no retrato', async () => {
  const s = fakeServer(), u = createUnread({ api: s.api, userId: 'ana', onChange() {} });
  const loading = u.load(['g']); await tick(0);
  u.receive({ id: 'a', channel_id: 'g', user_id: 'bia', created: 25 }, true);
  u.receive({ id: 'b', channel_id: 'g', user_id: 'bia', created: 35 }, true);
  s.answer({ at: 30, channels: { g: { count: 1, lastRead: 0 } } }); await loading;
  assert.equal(u.count('g'), 2);
});
