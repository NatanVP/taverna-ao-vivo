import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes, scryptSync } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import vm from 'node:vm';
import { createRoda } from '../server/index.js';

// Name of the removed external login provider, still present in the columns of older databases.
const legacy = String.fromCharCode(100, 105, 115, 99, 111, 114, 100);
const legacyColumns = [`${legacy}_id`, `${legacy}_username`, 'avatar_url'];
const secret = 'senha de teste bem longa';
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

async function start(t, dataDir, options = {}) {
  const server = await createRoda({ dataDir, requireInvite: false, ...options });
  const origin = await server.listen(0);
  t.after(() => server.close());
  async function req(path, method = 'GET', body, cookie = '') {
    const headers = { Origin: origin, 'X-Roda-Request': '1', Cookie: cookie };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(origin + '/api' + path, { method, headers, redirect: 'manual', body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await response.text();
    const json = response.headers.get('content-type')?.includes('json') ? JSON.parse(text) : null;
    return { status: response.status, body: json, headers: response.headers, cookie: response.headers.get('set-cookie')?.split(';')[0] };
  }
  return { server, req };
}
function folder(t, name) {
  const dir = mkdtempSync(join(tmpdir(), name));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('Entrada: só usuário e senha, sem rotas, campos nem opções de login externo', async t => {
  const dir = folder(t, 'roda-local-');
  const before = process.env.RODA_AUTH_MODE;
  process.env.RODA_AUTH_MODE = legacy;
  t.after(() => { if (before === undefined) delete process.env.RODA_AUTH_MODE; else process.env.RODA_AUTH_MODE = before; });
  // Leftover settings of the removed login must not change how people sign in.
  const { server, req } = await start(t, dir, { authMode: legacy, [legacy]: { clientId: 'a', clientSecret: 'b' } });
  const meta = (await req('/meta')).body;
  assert.deepEqual(Object.keys(meta).sort(), ['maxCallMembers', 'name', 'requireInvite', 'setup', 'testProfileEnabled', 'version']);
  const created = await req('/register', 'POST', { username: 'amiga', name: 'Amiga', password: secret });
  assert.equal(created.status, 201);
  assert.equal((await req('/login', 'POST', { username: 'amiga', password: secret })).status, 200);
  for (const [path, method] of [['start', 'POST'], ['authorize', 'GET'], ['callback', 'GET'], ['finish', 'POST']]) {
    const body = method === 'POST' ? {} : undefined;
    assert.equal((await req(`/auth/${legacy}/${path}`, method, body)).status, 401, `${path} sem sessão`);
    assert.equal((await req(`/auth/${legacy}/${path}`, method, body, created.cookie)).status, 404, `${path} com sessão`);
  }
  const csp = (await req('/meta')).headers.get('content-security-policy');
  assert.match(csp, /img-src 'self' blob: data:;/);
  const columns = server.db.prepare('PRAGMA table_info(users)').all().map(c => c.name);
  for (const name of legacyColumns) assert.ok(!columns.includes(name), `banco novo sem ${name}`);
  assert.equal(server.db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='index' AND name=?").get(`user_${legacy}_id`).n, 0);
  assert.equal(created.body.authProvider, 'local');
  assert.ok(!(`${legacy}Username` in created.body));
  const profile = await req('/profile', 'PATCH', { name: 'Outro nome', avatar: '🎲', bio: '', status: 'online' }, created.cookie);
  assert.equal(profile.body.name, 'Outro nome'); assert.equal(profile.body.avatar, '🎲');
});

test('Banco antigo com colunas de login externo abre, mantém os dados e não os expõe', async t => {
  const dir = folder(t, 'roda-legacy-db-');
  const old = new DatabaseSync(join(dir, 'roda.sqlite'));
  old.exec(`CREATE TABLE users(id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, name TEXT NOT NULL, password TEXT NOT NULL, bio TEXT DEFAULT '', avatar TEXT DEFAULT '🌿', status TEXT DEFAULT 'online', role TEXT DEFAULT 'member', disabled INTEGER DEFAULT 0);
    CREATE TABLE sessions(hash TEXT PRIMARY KEY, user_id TEXT REFERENCES users(id), expires INTEGER NOT NULL);`);
  for (const name of [`${legacy}_id`, `${legacy}_username`, 'avatar_url', 'photo_revision', 'title', 'banner_color', 'banner_revision']) old.exec(`ALTER TABLE users ADD COLUMN ${name} TEXT`);
  old.exec(`CREATE UNIQUE INDEX user_${legacy}_id ON users(${legacy}_id) WHERE ${legacy}_id IS NOT NULL`);
  const salt = randomBytes(16).toString('hex');
  const stored = `${salt}:${scryptSync(secret, salt, 64, { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 }).toString('hex')}`;
  old.prepare('INSERT INTO users(id,username,name,password,role) VALUES(?,?,?,?,?)').run('aaaaaaaa-0000-4000-8000-000000000001', 'antiga', 'Conta local', stored, 'admin');
  const externalId = 'bbbbbbbb-0000-4000-8000-000000000002';
  const external = [`${legacy}:123456789012345678`, '123456789012345678', 'apelido', `https://cdn.${legacy}app.com/avatars/1/a.png`];
  old.prepare(`INSERT INTO users(id,username,name,password,role,${legacy}_id,${legacy}_username,avatar_url) VALUES(?,?,?,?,?,?,?,?)`)
    .run(externalId, external[0], 'Conta externa', '!' + legacy, 'member', external[1], external[2], external[3]);
  const raw = randomBytes(32).toString('base64url');
  old.prepare('INSERT INTO sessions VALUES(?,?,?)').run(createHash('sha256').update(raw).digest('hex'), externalId, Date.now() + 86400000);
  old.close();

  const { server, req } = await start(t, dir);
  const columns = server.db.prepare('PRAGMA table_info(users)').all().map(c => c.name);
  for (const name of legacyColumns) assert.ok(columns.includes(name), `coluna ${name} preservada`);
  const local = await req('/login', 'POST', { username: 'antiga', password: secret });
  assert.equal(local.status, 200); assert.equal(local.body.authProvider, 'local');
  assert.equal((await req('/register', 'POST', { username: 'nova', name: 'Nova', password: secret })).status, 201);

  const cookie = `roda_session=${raw}`;
  const me = await req('/me', 'GET', undefined, cookie);
  assert.equal(me.status, 200, 'sessão antiga continua válida');
  assert.equal(me.body.authProvider, 'external');
  assert.equal(me.body.username, 'conta-bbbbbbbb');
  assert.equal((await req('/register', 'POST', { username: me.body.username, name: 'Imitação', password: secret })).status, 400, 'ninguém cadastra o nome exibido de uma conta antiga');
  assert.equal(me.body.avatarUrl, null);
  const users = (await req('/users', 'GET', undefined, cookie)).body;
  assert.ok(!JSON.stringify(users).toLowerCase().includes(legacy));
  const profile = await req('/profile', 'PATCH', { name: 'Nome escolhido', avatar: '🎲', bio: '', status: 'online' }, cookie);
  assert.equal(profile.body.name, 'Nome escolhido'); assert.equal(profile.body.avatar, '🎲');
  const password = await req('/password', 'POST', { current: secret, password: secret + '!' }, cookie);
  assert.equal(password.status, 403); assert.equal(password.body.error, 'Esta conta não tem senha local.');
  const row = server.db.prepare('SELECT * FROM users WHERE id=?').get(externalId);
  assert.deepEqual([row.username, ...legacyColumns.map(name => row[name])], external, 'dados antigos intocados');
});

test('Tela de entrada e página não têm login externo', () => {
  const html = read('public/index.html');
  assert.equal(html.match(/class="auth-card"/g).length, 1);
  assert.ok(!html.toLowerCase().includes(legacy));
  const app = read('public/app.js');
  assert.ok(!app.includes('/auth/') && !app.includes('rodaAuth') && !app.toLowerCase().includes(legacy));
});

test('Desktop: o preload não expõe o login externo e todo canal IPC tem os dois lados', () => {
  const preload = read('desktop/preload.cjs');
  const invoked = new Set();
  function expose(protocol) {
    const names = [];
    const electron = {
      contextBridge: { exposeInMainWorld: (name, api) => { names.push(name); for (const f of Object.values(api)) if (typeof f === 'function') try { f(() => {}); } catch {} } },
      ipcRenderer: { invoke: async channel => { invoked.add(channel); }, send: channel => invoked.add(channel), on() {}, removeListener() {}, removeAllListeners() {} },
    };
    vm.runInNewContext(preload, { require: () => electron, location: { protocol }, process: { isMainFrame: false, platform: 'linux' } });
    return names.sort();
  }
  assert.deepEqual(expose('file:'), ['rodaDesktop']);
  assert.deepEqual(expose('https:'), ['rodaDesktopNotify', 'rodaMedia', 'rodaShortcuts']);
  const handled = readdirSync(new URL('../desktop/', import.meta.url)).filter(f => f.endsWith('.cjs') && f !== 'preload.cjs')
    .flatMap(f => [...read('desktop/' + f).matchAll(/ipcMain\.handle\(\s*'(roda:[a-z-]+)'/g)].map(m => m[1]));
  assert.deepEqual(handled.filter(channel => !preload.includes(`'${channel}'`)), [], 'canal aberto no principal sem uso no preload');
  assert.deepEqual([...invoked].filter(channel => channel.includes('auth')), []);
  assert.deepEqual(handled.filter(channel => channel.includes('auth')), []);
});
