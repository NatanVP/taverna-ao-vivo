import {installSoundboard} from './soundboard.js';
import {installWindowsUpdates} from './windows-updates.js';
import {installMusic} from './music.js';
import {imageType,validAvatarGif,validGif} from './image-format.js';
import { isEmoji } from './emoji.js';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { DatabaseSync } from 'node:sqlite';
import { createServer } from 'node:http';
import { randomBytes, randomUUID, createHash, scrypt, timingSafeEqual, createHmac } from 'node:crypto';
import { promisify } from 'node:util';
import { mkdirSync, chmodSync, writeFileSync, existsSync, readFileSync, statSync, openSync, readSync, closeSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { installAndroidUpdates } from './android-updates.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const hash = s => createHash('sha256').update(s).digest('hex');
const token = () => randomBytes(32).toString('base64url');
const now = () => Date.now();
const readRateMax = 120, readRateMs = 60000;
const kdf = promisify(scrypt);
const cost = { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 };
async function passwordHash(password, salt = randomBytes(16).toString('hex')) {
  return `${salt}:${(await kdf(password, salt, 64, cost)).toString('hex')}`;
}
async function passwordMatches(password, stored) {
  if (stored.startsWith('!')) { await passwordHash(password); return false; }
  const actual = await passwordHash(password, stored.split(':')[0]);
  return timingSafeEqual(Buffer.from(actual), Buffer.from(stored));
}
const fail = (status, message) => Object.assign(new Error(message), { status });
function str(v, min, max, label) {
  if (typeof v !== 'string' || v.length < min || v.length > max) throw fail(400, `${label}: use de ${min} a ${max} caracteres.`);
  return v;
}
const STATUSES = ['online', 'away', 'dnd', 'invisible'];
// Accounts left by older versions have no local password and an internal username nobody typed (it contains ':').
// The shown replacement has a hyphen, which registration refuses, so nobody else can take it.
const safeUser = u => ({ id: u.id, username: u.username.includes(':') ? 'conta-' + u.id.slice(0, 8) : u.username, name: u.name, bio: u.bio, avatar: u.avatar, status: u.status, role: u.role, title: u.title || '', bannerColor: u.banner_color || null, bannerUrl: u.banner_revision ? `/api/banners/${u.id}?v=${u.banner_revision}` : null, avatarUrl: u.photo_revision ? `/api/avatars/${u.id}?v=${u.photo_revision}` : null, customAvatar: !!u.photo_revision, authProvider: u.password === '!test' ? 'test' : u.password.startsWith('!') ? 'external' : 'local' });

export async function createRoda(options = {}) {
  const testProfileEnabled = options.testProfile ?? process.env.RODA_TEST_PROFILE === '1';
  const requireInvite = options.requireInvite ?? process.env.RODA_REQUIRE_INVITE !== '0';
  let boundToLoopback = false;
  const dataDir = options.dataDir || process.env.RODA_DATA || join(root, 'data');
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  chmodSync(dataDir, 0o700);
  mkdirSync(join(dataDir, 'uploads'), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(dataDir, 'roda.sqlite'));
  chmodSync(join(dataDir, 'roda.sqlite'), 0o600);
  db.function('roda_lower',{deterministic:true},value=>String(value??'').toLowerCase());
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, name TEXT NOT NULL, password TEXT NOT NULL, bio TEXT DEFAULT '', avatar TEXT DEFAULT '🌿', status TEXT DEFAULT 'online', role TEXT DEFAULT 'member', disabled INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS invites(hash TEXT PRIMARY KEY, role TEXT NOT NULL, expires INTEGER NOT NULL, remaining INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, user_id TEXT REFERENCES users(id), expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS channels(id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, members TEXT);
    CREATE TABLE IF NOT EXISTS messages(id TEXT PRIMARY KEY, channel_id TEXT REFERENCES channels(id), user_id TEXT REFERENCES users(id), content TEXT NOT NULL, created INTEGER NOT NULL, edited INTEGER, pinned INTEGER DEFAULT 0, attachment TEXT);
    CREATE INDEX IF NOT EXISTS message_channel_time ON messages(channel_id,created);
    CREATE TABLE IF NOT EXISTS reactions(message_id TEXT REFERENCES messages(id) ON DELETE CASCADE,user_id TEXT REFERENCES users(id),emoji TEXT,PRIMARY KEY(message_id,user_id,emoji));
    CREATE TABLE IF NOT EXISTS uploads(id TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id),channel_id TEXT REFERENCES channels(id),name TEXT NOT NULL,size INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS avatars(user_id TEXT PRIMARY KEY REFERENCES users(id),image BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS banners(user_id TEXT PRIMARY KEY REFERENCES users(id),image BLOB NOT NULL);
  `);
  const columns = db.prepare('PRAGMA table_info(users)').all().map(c => c.name);
  for (const name of ['photo_revision', 'title', 'banner_color', 'banner_revision']) if (!columns.includes(name)) db.exec(`ALTER TABLE users ADD COLUMN ${name} TEXT`);
  db.exec("UPDATE users SET status='dnd' WHERE status='busy'");
  if (!db.prepare('PRAGMA table_info(uploads)').all().some(c => c.name === 'image')) db.exec('ALTER TABLE uploads ADD COLUMN image INTEGER');
  const one = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  if (!one('SELECT id FROM channels LIMIT 1')) {
    run('INSERT INTO channels VALUES(?,?,?,NULL)', 'geral', 'geral', 'text');
    run('INSERT INTO channels VALUES(?,?,?,NULL)', 'jogos', 'jogos', 'text');
    run('INSERT INTO channels VALUES(?,?,?,NULL)', 'sala', 'Sala da galera', 'voice');
  }
  if (requireInvite && !one("SELECT id FROM users WHERE password != '!test' LIMIT 1") && !one('SELECT hash FROM invites WHERE expires>? AND remaining>0', now())) {
    const first = token();
    run('INSERT INTO invites VALUES(?,?,?,?)', hash(first), 'admin', now() + 7 * 86400000, 1);
    writeFileSync(join(dataDir, 'primeiro-convite.txt'), first + '\n', { mode: 0o600 });
  }
  const app = express();
  const server = createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 96 * 1024 });
  const clients = new Map();
  const limits = new Map();
  let origin = options.origin || process.env.RODA_ORIGIN || '';
  let hashing = 0;
  const isHttps = () => origin.startsWith('https://');
  function rate(key, max, ms) {
    let item = limits.get(key);
    if (!item || item.until < now()) { item = { until: now() + ms, count: 0 }; limits.set(key, item); }
    if (++item.count > max) throw fail(429, 'Muitas tentativas. Aguarde um pouco.');
  }
  function canUseTestProfile(req) {
    return testProfileEnabled && boundToLoopback &&
      ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) &&
      /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin);
  }
  function session(req) {
    const raw = /(?:^|;\s*)roda_session=([^;]+)/.exec(req.headers.cookie || '')?.[1];
    if (!raw || raw.length > 128) return null;
    const s = one('SELECT users.*,sessions.hash AS session_hash,sessions.expires AS session_expires FROM sessions JOIN users ON users.id=sessions.user_id WHERE sessions.hash=? AND sessions.expires>? AND users.disabled=0', hash(raw), now());
    if (s?.password === '!test' && !canUseTestProfile(req)) return null;
    return s || null;
  }
  const sessionLifetime=90*86400000;
  function requireUser(req, res, next) {
    req.user = session(req);
    if (!req.user) return next(fail(401, 'Entre na sua conta.'));
    if(req.user.session_expires<now()+sessionLifetime-86400000){
      const raw=/(?:^|;\s*)roda_session=([^;]+)/.exec(req.headers.cookie||'')?.[1];
      run('UPDATE sessions SET expires=? WHERE hash=?',now()+sessionLifetime,req.user.session_hash);
      res.cookie('roda_session',raw,{httpOnly:true,sameSite:'strict',secure:isHttps(),path:'/',maxAge:sessionLifetime});
    }
    next();
  }
  function admin(req, res, next) { if (req.user.role !== 'admin') return next(fail(403, 'Somente o administrador.')); next(); }
  function access(id, uid) {
    const c = one('SELECT * FROM channels WHERE id=?', id);
    if (!c || (c.members && !JSON.parse(c.members).includes(uid))) throw fail(404, 'Canal não encontrado.');
    return c;
  }
  function channelList(uid) { return all('SELECT * FROM channels').filter(c => !c.members || JSON.parse(c.members).includes(uid)); }
  if (!one("SELECT name FROM sqlite_master WHERE type='table' AND name='reads'")) {
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec('CREATE TABLE reads(user_id TEXT REFERENCES users(id),channel_id TEXT REFERENCES channels(id),last_read INTEGER,PRIMARY KEY(user_id,channel_id))');
      const baseline = now();
      for (const u of all('SELECT id FROM users')) for (const c of channelList(u.id)) run('INSERT INTO reads VALUES(?,?,?)', u.id, c.id, baseline);
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  function send(c, data) {
    if (c.ws.readyState === WebSocket.OPEN) {
      if (c.ws.bufferedAmount > 1024 * 1024) return c.ws.close(1013, 'Conexão lenta');
      c.ws.send(JSON.stringify(data));
    }
  }
  function broadcast(data, channelId) {
    for (const c of clients.values()) {
      if (channelId) { try { access(channelId, c.user.id); } catch { continue; } }
      send(c, data);
    }
  }
  // Invisible people only show up while they sit in a voice room.
  function presence() {
    const invisible = new Set(all("SELECT id FROM users WHERE status='invisible'").map(u => u.id));
    return [...clients.values()].filter(c => c.room || !invisible.has(c.user.id)).map(c => ({ peerId: c.id, userId: c.user.id, room: c.room, media: c.media, idle: !!c.idle }));
  }
  function leave(c) {
    const room = c.room; c.room = null; c.media = {};
    if (rings.get(room)?.caller === c.id) stopRing(room);
    if (room) for (const other of clients.values()) if (other.room === room) send(other, { type: 'peer-left', peerId: c.id });
  }
  // DM calls ring the other member on every connected device until they join, decline or time out.
  const ringMs = options.ringMs ?? 30000, rings = new Map();
  let closing = false; // presence reads the database, which close() shuts
  function startRing(room, c) {
    const callee = JSON.parse(room.members).find(id => id !== c.user.id);
    if ([...clients.values()].some(x => x.room === room.id && x.user.id === callee)) return;
    stopRing(room.id);
    rings.set(room.id, { caller: c.id, callee, timer: setTimeout(() => stopRing(room.id, 'timeout'), ringMs) });
    for (const x of clients.values()) if (x.user.id === callee) send(x, { type: 'ring', room: room.id, from: c.user.id });
  }
  function stopRing(room, result) {
    const r = rings.get(room); if (!r) return;
    clearTimeout(r.timer); rings.delete(room);
    for (const x of clients.values()) if (x.user.id === r.callee) send(x, { type: 'ring-stop', room });
    if (result && clients.has(r.caller)) send(clients.get(r.caller), { type: 'ring-result', room, userId: r.callee, result });
  }
  function message(id) {
    const m = one("SELECT *,CAST(created AS TEXT)||':'||CAST(rowid AS TEXT) AS historyCursor FROM messages WHERE id=?", id);
    if (m) { m.reactions = all('SELECT user_id,emoji FROM reactions WHERE message_id=?', id); m.file = m.attachment ? one('SELECT id,name,size,image FROM uploads WHERE id=?', m.attachment) : null; }
    if (m?.file) {
      // Uploads from before the image column are sniffed once, then stored.
      if (m.file.image === null) { m.file.image = imageType(fileHead(m.file.id)) ? 1 : 0; run('UPDATE uploads SET image=? WHERE id=?', m.file.image, m.file.id); }
      m.file.image = !!m.file.image;
    }
    return m;
  }
  function fileHead(id) {
    const head = Buffer.alloc(64); let fd;
    try { fd = openSync(join(dataDir, 'uploads', id), 'r'); return head.subarray(0, readSync(fd, head, 0, head.length, 0)); }
    catch { return Buffer.alloc(0); } finally { if (fd !== undefined) closeSync(fd); }
  }
  async function limitedHash(fn) {
    if (hashing >= 2) throw fail(429, 'Login ocupado. Tente novamente em instantes.');
    hashing++; try { return await fn(); } finally { hashing--; }
  }
  function setSession(res, uid) {
    const secret = token();
    run('INSERT INTO sessions VALUES(?,?,?)', hash(secret), uid, now() + sessionLifetime);
    res.cookie('roda_session', secret, { httpOnly: true, sameSite: 'strict', secure: isHttps(), path: '/', maxAge: sessionLifetime });
  }
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set({
      'Content-Security-Policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' https://www.youtube.com https://s.ytimg.com; worker-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; frame-src https://www.youtube.com; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY',
      'Permissions-Policy': 'camera=(self), microphone=(self), display-capture=(self)',
    });
    if (isHttps()) res.set('Strict-Transport-Security', 'max-age=31536000');
    if (req.path.startsWith('/api')) res.set('Cache-Control', 'no-store');
    // Canonical host also prevents DNS rebinding against a localhost installation.
    if (origin && req.headers.host !== new URL(origin).host) return next(fail(403, 'Endereço do servidor inválido.'));
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      if (req.headers.origin !== origin || req.headers['x-roda-request'] !== '1') return next(fail(403, 'Origem da requisição inválida.'));
    }
    try { rate(`http:${req.socket.remoteAddress}`, 600, 60000); next(); } catch (e) { next(e); }
  });
  app.use(express.json({ limit: '64kb' }));
  installAndroidUpdates(app, join(dataDir, 'releases', 'android'));
  installWindowsUpdates(app, join(dataDir, 'releases', 'windows'));
  app.get('/api/meta', (req, res) => res.json({ name: 'Roda', version, setup: !one("SELECT id FROM users WHERE password != '!test' LIMIT 1"), maxCallMembers: 6, testProfileEnabled: canUseTestProfile(req), requireInvite }));
  app.post('/api/test-profile', (req, res) => {
    if (!canUseTestProfile(req)) throw fail(403, 'Perfil de teste disponível somente no computador anfitrião, com acesso local habilitado.');
    rate(`test-profile:${req.socket.remoteAddress}`, 12, 600000);
    let u = one("SELECT * FROM users WHERE password='!test' LIMIT 1");
    if (u?.disabled) throw fail(403, 'Este perfil de teste foi desativado.');
    if (!u) {
      const id = randomUUID();
      run('INSERT INTO users(id,username,name,password,role,avatar,bio) VALUES(?,?,?,?,?,?,?)', id, 'teste_'+randomBytes(6).toString('hex'), 'Perfil de teste', '!test', 'member', '🧪', 'Perfil local para experimentar o Roda.');
      u = one('SELECT * FROM users WHERE id=?', id);
      broadcast({ type: 'users-changed' });
    }
    setSession(res, u.id);
    res.json(safeUser(u));
  });
  app.post('/api/register', async (req, res) => {
    rate(`auth:${req.socket.remoteAddress}`, 12, 600000);
    const username = str(req.body.username, 3, 24, 'Usuário').toLowerCase();
    if (!/^[a-z0-9_]+$/.test(username)) throw fail(400, 'Usuário: use letras, números e sublinhado.');
    const name = str(req.body.name?.trim(), 1, 40, 'Nome');
    const password = str(req.body.password, 8, 128, 'Senha');
    const inviteHash = requireInvite ? hash(str(req.body.invite, 20, 128, 'Convite')) : null;
    const inv = requireInvite ? one('SELECT * FROM invites WHERE hash=? AND expires>? AND remaining>0', inviteHash, now()) : null;
    if (requireInvite && !inv) throw fail(403, 'Convite inválido ou expirado.');
    if (one('SELECT id FROM users WHERE username=?', username)) throw fail(409, 'Usuário indisponível.');
    const pw = await limitedHash(() => passwordHash(password));
    const id = randomUUID();
    db.exec('BEGIN IMMEDIATE');
    try {
      if (requireInvite) {
        const consumed = run('UPDATE invites SET remaining=remaining-1 WHERE hash=? AND expires>? AND remaining>0', inviteHash, now());
        if (!consumed.changes) throw fail(403, 'Convite já utilizado.');
      }
      const role = (!requireInvite || inv.role === 'admin') && !one("SELECT id FROM users WHERE password != '!test' LIMIT 1") ? 'admin' : 'member';
      run('INSERT INTO users(id,username,name,password,role) VALUES(?,?,?,?,?)', id, username, name, pw, role);
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    setSession(res, id);
    broadcast({ type: 'users-changed' });
    res.status(201).json(safeUser(one('SELECT * FROM users WHERE id=?', id)));
  });
  app.post('/api/login', async (req, res) => {
    rate(`auth:${req.socket.remoteAddress}`, 12, 600000);
    const username = str(req.body.username, 1, 24, 'Usuário').toLowerCase();
    const password = str(req.body.password, 1, 128, 'Senha');
    const u = one('SELECT * FROM users WHERE username=? AND disabled=0', username);
    const valid = await limitedHash(async () => u ? passwordMatches(password, u.password) : (await passwordHash(password), false));
    if (!valid) throw fail(401, 'Usuário ou senha incorretos.');
    setSession(res, u.id); res.json(safeUser(u));
  });
  app.use('/api', requireUser);
  installSoundboard({app,db,rate,fail,broadcast,clients,send});
  app.get('/api/me', (req, res) => res.json(safeUser(req.user)));
  app.post('/api/logout', (req, res) => {
    run('DELETE FROM sessions WHERE hash=?', req.user.session_hash);
    for (const c of clients.values()) if (c.sessionHash === req.user.session_hash) c.ws.close(4001, 'Saiu');
    res.clearCookie('roda_session', { path: '/', sameSite: 'strict', secure: isHttps() }); res.json({ ok: true });
  });
  app.post('/api/password', async (req, res) => {
    if (req.user.password === '!test') throw fail(403, 'O perfil de teste usa o botão de acesso local e não possui senha.');
    if (req.user.password.startsWith('!')) throw fail(403, 'Esta conta não tem senha local.');
    rate(`pw:${req.user.id}`, 4, 600000);
    const current = str(req.body.current, 1, 128, 'Senha atual');
    const password = str(req.body.password, 8, 128, 'Nova senha');
    const valid = await limitedHash(() => passwordMatches(current, req.user.password));
    if (!valid) throw fail(403, 'Senha atual incorreta.');
    const pw = await limitedHash(() => passwordHash(password));
    run('UPDATE users SET password=? WHERE id=?', pw, req.user.id);
    run('DELETE FROM sessions WHERE user_id=?', req.user.id);
    for (const c of clients.values()) if (c.user.id === req.user.id) c.ws.close(4001, 'Senha alterada');
    setSession(res, req.user.id); res.json({ ok: true });
  });
  app.get('/api/avatars/:id', (req, res) => {
    const photo = one('SELECT image FROM avatars JOIN users ON users.id=avatars.user_id WHERE user_id=? AND users.disabled=0', req.params.id);
    if (!photo) throw fail(404, 'Foto não encontrada.');
    res.type(imageType(Buffer.from(photo.image))||'image/png').send(Buffer.from(photo.image));
  });
  app.put('/api/profile/photo', express.raw({ type: ['image/png','image/gif'], limit: '5mb' }), (req, res) => {
    rate(`photo:${req.user.id}`, 20, 600000);
    const image = req.body;
    if (!validAvatarGif(image) && (!Buffer.isBuffer(image) || image.length>1024*1024 || image.length < 45 ||
        !image.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) ||
        image.readUInt32BE(8) !== 13 || image.toString('ascii', 12, 16) !== 'IHDR' ||
        image.readUInt32BE(16) !== 512 || image.readUInt32BE(20) !== 512 ||
        image.toString('ascii', image.length - 8, image.length - 4) !== 'IEND')) {
      throw fail(400, 'Selecione uma foto pelo editor de perfil.');
    }
    db.exec('BEGIN');
    try {
      run('INSERT INTO avatars(user_id,image) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET image=excluded.image', req.user.id, image);
      run('UPDATE users SET photo_revision=? WHERE id=?', randomUUID(), req.user.id);
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
    broadcast({ type: 'users-changed' }); res.json(safeUser(one('SELECT * FROM users WHERE id=?', req.user.id)));
  });
  app.delete('/api/profile/photo', (req, res) => {
    db.exec('BEGIN');
    try {
      run('DELETE FROM avatars WHERE user_id=?', req.user.id);
      run('UPDATE users SET photo_revision=NULL WHERE id=?', req.user.id);
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
    broadcast({ type: 'users-changed' }); res.json(safeUser(one('SELECT * FROM users WHERE id=?', req.user.id)));
  });
  app.get('/api/banners/:id', (req, res) => {
    const banner = one('SELECT image FROM banners JOIN users ON users.id=banners.user_id WHERE user_id=? AND users.disabled=0', req.params.id);
    if (!banner) throw fail(404, 'Banner não encontrado.');
    res.type(imageType(Buffer.from(banner.image))||'image/png').send(Buffer.from(banner.image));
  });
  // Banners are cropped to 960×384 PNG in the browser; GIFs stay animated.
  app.put('/api/profile/banner', express.raw({ type: ['image/png','image/gif'], limit: '5mb' }), (req, res) => {
    rate(`banner:${req.user.id}`, 20, 600000);
    const image = req.body;
    if (!validGif(image, { maxBytes: 5*1024*1024, maxWidth: 1500, maxHeight: 1000 }) && (!Buffer.isBuffer(image) || image.length>2*1024*1024 || image.length < 45 ||
        imageType(image) !== 'image/png' || image.readUInt32BE(8) !== 13 || image.toString('ascii', 12, 16) !== 'IHDR' ||
        image.readUInt32BE(16) !== 960 || image.readUInt32BE(20) !== 384 ||
        image.toString('ascii', image.length - 8, image.length - 4) !== 'IEND')) {
      throw fail(400, 'Selecione o banner pelo editor de perfil.');
    }
    db.exec('BEGIN');
    try {
      run('INSERT INTO banners(user_id,image) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET image=excluded.image', req.user.id, image);
      run('UPDATE users SET banner_revision=? WHERE id=?', randomUUID(), req.user.id);
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
    broadcast({ type: 'users-changed' }); res.json(safeUser(one('SELECT * FROM users WHERE id=?', req.user.id)));
  });
  app.delete('/api/profile/banner', (req, res) => {
    db.exec('BEGIN');
    try {
      run('DELETE FROM banners WHERE user_id=?', req.user.id);
      run('UPDATE users SET banner_revision=NULL WHERE id=?', req.user.id);
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
    broadcast({ type: 'users-changed' }); res.json(safeUser(one('SELECT * FROM users WHERE id=?', req.user.id)));
  });
  app.patch('/api/profile', (req, res) => {
    const name = str(req.body.name?.trim(), 1, 40, 'Nome');
    const bio = str(req.body.bio, 0, 300, 'Bio');
    const avatar = str(req.body.avatar, 1, 32, 'Avatar');
    const status = req.body.status === 'busy' ? 'dnd' : STATUSES.includes(req.body.status) ? req.body.status : 'online';
    // Older clients omit title and bannerColor: keep what is saved.
    const title = req.body.title === undefined ? req.user.title || '' : str(req.body.title, 0, 40, 'Título');
    const color = req.body.bannerColor === undefined ? req.user.banner_color : req.body.bannerColor || null;
    if (color !== null && (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color))) throw fail(400, 'Cor do banner inválida.');
    run('UPDATE users SET name=?,bio=?,avatar=?,status=?,title=?,banner_color=? WHERE id=?', name, bio, avatar, status, title, color?.toLowerCase() ?? null, req.user.id);
    broadcast({ type: 'users-changed' }); broadcast({ type: 'presence', presence: presence() });
    res.json(safeUser(one('SELECT * FROM users WHERE id=?', req.user.id)));
  });
  // Others never learn that someone chose to be invisible.
  app.get('/api/users', (req, res) => res.json(all('SELECT * FROM users WHERE disabled=0').map(u => u.status === 'invisible' && u.id !== req.user.id ? { ...safeUser(u), status: 'online' } : safeUser(u))));
  app.post('/api/invites', admin, (req, res) => {
    if (!requireInvite) return res.json({ url: origin, requireInvite: false });
    rate(`invite:${req.user.id}`, 20, 3600000);
    const code = token();
    run('INSERT INTO invites VALUES(?,?,?,?)', hash(code), 'member', now() + 86400000, 1);
    res.status(201).json({ invite: code, expiresIn: '24 horas', uses: 1 });
  });
  app.delete('/api/users/:id', admin, (req, res) => {
    if (req.params.id === req.user.id) throw fail(400, 'Você não pode remover sua própria conta.');
    run('UPDATE users SET disabled=1 WHERE id=?', req.params.id);
    run('DELETE FROM sessions WHERE user_id=?', req.params.id);
    for (const c of clients.values()) if (c.user.id === req.params.id) c.ws.close(4001, 'Acesso removido');
    broadcast({ type: 'users-changed' }); res.json({ ok: true });
  });
  app.get('/api/channels', (req, res) => res.json(channelList(req.user.id)));
  app.get('/api/unread', (req, res) => {
    // The snapshot counts exactly the messages created before `at` (one created in that same ms arrives by socket), so the client can merge socket events without double counting.
    const ids = channelList(req.user.id).map(c => c.id), at = now();
    const rows = all('SELECT c.id,COALESCE(r.last_read,0) AS lastRead,COUNT(m.id) AS count FROM channels c LEFT JOIN reads r ON r.channel_id=c.id AND r.user_id=? LEFT JOIN messages m ON m.channel_id=c.id AND m.user_id!=? AND m.created>COALESCE(r.last_read,0) AND m.created<? WHERE c.id IN (SELECT value FROM json_each(?)) GROUP BY c.id,r.last_read', req.user.id, req.user.id, at, JSON.stringify(ids));
    res.json({ at, channels: Object.fromEntries(rows.map(c => [c.id, { count: c.count, lastRead: c.lastRead }])) });
  });
  app.post('/api/channels/:id/read', (req, res) => {
    access(req.params.id, req.user.id); rate(`read:${req.user.id}`, readRateMax, readRateMs);
    const until = req.body?.until;
    if (typeof until !== 'number' || !Number.isFinite(until) || until < 0) throw fail(400, 'Marco de leitura inválido.');
    run('INSERT INTO reads(user_id,channel_id,last_read) VALUES(?,?,?) ON CONFLICT(user_id,channel_id) DO UPDATE SET last_read=MAX(reads.last_read,excluded.last_read)', req.user.id, req.params.id, Math.min(until, now()));
    const lastRead = one('SELECT last_read FROM reads WHERE user_id=? AND channel_id=?', req.user.id, req.params.id).last_read;
    for (const c of clients.values()) if (c.user.id === req.user.id) send(c, { type: 'read', channelId: req.params.id, lastRead });
    res.json({ lastRead });
  });
  app.post('/api/channels', admin, (req, res) => {
    const name = str(req.body.name?.trim(), 1, 40, 'Nome do canal');
    const kind = req.body.kind === 'voice' ? 'voice' : 'text';
    if (one('SELECT COUNT(*) AS n FROM channels').n >= 100) throw fail(400, 'Limite de canais atingido.');
    const id = randomUUID(); run('INSERT INTO channels VALUES(?,?,?,NULL)', id, name, kind);
    broadcast({ type: 'channels-changed' }); res.status(201).json({ id, name, kind });
  });
  app.post('/api/dm', (req, res) => {
    const other = one('SELECT id FROM users WHERE id=? AND disabled=0', str(req.body.userId, 1, 64, 'Pessoa'));
    if (!other || other.id === req.user.id) throw fail(400, 'Pessoa inválida.');
    const members = JSON.stringify([req.user.id, other.id].sort());
    let c = one('SELECT * FROM channels WHERE members=? AND kind=?', members, 'dm');
    if (!c) { const id = randomUUID(); run('INSERT INTO channels VALUES(?,?,?,?)', id, 'Conversa privada', 'dm', members); c = one('SELECT * FROM channels WHERE id=?', id); }
    broadcast({ type: 'channels-changed' }, c.id); res.json(c);
  });
  app.get('/api/channels/:id/messages', (req, res) => {
    access(req.params.id, req.user.id);
    const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 200) : '';
    let before = Number(req.query.before) || Number.MAX_SAFE_INTEGER,sequence=0;
    if(req.query.cursor!==undefined){
      const cursor=req.query.cursor;
      if(typeof cursor!=='string'||!/^\d{1,16}:\d{1,16}$/.test(cursor))throw fail(400,'Cursor de histórico inválido.');
      [before,sequence]=cursor.split(':').map(Number);
      if(!Number.isSafeInteger(before)||!Number.isSafeInteger(sequence)||sequence<1)throw fail(400,'Cursor de histórico inválido.');
    }
    const rows = all('SELECT id FROM messages WHERE channel_id=? AND (created,rowid)<(?,?) AND instr(roda_lower(content),roda_lower(?))>0 ORDER BY created DESC,rowid DESC LIMIT 100', req.params.id, before, sequence, q);
    res.json(rows.reverse().map(m => message(m.id)));
  });
  app.post('/api/channels/:id/messages', (req, res) => {
    access(req.params.id, req.user.id); rate(`msg:${req.user.id}`, 60, 60000);
    const content = str(req.body.content?.trim() ?? '', 0, 8000, 'Mensagem');
    const attachment = req.body.attachment || null;
    if (attachment && (typeof attachment !== 'string' || !one('SELECT id FROM uploads WHERE id=? AND user_id=? AND channel_id=?', attachment, req.user.id, req.params.id))) throw fail(400, 'Arquivo inválido.');
    if (!content && !attachment) throw fail(400, 'Escreva algo ou anexe um arquivo.');
    const id = randomUUID(); run('INSERT INTO messages(id,channel_id,user_id,content,created,attachment) VALUES(?,?,?,?,?,?)', id, req.params.id, req.user.id, content, now(), attachment);
    const m = message(id); broadcast({ type: 'message', message: m, new: true }, req.params.id); res.status(201).json(m);
  });
  app.patch('/api/messages/:id', (req, res) => {
    const m = message(req.params.id); if (!m) throw fail(404, 'Mensagem não encontrada.');
    access(m.channel_id, req.user.id);
    if (req.body.pinned !== undefined) {
      if (req.user.role !== 'admin') throw fail(403, 'Somente o administrador pode fixar mensagens.');
      run('UPDATE messages SET pinned=? WHERE id=?', req.body.pinned ? 1 : 0, m.id);
    } else {
      if (m.user_id !== req.user.id) throw fail(403, 'Você só pode editar suas mensagens.');
      run('UPDATE messages SET content=?,edited=? WHERE id=?', str(req.body.content?.trim(), m.attachment ? 0 : 1, 8000, 'Mensagem'), now(), m.id);
    }
    const updated = message(m.id); broadcast({ type: 'message', message: updated }, m.channel_id); res.json(updated);
  });
  app.delete('/api/messages/:id', (req, res) => {
    const m = message(req.params.id); if (!m) throw fail(404, 'Mensagem não encontrada.'); access(m.channel_id, req.user.id);
    if (m.user_id !== req.user.id && req.user.role !== 'admin') throw fail(403, 'Você só pode apagar suas mensagens.');
    run('DELETE FROM messages WHERE id=?', m.id); broadcast({ type: 'message-deleted', id: m.id, channelId: m.channel_id }, m.channel_id); res.json({ ok: true });
  });
  app.post('/api/messages/:id/reactions', (req, res) => {
    const m = message(req.params.id); if (!m) throw fail(404, 'Mensagem não encontrada.'); access(m.channel_id, req.user.id);
    const emoji = req.body.emoji;
    if (!isEmoji(emoji)) throw fail(400, 'Reação inválida.');
    const existing = one('SELECT * FROM reactions WHERE message_id=? AND user_id=? AND emoji=?', m.id, req.user.id, emoji);
    if (existing) run('DELETE FROM reactions WHERE message_id=? AND user_id=? AND emoji=?', m.id, req.user.id, emoji);
    else {
      // At most 20 different emojis on one message.
      if (!one('SELECT 1 FROM reactions WHERE message_id=? AND emoji=?', m.id, emoji) && one('SELECT COUNT(DISTINCT emoji) AS n FROM reactions WHERE message_id=?', m.id).n >= 20) throw fail(400, 'Esta mensagem já tem 20 reações diferentes.');
      run('INSERT INTO reactions VALUES(?,?,?)', m.id, req.user.id, emoji);
    }
    const updated = message(m.id); broadcast({ type: 'message', message: updated }, m.channel_id); res.json(updated);
  });
  app.post('/api/channels/:id/files', express.raw({ type: 'application/octet-stream', limit: '20mb' }), (req, res) => {
    access(req.params.id, req.user.id); rate(`upload:${req.user.id}`, 10, 60000);
    if (!Buffer.isBuffer(req.body) || !req.body.length) throw fail(400, 'Arquivo vazio.');
    const total = one('SELECT coalesce(sum(size),0) AS n FROM uploads').n;
    if (total + req.body.length > 1024 * 1024 * 1024) throw fail(413, 'Armazenamento de 1 GB cheio.');
    let name; try { name = decodeURIComponent(req.headers['x-file-name'] || 'arquivo'); } catch { throw fail(400, 'Nome inválido.'); }
    name = str(name.replace(/[\x00-\x1f\x7f/\\]/g, '_'), 1, 150, 'Nome do arquivo');
    const id = randomUUID(); writeFileSync(join(dataDir, 'uploads', id), req.body, { mode: 0o600 });
    run('INSERT INTO uploads(id,user_id,channel_id,name,size,image) VALUES(?,?,?,?,?,?)', id, req.user.id, req.params.id, name, req.body.length, imageType(req.body) ? 1 : 0);
    res.status(201).json({ id, name, size: req.body.length });
  });
  app.get('/api/files/:id/preview', (req,res)=>{
    const f=one('SELECT * FROM uploads WHERE id=?',req.params.id);if(!f)throw fail(404,'Arquivo não encontrado.');access(f.channel_id,req.user.id);
    const data=readFileSync(join(dataDir,'uploads',f.id)),type=imageType(data);if(!type)throw fail(415,'Imagem não suportada.');
    res.set({'Content-Type':type,'Cache-Control':'private, max-age=3600','X-Content-Type-Options':'nosniff'}).send(data);
  });
  app.get('/api/files/:id/audio', (req,res)=>{
    const f=one('SELECT * FROM uploads WHERE id=?',req.params.id);if(!f)throw fail(404,'Arquivo não encontrado.');access(f.channel_id,req.user.id);
    const path=join(dataDir,'uploads',f.id),b=readFileSync(path);
    const type=b.subarray(0,3).toString()==='ID3'||(b[0]===255&&(b[1]&224)===224)?'audio/mpeg':b.subarray(0,4).toString()==='OggS'?'audio/ogg':b.subarray(0,4).toString()==='fLaC'?'audio/flac':b.subarray(0,4).toString()==='RIFF'&&b.subarray(8,12).toString()==='WAVE'?'audio/wav':b.subarray(4,8).toString()==='ftyp'?'audio/mp4':null;
    if(!type)throw fail(415,'Arquivo de áudio não suportado.');
    res.set({'Content-Type':type,'Cache-Control':'private, max-age=3600','X-Content-Type-Options':'nosniff'});res.sendFile(path);
  });
  app.get('/api/files/:id', (req, res) => {
    const f = one('SELECT * FROM uploads WHERE id=?', req.params.id); if (!f) throw fail(404, 'Arquivo não encontrado.'); access(f.channel_id, req.user.id);
    res.set({ 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}`, 'Cache-Control': 'no-store' });
    res.sendFile(join(dataDir, 'uploads', f.id));
  });
  const music=installMusic({app,access,clients,broadcast,fail,one,rate});
  app.get('/api/rtc', (req, res) => {
    const iceServers = [];
    if (process.env.RODA_STUN_URL) iceServers.push({ urls: process.env.RODA_STUN_URL });
    if (process.env.RODA_TURN_URL && process.env.RODA_TURN_SECRET) {
      const username = `${Math.floor(now() / 1000) + 3600}:${req.user.id}`;
      iceServers.push({ urls: process.env.RODA_TURN_URL.split(','), username, credential: createHmac('sha1', process.env.RODA_TURN_SECRET).update(username).digest('base64') });
    }
    res.json({ iceServers, iceTransportPolicy: process.env.RODA_RELAY_ONLY === '1' ? 'relay' : 'all', network: iceServers.length ? 'internet' : 'private', maxMembers: 6 });
  });
  app.use('/api', (req, res) => res.status(404).json({ error: 'Rota não encontrada.' }));
  app.use(express.static(join(root, 'public'), { etag: true, maxAge: 0 }));
  app.use((err, req, res, next) => {
    const status = err.status || (err.code?.startsWith('SQLITE_CONSTRAINT') ? 409 : 500);
    if (status >= 500) console.error('Falha interna:', err.message);
    res.status(status).json({ error: status >= 500 ? 'Falha interna. Tente novamente.' : err.message });
  });
  server.on('upgrade', (req, socket, head) => {
    if (req.url !== '/ws' || req.headers.origin !== origin || req.headers.host !== new URL(origin).host) { socket.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return; }
    const u = session(req);
    if (!u) { socket.end('HTTP/1.1 401 Unauthorized\r\n\r\n'); return; }
    if ([...clients.values()].filter(c => c.user.id === u.id).length >= 4) { socket.end('HTTP/1.1 429 Too Many Requests\r\n\r\n'); return; }
    wss.handleUpgrade(req, socket, head, ws => {
      const c = { id: randomUUID(), ws, user: safeUser(u), sessionHash: u.session_hash, room: null, media: {}, alive: true };
      clients.set(c.id, c); ws.on('pong', () => c.alive = true);
      send(c, { type: 'welcome', peerId: c.id, presence: presence() }); broadcast({ type: 'presence', presence: presence() });
      ws.on('message', raw => {
        try {
          rate(`ws:${c.id}`, 300, 10000);
          if (!one('SELECT hash FROM sessions WHERE hash=? AND expires>?', c.sessionHash, now())) return ws.close(4001, 'Sessão expirada');
          const data = JSON.parse(raw);
          if (data.type === 'join') {
            const room = access(str(data.room, 1, 64, 'Sala'), c.user.id);
            if (!['voice', 'dm'].includes(room.kind)) throw fail(400, 'Canal sem chamada.');
            if (c.room === room.id) return;
            const peers = [...clients.values()].filter(x => x.room === room.id && x.id !== c.id);
            if (peers.length >= 6) throw fail(409, 'A sala está cheia (6 pessoas).');
            if (peers.some(x => x.user.id === c.user.id)) throw fail(409, 'Sua conta já está nesta chamada.');
            leave(c); c.room = room.id;
            send(c, { type: 'joined', room: c.room, peers: peers.map(x => ({ peerId: x.id, userId: x.user.id, media: x.media })) });
            send(c,{type:'music',state:music.state(c.room)});
            for (const other of peers) send(other, { type: 'peer-joined', peerId: c.id, userId: c.user.id });
            if (rings.get(room.id)?.callee === c.user.id) stopRing(room.id);
            else if (room.kind === 'dm') startRing(room, c);
            broadcast({ type: 'presence', presence: presence() });
          } else if (data.type === 'leave') { leave(c); broadcast({ type: 'presence', presence: presence() }); }
          else if (data.type === 'ring-answer') {
            const room = str(data.room, 1, 64, 'Sala');
            if (rings.get(room)?.callee === c.user.id && data.accept === false) stopRing(room, 'declined');
          }
          else if (data.type === 'signal') {
            const other = clients.get(data.to);
            if (!other || other.id === c.id || !c.room || other.room !== c.room) throw fail(403, 'Participante fora da sala.');
            send(other, { type: 'signal', from: c.id, userId: c.user.id, signal: data.signal });
          } else if (data.type === 'media') {
            c.media = { mic: !!data.mic, camera: !!data.camera, screen: !!data.screen, speaking: !!data.speaking && !!data.mic, deafened: !!data.deafened, recording: !!data.recording, allowClips: !!data.allowClips, viewers: Math.min(5, Math.max(0, Math.trunc(Number(data.viewers)) || 0)) };
            for (const other of clients.values()) if (c.room && other.room === c.room) send(other, { type: 'media', peerId: c.id, media: c.media });
            // The sidebar shows who is muted, deafened or live in each room to everyone.
            if (c.room) broadcast({ type: 'presence-media', peerId: c.id, userId: c.user.id, media: c.media });
          } else if (data.type === 'idle') {
            if (c.idle !== !!data.idle) { c.idle = !!data.idle; broadcast({ type: 'presence', presence: presence() }); }
          } else if (data.type === 'typing') {
            access(str(data.channelId, 1, 64, 'Canal'), c.user.id); rate(`typing:${c.id}`, 10, 10000);
            broadcast({ type: 'typing', channelId: data.channelId, userId: c.user.id }, data.channelId);
          }
        } catch (e) { send(c, { type: 'error', error: e.status ? e.message : 'Mensagem inválida.' }); }
      });
      ws.on('close', () => { leave(c); clients.delete(c.id); if (!closing) broadcast({ type: 'presence', presence: presence() }); });
      ws.on('error', () => ws.close());
    });
  });
  const timer = setInterval(() => {
    for (const c of clients.values()) {
      if (!c.alive || !one('SELECT hash FROM sessions WHERE hash=? AND expires>?', c.sessionHash, now())) { c.ws.terminate(); continue; }
      c.alive = false; c.ws.ping();
    }
    for (const [key, value] of limits) if (value.until < now()) limits.delete(key);
    run('DELETE FROM sessions WHERE expires<?', now());
  }, 30000);
  timer.unref();
  return {
    app, db, dataDir,
    async listen(port = 4317, host = '127.0.0.1') {
      if (!origin && !['127.0.0.1', '::1', 'localhost'].includes(host)) throw new Error('Defina RODA_ORIGIN=https://seu-endereco antes de escutar fora do localhost.');
      if (origin && !origin.startsWith('https://') && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)) throw new Error('Endereços remotos exigem HTTPS.');
      await new Promise(resolve => server.listen(port, host, resolve));
      if (!origin) origin = `http://127.0.0.1:${server.address().port}`;
      boundToLoopback = ['127.0.0.1', '::1', 'localhost'].includes(host);
      return origin;
    },
    async close() { closing = true; clearInterval(timer); for (const r of rings.values()) clearTimeout(r.timer); rings.clear(); for (const c of clients.values()) c.ws.terminate(); await new Promise(r => server.close(r)); wss.close(); db.close(); },
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const roda = await createRoda();
  const url = await roda.listen(Number(process.env.PORT || 4317), process.env.RODA_HOST || '127.0.0.1');
  const signupInfo = process.env.RODA_REQUIRE_INVITE === '0' ? 'Cadastro sem convite habilitado.' : `Convite inicial: ${join(roda.dataDir, 'primeiro-convite.txt')}`;
  console.log(`Roda está em ${url}\n${signupInfo}\nDados privados: ${roda.dataDir}`);
  for (const s of ['SIGINT', 'SIGTERM']) process.on(s, async () => { await roda.close(); process.exit(0); });
}
