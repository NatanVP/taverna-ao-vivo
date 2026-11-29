import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';

const DAY = 86400000, LIFETIME = 90 * DAY;

test('sessão dura 90 dias e é renovada no máximo uma vez por dia de uso', async t => {
  const dataDir = mkdtempSync(join(tmpdir(), 'roda-session-'));
  const server = await createRoda({ dataDir }), origin = await server.listen(0);
  t.after(async () => { await server.close(); rmSync(dataDir, { recursive: true, force: true }); });
  const req = (path, method = 'GET', body, cookie = '') => fetch(origin + '/api' + path, {
    method, headers: { Origin: origin, 'X-Roda-Request': '1', 'Content-Type': 'application/json', Cookie: cookie },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const invite = readFileSync(join(dataDir, 'primeiro-convite.txt'), 'utf8').trim();
  const created = await req('/register', 'POST', { username: 'ana', name: 'Ana', password: 'senha-longa-teste', invite });
  assert.match(created.headers.get('set-cookie'), new RegExp(`Max-Age=${LIFETIME / 1000}`));
  const cookie = created.headers.get('set-cookie').split(';')[0];
  const expires = () => server.db.prepare('SELECT expires FROM sessions').get().expires;

  const fresh = await req('/me', 'GET', undefined, cookie);
  assert.equal(fresh.status, 200);
  assert.equal(fresh.headers.get('set-cookie'), null, 'sessão recém-criada não é regravada');

  server.db.prepare('UPDATE sessions SET expires=?').run(Date.now() + 10 * DAY);
  const before = Date.now();
  const renewed = await req('/me', 'GET', undefined, cookie);
  assert.equal(renewed.status, 200);
  assert.match(renewed.headers.get('set-cookie') ?? '', /roda_session=/, 'uso renova o cookie');
  assert.ok(expires() >= before + LIFETIME - 1000, 'uso renova o prazo no banco');

  server.db.prepare('UPDATE sessions SET expires=?').run(Date.now() - 1);
  assert.equal((await req('/me', 'GET', undefined, cookie)).status, 401, 'sessão vencida não entra');
});
