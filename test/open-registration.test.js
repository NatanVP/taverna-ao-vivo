import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';

test('Cadastro sem convite preserva administrador e cria apenas membros depois dele', async t => {
  const dataDir = mkdtempSync(join(tmpdir(), 'roda-open-signup-'));
  let server = await createRoda({ dataDir, requireInvite: true });
  let origin = await server.listen(0);
  t.after(async () => { await server.close(); rmSync(dataDir, { recursive: true, force: true }); });
  const register = async body => {
    const response = await fetch(origin + '/api/register', {
      method: 'POST', headers: { Origin: origin, 'X-Roda-Request': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  };
  const admin = await register({ username: 'anfitriao', name: 'Anfitrião', password: '12345678', invite: readFileSync(join(dataDir, 'primeiro-convite.txt'), 'utf8').trim() });
  assert.equal(admin.body.role, 'admin');
  await server.close();
  server = await createRoda({ dataDir, requireInvite: false }); origin = await server.listen(0);
  assert.equal((await (await fetch(origin + '/api/meta')).json()).requireInvite, false);
  const member = await register({ username: 'amigo', name: 'Amigo', password: '12345678', role: 'admin' });
  assert.equal(member.status, 201); assert.equal(member.body.role, 'member');
  assert.equal(server.db.prepare("SELECT count(*) AS n FROM users WHERE role='admin'").get().n, 1);
  assert.equal(server.db.prepare('SELECT role FROM users WHERE id=?').get(admin.body.id).role, 'admin');
  assert.equal((await fetch(origin + '/api/users')).status, 401);
  assert.equal((await register({ username: 'amigo', name: 'Duplicado', password: '12345678' })).status, 409);
});
