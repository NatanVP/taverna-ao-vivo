// Chat sync: history fetch vs WebSocket events, stale "load older", upload id, auto-scroll.
import { chromium, expect } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';

const dataDir = mkdtempSync(join(tmpdir(), 'roda-sync-'));
const server = await createRoda({ dataDir, requireInvite: false }), origin = await server.listen(0);
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 700 } });
  const headers = { Origin: origin, 'X-Roda-Request': '1' };
  expect((await context.request.post(origin + '/api/register', { headers, data: { username: 'ana', name: 'Ana', password: 'senha-longa-teste' } })).status()).toBe(201);
  const post = async (channel, content) => (await (await context.request.post(`${origin}/api/channels/${channel}/messages`, { headers, data: { content } })).json());
  const channels = await (await context.request.get(origin + '/api/channels', { headers })).json();
  const A = channels.find(c => c.kind === 'text').id;
  const B = (await (await context.request.post(origin + '/api/channels', { headers, data: { name: 'segundo', kind: 'text' } })).json()).id;
  await post(B, 'b-0');
  // Posting is rate limited per person (60/min): seed the history from three accounts.
  const seeders = [context];
  for (const n of ['bia', 'caio']) { const c = await browser.newContext(); await c.request.post(origin + '/api/register', { headers, data: { username: n, name: n, password: 'senha-longa-teste' } }); seeders.push(c); }
  for (let i = 0; i < 130; i++) await (await seeders[i % 3].request.post(`${origin}/api/channels/${A}/messages`, { headers, data: { content: 'a-' + i } })).json();
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(origin); await expect(page.locator('#connection')).toHaveText('● Conectado');
  const text = t => page.locator('.message-text', { hasText: t });
  const go = name => page.locator('#channels button', { hasText: name }).click();
  await expect(text('a-129')).toHaveCount(1);
  const chatMetrics = () => page.locator('#chat').evaluate(c => c.scrollHeight - c.scrollTop - c.clientHeight);

  // (1) A message that arrives over the socket while the history request is in flight survives it.
  {
    let release; const gate = new Promise(r => { release = r; }), seen = new Promise(r => { page.once('request', () => r()); });
    await page.route(`**/api/channels/${B}/messages?q=`, async route => { const resp = await route.fetch(); await gate; await route.fulfill({ response: resp }); }, { times: 1 });
    await go('segundo');
    await seen; const sent = await post(B, 'chegou-durante'); await page.waitForTimeout(300);
    release();
    await expect(text('b-0')).toHaveCount(1);
    await expect(text('chegou-durante')).toHaveCount(1);
    expect(sent.id).toBeTruthy();
    await go('geral'); await expect(text('a-129')).toHaveCount(1);
  }

  // (2) "Carregar anteriores" answered after switching channel must not leak into the new one.
  {
    await expect(page.locator('#load-older')).toBeVisible();
    let release; const gate = new Promise(r => { release = r; });
    await page.route(`**/api/channels/${A}/messages?before=*`, async route => { const resp = await route.fetch(); await gate; await route.fulfill({ response: resp }); }, { times: 1 });
    await page.locator('#load-older').click(); await page.waitForTimeout(200);
    await go('segundo'); await expect(text('b-0')).toHaveCount(1);
    release(); await page.waitForTimeout(500);
    await expect(page.locator('.message-text', { hasText: /^a-\d+$/ })).toHaveCount(0);
    await expect(text('b-0')).toHaveCount(1);
    await go('geral'); await expect(text('a-129')).toHaveCount(1);
  }

  // (3) An oversized file picked during a valid upload must not leave the composer stuck.
  {
    let release; const gate = new Promise(r => { release = r; });
    await page.route(`**/api/channels/${A}/files`, async route => { await gate; await route.continue(); }, { times: 1 });
    await page.locator('#file-input').setInputFiles({ name: 'ok.txt', mimeType: 'text/plain', buffer: Buffer.from('ok') });
    await page.waitForTimeout(200);
    await page.locator('#file-input').setInputFiles({ name: 'grande.bin', mimeType: 'application/octet-stream', buffer: Buffer.alloc(21 * 1024 * 1024) });
    await expect(page.locator('.toast, #toast').filter({ hasText: '20 MB' }).first()).toBeVisible();
    release();
    await expect(page.locator('#attachment-preview')).toContainText('ok.txt');
    await page.locator('#message-input').fill('com anexo'); await page.locator('#message-input').press('Enter');
    await expect(text('com anexo')).toHaveCount(1);
    await expect(page.locator('#toast, .toast').filter({ hasText: 'Aguarde' })).toHaveCount(0);
  }

  // (4) Reading old messages: incoming messages do not yank the view down; own messages do.
  {
    await expect.poll(() => page.locator('#chat').evaluate(c => { c.scrollTop = 0; return c.scrollTop; })).toBe(0);
    await seeders[1].request.post(`${origin}/api/channels/${A}/messages`, { headers, data: { content: 'mensagem-da-bia' } });
    await expect(text('mensagem-da-bia')).toHaveCount(1);
    expect(await chatMetrics()).toBeGreaterThan(400);
    await page.locator('#message-input').fill('minha'); await page.locator('#message-input').press('Enter');
    await expect(text('minha')).toHaveCount(1);
    await expect.poll(chatMetrics).toBeLessThan(5);
    await go('segundo'); await expect.poll(chatMetrics).toBeLessThan(5);
  }
  expect(errors).toEqual([]);
  console.log('PASS: histórico reconciliado com o WebSocket, anteriores descartado ao trocar de canal, upload não trava, rolagem respeita a leitura.');
} finally { await browser.close(); await server.close(); rmSync(dataDir, { recursive: true, force: true }); }
