// Video tiles fit the call area: medium size, never a scrollbar for a single call.
import { chromium, expect } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';

const dataDir = mkdtempSync(join(tmpdir(), 'roda-grid-'));
const server = await createRoda({ dataDir, requireInvite: false }), origin = await server.listen(0);
const browser = await chromium.launch({ headless: true, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
try {
  const headers = { Origin: origin, 'X-Roda-Request': '1' };
  const contexts = [];
  for (const name of ['ana', 'bia']) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['microphone', 'camera'] });
    await ctx.request.post(origin + '/api/register', { headers, data: { username: name, name, password: 'senha-forte-123' } });
    contexts.push(ctx);
  }
  const a = await contexts[0].newPage(), errors = [];
  a.on('pageerror', e => errors.push(e.message));
  await a.goto(origin); await expect(a.locator('#connection')).toHaveText('● Conectado');
  await a.locator('#voices button').first().click(); await expect(a.locator('#call-controls')).toBeVisible();

  const layout = () => a.evaluate(() => {
    const panel = document.querySelector('#call-panel'), videos = document.querySelector('#videos'), area = videos.getBoundingClientRect();
    const tiles = [...videos.querySelectorAll('.video-tile')].filter(t => t.offsetParent).map(t => t.getBoundingClientRect());
    return { scroll: panel.scrollHeight - panel.clientHeight, tiles: tiles.map(t => Math.round(t.width)), inside: tiles.every(t => t.top >= area.top - 1 && t.bottom <= area.bottom + 1 && t.left >= area.left - 1 && t.right <= area.right + 1) };
  });
  const fits = async label => {
    await expect.poll(layout, { message: label }).toMatchObject({ scroll: 0, inside: true });
    const { tiles } = await layout();
    for (const w of tiles) { expect(w, label).toBeLessThanOrEqual(640); expect(w, label).toBeGreaterThan(200); }
  };

  await fits('sozinho, sem câmera, chat recolhido');
  await a.locator('#camera-toggle').click(); await expect(a.locator('#videos video')).toHaveCount(1);
  await fits('sozinho, com câmera, chat recolhido');
  await a.locator('#chat-toggle').click(); await expect(a.locator('#chat')).toBeVisible();
  await fits('sozinho, com câmera, chat aberto embaixo');

  const b = await contexts[1].newPage(); await b.goto(origin); await expect(b.locator('#connection')).toHaveText('● Conectado');
  await b.locator('#voices button').first().click();
  await expect.poll(async () => (await layout()).tiles.length).toBe(2);
  await fits('duas pessoas, chat aberto embaixo');
  await a.locator('#chat-toggle').click();
  await fits('duas pessoas, chat recolhido');

  await a.setViewportSize({ width: 390, height: 844 });
  await expect.poll(async () => (await layout()).scroll).toBe(0);
  expect(errors).toEqual([]);
  console.log('PASS: quadros do tamanho certo, sem barra de rolagem na chamada (1 e 2 pessoas, chat aberto e recolhido, celular).');
} finally { await browser.close(); await server.close(); rmSync(dataDir, { recursive: true, force: true }); }
