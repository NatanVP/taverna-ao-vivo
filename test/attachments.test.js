import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082', 'hex');

test('anexos informam se são imagem, inclusive os enviados antes da coluna existir', async t => {
  const dataDir = mkdtempSync(join(tmpdir(), 'roda-attachments-'));
  let server = await createRoda({ dataDir }), origin = await server.listen(0);
  t.after(async () => { await server.close(); rmSync(dataDir, { recursive: true, force: true }); });
  const headers = cookie => ({ Origin: origin, 'X-Roda-Request': '1', Cookie: cookie });
  const invite = readFileSync(join(dataDir, 'primeiro-convite.txt'), 'utf8').trim();
  const reg = await fetch(origin + '/api/register', { method: 'POST', headers: { ...headers(''), 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'ana', name: 'Ana', password: 'senha-longa-teste', invite }) });
  const cookie = reg.headers.get('set-cookie').split(';')[0];
  async function send(name, body) {
    const up = await (await fetch(origin + '/api/channels/geral/files', { method: 'POST', headers: { ...headers(cookie), 'Content-Type': 'application/octet-stream', 'X-File-Name': name }, body })).json();
    const m = await fetch(origin + '/api/channels/geral/messages', { method: 'POST', headers: { ...headers(cookie), 'Content-Type': 'application/json' }, body: JSON.stringify({ attachment: up.id }) });
    return (await m.json()).file;
  }
  assert.equal((await send('foto.txt', PNG)).image, true, 'detecta pelo conteúdo, não pelo nome');
  assert.equal((await send('nota.png', Buffer.from('só texto'))).image, false);

  // Simula uma linha anterior à coluna: o valor é calculado e gravado na leitura.
  server.db.prepare('UPDATE uploads SET image=NULL').run();
  const listed = await (await fetch(origin + '/api/channels/geral/messages', { headers: headers(cookie) })).json();
  assert.deepEqual(listed.map(m => m.file.image), [true, false]);
  assert.deepEqual(server.db.prepare('SELECT image FROM uploads ORDER BY rowid').all().map(r => r.image), [1, 0]);

  // A missing upload file must not break the conversation listing.
  const lost = server.db.prepare('SELECT id FROM uploads ORDER BY rowid').get().id;
  rmSync(join(dataDir, 'uploads', lost)); server.db.prepare('UPDATE uploads SET image=NULL').run();
  const after = await fetch(origin + '/api/channels/geral/messages', { headers: headers(cookie) });
  assert.equal(after.status, 200);
  assert.deepEqual((await after.json()).map(m => m.file.image), [false, false]);

  await server.close(); server = await createRoda({ dataDir }); origin = await server.listen(0);
  assert.equal(server.db.prepare("SELECT count(*) AS n FROM pragma_table_info('uploads') WHERE name='image'").get().n, 1, 'migração é idempotente');
});
