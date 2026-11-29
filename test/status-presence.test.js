import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { DatabaseSync } from 'node:sqlite';
import { createRoda } from '../server/index.js';

async function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'roda-status-'));
  let server = await createRoda({ dataDir: dir }), origin = await server.listen(0);
  const sockets = [];
  t.after(async () => { for (const ws of sockets) ws.terminate(); await server.close(); rmSync(dir, { recursive: true, force: true }); });
  const req = async (path, method = 'GET', body, cookie = '') => {
    const r = await fetch(origin + '/api' + path, { method, headers: { Origin: origin, 'X-Roda-Request': '1', 'Content-Type': 'application/json', Cookie: cookie }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, body: await r.json(), cookie: r.headers.get('set-cookie')?.split(';')[0] };
  };
  const a = await req('/register', 'POST', { username: 'ana', name: 'Ana', password: 'senha-longa-teste', invite: readFileSync(join(dir, 'primeiro-convite.txt'), 'utf8').trim() });
  const b = await req('/register', 'POST', { username: 'bia', name: 'Bia', password: 'senha-longa-teste', invite: (await req('/invites', 'POST', {}, a.cookie)).body.invite });
  async function socket(cookie) {
    const ws = new WebSocket(origin.replace('http', 'ws') + '/ws', { headers: { Cookie: cookie, Origin: origin } });
    sockets.push(ws); ws.queue = []; ws.on('message', raw => ws.queue.push(JSON.parse(raw)));
    await new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
    return ws;
  }
  async function next(ws, type, test = () => true) {
    const start = Date.now();
    while (Date.now() - start < 2000) { const i = ws.queue.findIndex(x => x.type === type && test(x)); if (i >= 0) return ws.queue.splice(i, 1)[0]; await new Promise(r => setTimeout(r, 10)); }
    throw new Error('Esperando ' + type);
  }
  return { dir, server, req, a, b, socket, next, restart: async () => { await server.close(); server = await createRoda({ dataDir: dir }); origin = await server.listen(0); return server; } };
}

test('status: online, ausente, não perturbe e invisível; "ocupado" antigo vira não perturbe', async t => {
  const { req, a, b, dir, restart } = await setup(t);
  for (const status of ['online', 'away', 'dnd', 'invisible']) assert.equal((await req('/profile', 'PATCH', { name: 'Bia', bio: '', avatar: '🎻', status }, b.cookie)).body.status, status);
  assert.equal((await req('/profile', 'PATCH', { name: 'Bia', bio: '', avatar: '🎻', status: 'busy' }, b.cookie)).body.status, 'dnd', 'cliente antigo ainda manda busy');
  const db = new DatabaseSync(join(dir, 'roda.sqlite')); db.prepare("UPDATE users SET status='busy' WHERE username='bia'").run(); db.close();
  await restart();
  const login = await req('/login', 'POST', { username: 'bia', password: 'senha-longa-teste' });
  assert.equal(login.body.status, 'dnd', 'migração converte busy salvo');
});

test('invisível: outros não descobrem a escolha e não veem a pessoa conectada, exceto numa sala de voz', async t => {
  const { req, a, b, socket, next } = await setup(t);
  await req('/profile', 'PATCH', { name: 'Bia', bio: '', avatar: '🎻', status: 'invisible' }, b.cookie);
  assert.equal((await req('/users', 'GET', undefined, a.cookie)).body.find(u => u.username === 'bia').status, 'online');
  assert.equal((await req('/users', 'GET', undefined, b.cookie)).body.find(u => u.username === 'bia').status, 'invisible');
  const wa = await socket(a.cookie); await next(wa, 'welcome');
  const wb = await socket(b.cookie); await next(wb, 'welcome');
  const p1 = await next(wa, 'presence', p => p.presence.length === 1);
  assert.deepEqual(p1.presence.map(p => p.userId), [a.body.id]);
  wb.send(JSON.stringify({ type: 'join', room: 'sala' }));
  const p2 = await next(wa, 'presence', p => p.presence.length === 2);
  assert.equal(p2.presence.find(p => p.userId === b.body.id).room, 'sala');
});

test('ausente automático e estado da chamada chegam a quem está fora da sala', async t => {
  const { req, a, b, socket, next } = await setup(t);
  const wa = await socket(a.cookie); await next(wa, 'welcome');
  const wb = await socket(b.cookie); await next(wb, 'welcome');
  wb.send(JSON.stringify({ type: 'idle', idle: true }));
  const idle = await next(wa, 'presence', p => p.presence.some(x => x.userId === b.body.id && x.idle === true));
  assert.ok(idle);
  wb.send(JSON.stringify({ type: 'idle', idle: false }));
  await next(wa, 'presence', p => p.presence.some(x => x.userId === b.body.id && x.idle === false));
  wb.send(JSON.stringify({ type: 'join', room: 'sala' })); await next(wb, 'joined');
  wb.send(JSON.stringify({ type: 'media', mic: false, deafened: true, screen: true }));
  const media = await next(wa, 'presence-media');
  assert.equal(media.userId, b.body.id);
  assert.deepEqual({ mic: media.media.mic, deafened: media.media.deafened, screen: media.media.screen }, { mic: false, deafened: true, screen: true });
  assert.equal(media.media.viewers, 0, 'sem campo: ninguém assistindo');
  // Who watches a stream: a count for the sidebar, clamped to the room size.
  for (const [sent, expected] of [[3, 3], [99, 5], [-2, 0], ['2', 2], [null, 0]]) {
    wb.send(JSON.stringify({ type: 'media', screen: true, viewers: sent }));
    assert.equal((await next(wa, 'presence-media')).media.viewers, expected, String(sent));
  }
});
