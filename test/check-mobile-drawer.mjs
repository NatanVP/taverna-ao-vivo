// Taverna part 6: on a phone the channel bar is a drawer that opens from ☰ and closes on its own.
import { chromium, expect } from '@playwright/test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';

const dataDir = mkdtempSync(join(tmpdir(), 'roda-mobile-drawer-'));
const server = await createRoda({ dataDir }), origin = await server.listen(0);
const browser = await chromium.launch({ headless: true, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
try {
  const headers = { Origin: origin, 'X-Roda-Request': '1' };
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, permissions: ['microphone', 'camera'] });
  await context.request.post(origin + '/api/register', { headers, data: { username: 'ana', name: 'Ana', password: 'senha-forte-123', invite: readFileSync(join(dataDir, 'primeiro-convite.txt'), 'utf8').trim() } });
  const p = await context.newPage(), errors = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(origin); await expect(p.locator('#connection')).toHaveText('● Conectado');
  const sidebar = p.locator('#conversations-sidebar'), toggle = p.locator('#sidebar-toggle');
  const inView = async () => { const r = await sidebar.boundingBox(); return !!r && r.x >= -1 && r.x + r.width <= 391; };
  const noOverflow = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

  // Closed at start: the chat takes the whole width.
  await expect.poll(inView).toBe(false);
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(toggle).toHaveAttribute('aria-label', 'Abrir canais');
  expect((await p.locator('#chat').boundingBox()).width).toBeGreaterThan(350);
  expect(await noOverflow()).toBe(true);

  // ☰ opens it over the chat, with its normal width and texts.
  await toggle.click();
  await expect.poll(inView).toBe(true);
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  expect((await sidebar.boundingBox()).width).toBeGreaterThan(260);
  await expect(p.locator('.group-card')).toBeVisible();
  await p.screenshot({ path: 'artifacts/mobile-drawer-open.png' });

  // Picking a channel closes it and opens the channel.
  await p.locator('#channels button', { hasText: 'jogos' }).click();
  await expect.poll(inView).toBe(false);
  await expect(p.locator('#channel-title')).toHaveText('jogos');

  // Tapping outside and Escape close it too; a closed drawer is not focusable.
  await toggle.click(); await expect.poll(inView).toBe(true);
  await p.mouse.click(380, 400);
  await expect.poll(inView).toBe(false);
  await expect(sidebar).toHaveAttribute('inert', '');
  await toggle.click(); await expect.poll(inView).toBe(true);
  await p.keyboard.press('Escape');
  await expect.poll(inView).toBe(false);

  // Mic and deafen in the self panel keep the drawer open.
  await toggle.click(); await expect.poll(inView).toBe(true);
  await p.locator('#self-deafen').click();
  await expect.poll(inView).toBe(true);
  await p.locator('#self-deafen').click();

  // A voice room enters the call and closes the drawer.
  await p.locator('#voices button').first().click();
  await expect(p.locator('#call-controls')).toBeVisible();
  await expect.poll(inView).toBe(false);
  expect(await noOverflow()).toBe(true);

  // Back on a wide screen, the bar is a normal column again and the old collapse still works.
  await p.setViewportSize({ width: 1280, height: 800 });
  await expect(sidebar).toBeVisible(); expect((await sidebar.boundingBox()).x).toBe(0);
  await expect(sidebar).not.toHaveAttribute('inert', '');
  await expect(toggle).toHaveAttribute('aria-label', 'Esconder conversas');
  expect(errors).toEqual([]);
  console.log('PASS mobile drawer: closed at start, ☰ opens, channel/outside/Escape close, self tools keep it open, desktop column unchanged.');
} finally { await browser.close(); await server.close(); rmSync(dataDir, { recursive: true, force: true }); }
