import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';
import { isEmoji } from '../server/emoji.js';

const wav = () => { const b = Buffer.alloc(44 + 96000); b.write('RIFF'); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(48000, 24); b.writeUInt32LE(96000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(b.length - 44, 40); return b; };

test('emoji: um único emoji (inclusive família, bandeira e tecla), nada de texto', () => {
  for (const e of ['😂', '🐉', '❤️', '👨‍👩‍👧‍👦', '🇧🇷', '🏴󠁧󠁢󠁳󠁣󠁴󠁿', '1️⃣', '👍🏽']) assert.equal(isEmoji(e), true, e);
  for (const e of ['', 'a', '1', '😂😂', ':)', '😂 ', '<b>', null, 7, '😂'.repeat(20)]) assert.equal(isEmoji(e), false, String(e));
});

async function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'roda-emoji-'));
  const server = await createRoda({ dataDir: dir }), origin = await server.listen(0);
  t.after(async () => { await server.close(); rmSync(dir, { recursive: true, force: true }); });
  const req = async (path, method = 'GET', body, cookie = '', extra = {}) => {
    const r = await fetch(origin + '/api' + path, { method, headers: { Origin: origin, 'X-Roda-Request': '1', 'Content-Type': 'application/json', Cookie: cookie, ...extra }, body: body === undefined ? undefined : Buffer.isBuffer(body) ? body : JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };
  const login = async (username, invite) => { const r = await fetch(origin + '/api/register', { method: 'POST', headers: { Origin: origin, 'X-Roda-Request': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ username, name: username, password: 'senha-forte-123', invite }) }); return r.headers.get('set-cookie').split(';')[0]; };
  const a = await login('ana', readFileSync(join(dir, 'primeiro-convite.txt'), 'utf8').trim());
  const b = await login('bia', (await req('/invites', 'POST', {}, a)).body.invite);
  return { req, a, b };
}

test('reações aceitam qualquer emoji; texto continua recusado', async t => {
  const { req, a } = await setup(t);
  const m = (await req('/channels/geral/messages', 'POST', { content: 'oi' }, a)).body;
  for (const emoji of ['🐉', '🇧🇷', '👨‍👩‍👧‍👦']) assert.equal((await req(`/messages/${m.id}/reactions`, 'POST', { emoji }, a)).status, 200, emoji);
  for (const emoji of ['oi', '😂😂', '']) assert.equal((await req(`/messages/${m.id}/reactions`, 'POST', { emoji }, a)).status, 400, emoji);
  // At most 20 different emojis per message; existing ones can still be toggled.
  const more = ['😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂', '🙂', '🙃', '😉', '😊', '😇', '🥰', '😍', '🤩', '😘'];
  for (const emoji of more) assert.equal((await req(`/messages/${m.id}/reactions`, 'POST', { emoji }, a)).status, 200, emoji);
  assert.equal((await req(`/messages/${m.id}/reactions`, 'POST', { emoji: '🤡' }, a)).status, 400, '21º emoji diferente');
  assert.equal((await req(`/messages/${m.id}/reactions`, 'POST', { emoji: '🐉' }, a)).status, 200, 'alternar um que já existe');
});

test('perfil: emoji longo (bandeira com etiquetas) cabe no avatar', async t => {
  const { req, a } = await setup(t);
  assert.equal((await req('/profile', 'PATCH', { name: 'Ana', bio: '', avatar: '🏴󠁧󠁢󠁳󠁣󠁴󠁿', status: 'online' }, a)).body.avatar, '🏴󠁧󠁢󠁳󠁣󠁴󠁿');
});

test('sons: emoji ao salvar e trocado depois só pelo autor ou admin', async t => {
  const { req, a, b } = await setup(t);
  const upload = (cookie, emoji) => req('/sounds', 'POST', wav(), cookie, { 'Content-Type': 'audio/wav', 'X-Sound-Name': 'Risada', ...(emoji === undefined ? {} : { 'X-Sound-Emoji': encodeURIComponent(emoji) }) });
  const plain = await upload(b);
  assert.equal(plain.status, 201); assert.equal(plain.body.emoji, null, 'cliente antigo: sem emoji');
  const withEmoji = await upload(b, '😂');
  assert.equal(withEmoji.body.emoji, '😂');
  assert.equal((await upload(b, 'texto')).status, 400);
  assert.equal((await req('/sounds', 'GET', undefined, a)).body.find(s => s.id === withEmoji.body.id).emoji, '😂');
  assert.equal((await req(`/sounds/${plain.body.id}`, 'PATCH', { emoji: '🔥' }, b)).body.emoji, '🔥');
  assert.equal((await req(`/sounds/${plain.body.id}`, 'PATCH', { emoji: '🐉' }, a)).status, 200, 'admin pode');
  const c = await req('/sounds', 'POST', wav(), a, { 'Content-Type': 'audio/wav', 'X-Sound-Name': 'Do admin' });
  assert.equal((await req(`/sounds/${c.body.id}`, 'PATCH', { emoji: '🐉' }, b)).status, 403, 'outro membro não');
  assert.equal((await req(`/sounds/${plain.body.id}`, 'PATCH', { emoji: 'x' }, b)).status, 400);
  assert.equal((await req(`/sounds/${plain.body.id}`, 'PATCH', { emoji: null }, b)).body.emoji, null, 'remover emoji');
});
