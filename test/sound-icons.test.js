import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { createRoda } from '../server/index.js';

const chunk = (type, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4, 'ascii'); data.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
const png = (w, h) => { const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2; return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.alloc((w * 3 + 1) * h))), chunk('IEND', Buffer.alloc(0))]); };
const GIF = Buffer.from('47494638396101000100800000000000ffffff21f904000a0000002c00000000010001000002024401002c00000000010001000002024c01003b', 'hex');
const wav = () => { const b = Buffer.alloc(44 + 96000); b.write('RIFF'); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(48000, 24); b.writeUInt32LE(96000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(b.length - 44, 40); return b; };

async function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'roda-icons-'));
  const server = await createRoda({ dataDir: dir }), origin = await server.listen(0);
  t.after(async () => { await server.close(); rmSync(dir, { recursive: true, force: true }); });
  const req = async (path, method = 'GET', body, cookie = '', extra = {}) => {
    const r = await fetch(origin + '/api' + path, { method, headers: { Origin: origin, 'X-Roda-Request': '1', 'Content-Type': 'application/json', Cookie: cookie, ...extra }, body: body === undefined ? undefined : Buffer.isBuffer(body) ? body : JSON.stringify(body) });
    const json = r.headers.get('content-type')?.includes('json');
    return { status: r.status, type: r.headers.get('content-type'), body: json ? await r.json() : Buffer.from(await r.arrayBuffer()) };
  };
  const login = async (username, invite) => { const r = await fetch(origin + '/api/register', { method: 'POST', headers: { Origin: origin, 'X-Roda-Request': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ username, name: username, password: 'senha-forte-123', invite }) }); return r.headers.get('set-cookie').split(';')[0]; };
  const a = await login('ana', readFileSync(join(dir, 'primeiro-convite.txt'), 'utf8').trim());
  const b = await login('bia', (await req('/invites', 'POST', {}, a)).body.invite);
  return { req, a, b };
}
const upload = (req, cookie, image, type, name = 'Goblin') => req('/sound-icons', 'POST', image, cookie, { 'Content-Type': type, 'X-Icon-Name': encodeURIComponent(name) });

test('galeria: imagens do grupo (PNG 128×128 ou GIF pequeno), visíveis a todos', async t => {
  const { req, a, b } = await setup(t);
  const icon = await upload(req, b, png(128, 128), 'image/png');
  assert.equal(icon.status, 201); assert.equal(icon.body.name, 'Goblin');
  assert.equal((await upload(req, b, GIF, 'image/gif', 'Dança')).status, 201);
  assert.equal((await upload(req, b, png(512, 512), 'image/png')).status, 400, 'tamanho errado');
  assert.equal((await upload(req, b, Buffer.from('nada'), 'image/png')).status, 400);
  assert.equal((await upload(req, b, png(128, 128), 'image/png', '')).status, 400, 'nome obrigatório');
  const list = (await req('/sound-icons', 'GET', undefined, a)).body;
  assert.deepEqual(list.map(i => i.name).sort(), ['Dança', 'Goblin']);
  const image = await req(`/sound-icons/${icon.body.id}`, 'GET', undefined, a);
  assert.equal(image.status, 200); assert.equal(image.type, 'image/png');
});

test('som usa emoji ou imagem da galeria; remover a imagem tira do som', async t => {
  const { req, a, b } = await setup(t);
  const icon = (await upload(req, b, png(128, 128), 'image/png')).body;
  const sound = (await req('/sounds', 'POST', wav(), b, { 'Content-Type': 'audio/wav', 'X-Sound-Name': 'Risada', 'X-Sound-Icon': icon.id })).body;
  assert.equal(sound.icon, icon.id); assert.equal(sound.emoji, null);
  const withEmoji = (await req(`/sounds/${sound.id}`, 'PATCH', { emoji: '😂' }, b)).body;
  assert.equal(withEmoji.emoji, '😂'); assert.equal(withEmoji.icon, null, 'emoji substitui a imagem');
  const back = (await req(`/sounds/${sound.id}`, 'PATCH', { icon: icon.id }, b)).body;
  assert.equal(back.icon, icon.id); assert.equal(back.emoji, null);
  assert.equal((await req(`/sounds/${sound.id}`, 'PATCH', { icon: 'nao-existe' }, b)).status, 400);
  assert.equal((await req(`/sound-icons/${icon.id}`, 'DELETE', undefined, a)).status, 200, 'admin remove');
  assert.equal((await req('/sounds', 'GET', undefined, b)).body.find(s => s.id === sound.id).icon, null);
  const other = (await upload(req, a, png(128, 128), 'image/png')).body;
  assert.equal((await req(`/sound-icons/${other.id}`, 'DELETE', undefined, b)).status, 403, 'só quem enviou ou admin');
});
