import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { createRoda } from '../server/index.js';

const chunk = (type, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4, 'ascii'); data.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
function png(width, height) {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((width * 3 + 1) * height);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const GIF = Buffer.from('47494638396101000100800000000000ffffff21f904000a0000002c00000000010001000002024401002c00000000010001000002024c01003b', 'hex');

async function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'roda-banner-'));
  const server = await createRoda({ dataDir: dir }), origin = await server.listen(0);
  t.after(async () => { await server.close(); rmSync(dir, { recursive: true, force: true }); });
  const req = async (path, method = 'GET', body, cookie = '', type = 'application/json') => {
    const r = await fetch(origin + '/api' + path, { method, headers: { Origin: origin, 'X-Roda-Request': '1', 'Content-Type': type, Cookie: cookie }, body: body === undefined ? undefined : Buffer.isBuffer(body) ? body : JSON.stringify(body) });
    const isJson = r.headers.get('content-type')?.includes('json');
    return { status: r.status, type: r.headers.get('content-type'), body: isJson ? await r.json() : Buffer.from(await r.arrayBuffer()), cookie: r.headers.get('set-cookie')?.split(';')[0] };
  };
  const a = await req('/register', 'POST', { username: 'ana', name: 'Ana', password: 'senha-forte-123', invite: readFileSync(join(dir, 'primeiro-convite.txt'), 'utf8').trim() });
  const b = await req('/register', 'POST', { username: 'bia', name: 'Bia', password: 'senha-forte-123', invite: (await req('/invites', 'POST', {}, a.cookie)).body.invite });
  return { req, a, b };
}
const profile = { name: 'Bia', bio: 'Oi', avatar: '🎻', status: 'online' };

test('perfil: título e cor do banner são salvos; cliente antigo não os apaga', async t => {
  const { req, a, b } = await setup(t);
  const saved = await req('/profile', 'PATCH', { ...profile, title: 'Barda de nível 7', bannerColor: '#6a3fa0' }, b.cookie);
  assert.equal(saved.status, 200);
  assert.equal(saved.body.title, 'Barda de nível 7'); assert.equal(saved.body.bannerColor, '#6a3fa0'); assert.equal(saved.body.bannerUrl, null);
  const seen = (await req('/users', 'GET', undefined, a.cookie)).body.find(u => u.username === 'bia');
  assert.equal(seen.title, 'Barda de nível 7'); assert.equal(seen.bannerColor, '#6a3fa0');
  const old = await req('/profile', 'PATCH', { ...profile, bio: 'Cliente antigo' }, b.cookie);
  assert.equal(old.body.title, 'Barda de nível 7', 'PATCH sem title mantém o título');
  assert.equal(old.body.bannerColor, '#6a3fa0', 'PATCH sem bannerColor mantém a cor');
  const cleared = await req('/profile', 'PATCH', { ...profile, title: '', bannerColor: '' }, b.cookie);
  assert.equal(cleared.body.title, ''); assert.equal(cleared.body.bannerColor, null);
  assert.equal((await req('/profile', 'PATCH', { ...profile, bannerColor: 'red;background:url(x)' }, b.cookie)).status, 400);
  assert.equal((await req('/profile', 'PATCH', { ...profile, bannerColor: ['#aaaaaa'] }, b.cookie)).status, 400, 'cor que não é texto');
  assert.equal((await req('/profile', 'PATCH', { ...profile, title: 'x'.repeat(41) }, b.cookie)).status, 400);
});

test('banner: PNG 960×384 ou GIF; outras imagens recusadas; remover e usuário removido', async t => {
  const { req, a, b } = await setup(t);
  assert.equal((await req('/profile/banner', 'PUT', png(512, 512), b.cookie, 'image/png')).status, 400, 'tamanho errado');
  assert.equal((await req('/profile/banner', 'PUT', Buffer.from('não é imagem'), b.cookie, 'image/png')).status, 400);
  const put = await req('/profile/banner', 'PUT', png(960, 384), b.cookie, 'image/png');
  assert.equal(put.status, 200);
  assert.match(put.body.bannerUrl, /^\/api\/banners\/[a-f0-9-]+\?v=[a-f0-9-]+$/);
  const got = await req(put.body.bannerUrl.slice(4), 'GET', undefined, a.cookie);
  assert.equal(got.status, 200); assert.equal(got.type, 'image/png');
  const gif = await req('/profile/banner', 'PUT', GIF, b.cookie, 'image/gif');
  assert.equal(gif.status, 200); assert.notEqual(gif.body.bannerUrl, put.body.bannerUrl);
  assert.equal((await req(gif.body.bannerUrl.slice(4), 'GET', undefined, a.cookie)).type, 'image/gif');
  const removed = await req('/profile/banner', 'DELETE', undefined, b.cookie);
  assert.equal(removed.body.bannerUrl, null);
  assert.equal((await req(gif.body.bannerUrl.slice(4), 'GET', undefined, a.cookie)).status, 404);
  const again = await req('/profile/banner', 'PUT', png(960, 384), b.cookie, 'image/png');
  assert.equal((await req(`/users/${again.body.id}`, 'DELETE', undefined, a.cookie)).status, 200);
  assert.equal((await req(again.body.bannerUrl.slice(4), 'GET', undefined, a.cookie)).status, 404, 'banner de quem foi removido');
  assert.equal((await req(again.body.bannerUrl.slice(4))).status, 401, 'só para quem está logado');
});
