// One emoji picker with every standard emoji, search in Portuguese and recents, used for
// messages, reactions, the profile emoji and soundboard sounds.
import { chromium, expect } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { createRoda } from '../server/index.js';

const wav = seconds => { const b = Buffer.alloc(44 + seconds * 96000); b.write('RIFF'); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(48000, 24); b.writeUInt32LE(96000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(b.length - 44, 40); return b; };
const chunk = (type, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4, 'ascii'); data.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
const png = (w, h) => { const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2; const raw = Buffer.alloc((w * 3 + 1) * h, 0x90); for (let y = 0; y < h; y++) raw[y * (w * 3 + 1)] = 0; return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]); };
const dataDir = mkdtempSync(join(tmpdir(), 'roda-emoji-ui-'));
const server = await createRoda({ dataDir, requireInvite: false }), origin = await server.listen(0);
const browser = await chromium.launch({ headless: true, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
try {
  const headers = { Origin: origin, 'X-Roda-Request': '1' };
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['microphone', 'camera'] });
  await ctx.request.post(origin + '/api/register', { headers, data: { username: 'ana', name: 'Ana', password: 'senha-forte-123' } });
  const p = await ctx.newPage(), errors = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(origin); await expect(p.locator('#connection')).toHaveText('● Conectado');
  const picker = p.locator('.emoji-picker');
  const pick = async (query, emoji) => { await expect(picker).toBeVisible(); await picker.getByRole('searchbox').fill(query); await picker.locator('.emoji-grid button').filter({ hasText: new RegExp(`^${emoji}$`, 'u') }).first().click(); await expect(picker).toBeHidden(); };

  // Mensagem: todos os emojis, busca em português, recentes no topo.
  await p.locator('#emoji-button').click();
  await expect.poll(() => picker.locator('.emoji-grid button').count()).toBeGreaterThan(1800);
  await expect(picker.getByRole('tab')).toHaveCount(10);
  await pick('dragão', '🐉');
  await expect(p.locator('#message-input')).toHaveValue(/🐉/);
  await p.locator('#emoji-button').click();
  await expect(picker.locator('.emoji-recent button').first()).toHaveText('🐉');
  await p.keyboard.press('Escape'); await expect(picker).toBeHidden();

  // Reação com qualquer emoji.
  await p.locator('#message-input').fill('Rolei 20 natural!'); await p.locator('#message-input').press('Enter');
  const message = p.locator('.message', { hasText: 'Rolei 20 natural!' });
  await message.hover(); await message.getByRole('button', { name: 'Reagir' }).click();
  await pick('fogo', '🔥');
  await expect(message.locator('.message-reactions')).toContainText('🔥 1');

  // Perfil: emoji escolhido pelo seletor.
  await p.locator('#my-profile').click();
  await p.locator('#modal').getByRole('button', { name: /Escolher emoji/ }).click();
  await pick('raposa', '🦊');
  await p.getByRole('button', { name: 'Salvar perfil' }).click();
  await expect(p.locator('#my-avatar')).toContainText('🦊');
  await p.locator('#close-modal').click();

  // Som: emoji ao salvar e trocado depois.
  await p.locator('#voices button').first().click(); await expect(p.locator('#call-controls')).toBeVisible();
  await p.locator('#call-soundboard').click();
  await p.getByLabel('Adicionar arquivo de som').setInputFiles({ name: 'risada.wav', mimeType: 'audio/wav', buffer: wav(2) });
  await p.getByLabel('Nome do som', { exact: true }).fill('Risada');
  await p.locator('#modal').getByRole('button', { name: /Emoji do som/ }).click();
  await pick('rir', '😂');
  await p.getByRole('button', { name: 'Salvar para todos' }).click();
  const row = p.locator('.sound-library-row', { hasText: 'Risada' });
  await expect(row.locator('.sound-emoji')).toHaveText('😂');
  await row.getByRole('button', { name: 'Trocar emoji de Risada' }).click();
  await pick('fogo', '🔥');
  await expect(row.locator('.sound-emoji')).toHaveText('🔥');
  await row.getByRole('button', { name: 'Tocar' }).click();
  await p.locator('#close-modal').click();
  await expect(p.locator('.tile-sound')).toContainText('🔥 Risada');

  // Imagem enviada vai para a galeria do grupo e vira o ícone do som.
  await p.locator('#call-soundboard').click();
  await row.getByRole('button', { name: 'Trocar emoji de Risada' }).click();
  await expect(picker.locator('.emoji-gallery')).toContainText('Imagens do grupo');
  await picker.getByLabel('Enviar imagem para a galeria').setInputFiles({ name: 'goblin.png', mimeType: 'image/png', buffer: png(300, 200) });
  await expect(picker).toBeHidden();
  await expect(row.locator('.sound-emoji img')).toHaveAttribute('src', /^\/api\/sound-icons\//);
  await row.getByRole('button', { name: 'Trocar emoji de Risada' }).click();
  await expect(picker.locator('.emoji-gallery').getByRole('button', { name: 'goblin', exact: true })).toBeVisible();
  await picker.locator('.emoji-gallery').getByRole('button', { name: 'goblin', exact: true }).click();
  await row.getByRole('button', { name: 'Tocar' }).click();
  await p.locator('#close-modal').click();
  await expect(p.locator('.tile-sound img')).toBeVisible();
  await expect(p.locator('.tile-sound')).toContainText('Risada');
  expect(errors).toEqual([]);
  console.log('PASS: seletor com todos os emojis e busca em português; mensagem, reação, perfil e som.');
} finally { await browser.close(); await server.close(); rmSync(dataDir, { recursive: true, force: true }); }
