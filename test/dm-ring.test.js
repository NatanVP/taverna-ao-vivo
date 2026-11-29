import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { createRoda } from '../server/index.js';

test('chamada em DM toca para a outra pessoa, em todos os aparelhos, e informa o resultado a quem ligou', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'roda-ring-'));
  const server = await createRoda({ dataDir: dir, ringMs: 300 }), origin = await server.listen(0);
  const sockets = [];
  t.after(async () => { for (const ws of sockets) ws.terminate(); await server.close(); rmSync(dir, { recursive: true, force: true }); });
  async function req(path, method = 'GET', body, cookie = '') {
    const r = await fetch(origin + '/api' + path, { method, headers: { Origin: origin, 'X-Roda-Request': '1', 'Content-Type': 'application/json', Cookie: cookie }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { body: await r.json(), cookie: r.headers.get('set-cookie')?.split(';')[0] };
  }
  const account = async (username, invite) => req('/register', 'POST', { username, name: username, password: 'senha-longa-teste', invite });
  const a = await account('ana', readFileSync(join(dir, 'primeiro-convite.txt'), 'utf8').trim());
  const b = await account('bia', (await req('/invites', 'POST', {}, a.cookie)).body.invite);
  const c = await account('caio', (await req('/invites', 'POST', {}, a.cookie)).body.invite);
  const dm = (await req('/dm', 'POST', { userId: b.body.id }, a.cookie)).body;
  async function socket(cookie) {
    const ws = new WebSocket(origin.replace('http', 'ws') + '/ws', { headers: { Cookie: cookie, Origin: origin } });
    sockets.push(ws); ws.queue = []; ws.on('message', raw => ws.queue.push(JSON.parse(raw)));
    await new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
    await wait(ws, 'welcome'); return ws;
  }
  async function wait(ws, type, ms = 2000) {
    const start = Date.now();
    while (Date.now() - start < ms) { const i = ws.queue.findIndex(x => x.type === type); if (i >= 0) return ws.queue.splice(i, 1)[0]; await new Promise(r => setTimeout(r, 10)); }
    throw new Error('Esperando ' + type);
  }
  const none = async (ws, type) => { await new Promise(r => setTimeout(r, 100)); assert.equal(ws.queue.some(x => x.type === type), false, `não deveria receber ${type}`); };
  const send = (ws, data) => ws.send(JSON.stringify(data));
  const wa = await socket(a.cookie), wb1 = await socket(b.cookie), wb2 = await socket(b.cookie), wc = await socket(c.cookie);

  send(wa, { type: 'join', room: dm.id }); await wait(wa, 'joined');
  for (const ws of [wb1, wb2]) assert.deepEqual((({ room, from }) => ({ room, from }))(await wait(ws, 'ring')), { room: dm.id, from: a.body.id });
  await none(wc, 'ring');

  send(wc, { type: 'ring-answer', room: dm.id, accept: false });
  await none(wa, 'ring-result');
  send(wb1, { type: 'ring-answer', room: dm.id, accept: false });
  assert.deepEqual((({ room, userId, result }) => ({ room, userId, result }))(await wait(wa, 'ring-result')), { room: dm.id, userId: b.body.id, result: 'declined' });
  await wait(wb2, 'ring-stop');

  send(wa, { type: 'leave' }); send(wa, { type: 'join', room: dm.id }); await wait(wa, 'joined');
  await wait(wb1, 'ring'); await wait(wb2, 'ring');
  send(wb1, { type: 'join', room: dm.id }); await wait(wb1, 'joined');
  await wait(wb2, 'ring-stop');
  await none(wa, 'ring-result');

  send(wb1, { type: 'leave' }); send(wa, { type: 'leave' }); await new Promise(r => setTimeout(r, 50)); wb1.queue.length = wb2.queue.length = 0;
  send(wa, { type: 'join', room: dm.id }); await wait(wa, 'joined'); await wait(wb1, 'ring');
  assert.equal((await wait(wa, 'ring-result', 2000)).result, 'timeout');
  await wait(wb1, 'ring-stop');

  send(wa, { type: 'leave' }); send(wa, { type: 'join', room: dm.id }); await wait(wa, 'joined'); await wait(wb1, 'ring');
  send(wa, { type: 'leave' });
  await wait(wb1, 'ring-stop');
  await none(wa, 'ring-result');

  wb1.queue.length = wb2.queue.length = 0;
  send(wa, { type: 'join', room: 'sala' }); await wait(wa, 'joined');
  await none(wb1, 'ring');
});
