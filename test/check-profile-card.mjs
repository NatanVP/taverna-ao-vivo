// Taverna part 3: profile banner, title and the profile card opened from a message or the member list.
import { chromium, expect } from '@playwright/test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { createRoda } from '../server/index.js';

const chunk = (type, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4, 'ascii'); data.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
function png(width, height) {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((width * 3 + 1) * height, 0x80);
  for (let y = 0; y < height; y++) raw[y * (width * 3 + 1)] = 0;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// The profile is a settings page: saving keeps the window open until it is closed.
const saveProfile = async page => { const save = page.getByRole('button', { name: 'Salvar perfil' }); await save.click(); await expect(save).toBeEnabled(); await page.locator('#close-modal').click(); };
const dataDir = mkdtempSync(join(tmpdir(), 'roda-profile-card-'));
const server = await createRoda({ dataDir }), origin = await server.listen(0);
const browser = await chromium.launch({ headless: true });
try {
  const headers = { Origin: origin, 'X-Roda-Request': '1' };
  const aContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const bContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await aContext.request.post(origin + '/api/register', { headers, data: { username: 'ana', name: 'Ana', password: 'senha-forte-123', invite: readFileSync(join(dataDir, 'primeiro-convite.txt'), 'utf8').trim() } });
  const invite = (await (await aContext.request.post(origin + '/api/invites', { headers, data: {} })).json()).invite;
  await bContext.request.post(origin + '/api/register', { headers, data: { username: 'bia', name: 'Bia', password: 'senha-forte-123', invite } });
  const general = (await (await aContext.request.get(origin + '/api/channels')).json()).find(c => c.kind === 'text');
  await aContext.request.post(origin + `/api/channels/${general.id}/messages`, { headers, data: { content: 'Quem traz os dados?' } });
  const a = await aContext.newPage(), b = await bContext.newPage(), errors = [];
  for (const p of [a, b]) { p.on('pageerror', e => errors.push(e.message)); await p.goto(origin); await expect(p.locator('#connection')).toHaveText('● Conectado'); }

  // Ana monta o perfil: título, bio, cor e banner, com prévia do cartão no editor.
  await a.locator('#my-profile').click();
  await a.locator('#modal input[name=title]').fill('Barda de nível 7');
  await a.locator('#modal textarea[name=bio]').fill('Toco alaúde e erro rolagens.');
  await a.locator('#modal input[name=bannerColor]').fill('#6a3fa0');
  await expect(a.locator('#modal .profile-card .profile-banner')).toHaveCSS('background-color', 'rgb(106, 63, 160)');
  await a.locator('#modal input[name=banner]').setInputFiles({ name: 'banner.png', mimeType: 'image/png', buffer: png(1200, 600) });
  await expect(a.locator('#modal .profile-card .profile-banner img')).toHaveCount(1);
  await saveProfile(a);

  // Bia clica no nome da Ana numa mensagem e vê o cartão.
  await b.locator('.message-meta strong', { hasText: 'Ana' }).first().click();
  const card = b.locator('#modal .profile-card');
  await expect(card.locator('.profile-banner img')).toHaveAttribute('src', /^\/api\/banners\/[a-f0-9-]+\?v=/);
  await expect(card).toContainText('Barda de nível 7');
  await expect(card).toContainText('@ana');
  await expect(card).toContainText('Toco alaúde e erro rolagens.');
  await card.getByRole('button', { name: 'Enviar mensagem' }).click();
  await expect(b.locator('#channel-title')).toHaveText('Ana');

  // Sem banner, o cartão usa a cor escolhida; a foto do autor também abre o cartão.
  await a.locator('#my-profile').click();
  await a.getByRole('button', { name: 'Remover banner' }).click();
  await saveProfile(a);
  await b.locator('#channels button', { hasText: 'geral' }).click();
  await b.locator('.message > .avatar').first().click();
  await expect(card.locator('.profile-banner img')).toHaveCount(0);
  await expect(card.locator('.profile-banner')).toHaveCSS('background-color', 'rgb(106, 63, 160)');
  await b.locator('#close-modal').click();

  // Na lista de membros, o próprio cartão leva ao editor.
  await b.locator('#people .person', { hasText: 'Bia (você)' }).click();
  await card.getByRole('button', { name: 'Editar perfil' }).click();
  await expect(b.getByRole('button', { name: 'Salvar perfil' })).toBeVisible();
  expect(errors).toEqual([]);
  console.log('PASS: banner, cor, título e cartão de perfil a partir da mensagem e da lista de membros.');
} finally { await browser.close(); await server.close(); rmSync(dataDir, { recursive: true, force: true }); }
