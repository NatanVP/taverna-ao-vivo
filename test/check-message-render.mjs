// Chat rendering: previews only for images, unchanged rows kept across new messages.
import { chromium, expect } from '@playwright/test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082', 'hex');
const dataDir = mkdtempSync(join(tmpdir(), 'roda-render-'));
const server = await createRoda({ dataDir }), origin = await server.listen(0);
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext();
  const headers = { Origin: origin, 'X-Roda-Request': '1' };
  const invite = readFileSync(join(dataDir, 'primeiro-convite.txt'), 'utf8').trim();
  expect((await context.request.post(origin + '/api/register', { headers, data: { username: 'ana', name: 'Ana', password: 'senha-longa-teste', invite } })).status()).toBe(201);
  const page = await context.newPage(), errors = [], previews = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => { if (r.url().endsWith('/preview')) previews.push(r.url()); });
  await page.goto(origin); await expect(page.locator('#connection')).toHaveText('● Conectado');
  async function attach(name, mimeType, buffer) {
    await page.locator('#file-input').setInputFiles({ name, mimeType, buffer });
    await expect(page.locator('#attachment-preview')).toBeVisible();
    await page.locator('#message-input').press('Enter');
    await expect(page.locator('.file-link', { hasText: name })).toHaveCount(1);
  }
  await attach('notas.txt', 'text/plain', Buffer.from('não é imagem'));
  await attach('foto.png', 'image/png', PNG);
  await expect(page.locator('img.chat-image')).toHaveCount(1);
  await page.locator('.message').first().evaluate(row => { row.dataset.marker = 'kept'; });
  for (let i = 0; i < 5; i++) {
    await page.locator('#message-input').fill('mensagem ' + i); await page.locator('#message-input').press('Enter');
    await expect(page.locator('.message-text', { hasText: 'mensagem ' + i })).toHaveCount(1);
  }
  await expect(page.locator('.message[data-marker="kept"]')).toHaveCount(1);
  const txtId = await page.locator('.file-link', { hasText: 'notas.txt' }).getAttribute('href');
  expect(previews.filter(u => u.includes(txtId.split('/').pop()))).toEqual([]);
  expect(previews.length).toBe(1);
  // A changed message is redrawn: reacting updates the row in place.
  await page.locator('.message').first().hover();
  await page.locator('.message').first().getByRole('button', { name: 'Reagir' }).click();
  await page.locator('.emoji-picker').getByRole('searchbox').fill('fogo');
  await page.locator('.emoji-picker .emoji-grid button').filter({ hasText: /^🔥$/u }).click();
  await expect(page.locator('.message').first().getByRole('button', { name: '🔥 1' })).toBeVisible();
  expect(errors).toEqual([]);
  console.log('PASS: prévia só para imagens (1 pedido) e linhas inalteradas preservadas.');
} finally { await browser.close(); await server.close(); rmSync(dataDir, { recursive: true, force: true }); }
