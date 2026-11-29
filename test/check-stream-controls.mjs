// Ao assistir uma transmissão (normal e em tela cheia) a barra de controles e os botões do
// canto superior direito precisam estar visíveis, na frente e com efeito ao clicar.
import { chromium, expect } from '@playwright/test';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';

const shots = process.env.SHOTS_DIR || 'artifacts/stream-controls'; mkdirSync(shots, { recursive: true });
const dataDir = mkdtempSync(join(tmpdir(), 'roda-stream-controls-'));
const server = await createRoda({ dataDir, requireInvite: false }), origin = await server.listen(0);
const browser = await chromium.launch({ headless: true, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--auto-select-desktop-capture-source=Entire screen'] });
const MIN_TARGET = 32;
// Every enabled button of `root` must be on top at its centre and big enough to touch.
const reachable = (page, selector) => page.evaluate(([sel, min]) => [...document.querySelectorAll(sel)].filter(b => !b.hidden && getComputedStyle(b).display !== 'none').map(b => {
  const r = b.getBoundingClientRect(), top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return { id: b.id || b.title || b.className, ok: r.width >= 1 && (top === b || b.contains(top)), small: r.width < min || r.height < min, inView: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth };
}), [selector, MIN_TARGET]);
const expectReachable = async (page, selector, label, { size = true } = {}) => {
  const list = await reachable(page, selector);
  expect(list.length, `${label}: sem botões`).toBeGreaterThan(0);
  for (const b of list) { expect(b.ok, `${label}: ${b.id} coberto`).toBe(true); expect(b.inView, `${label}: ${b.id} fora da tela`).toBe(true); if (size) expect(b.small, `${label}: ${b.id} pequeno`).toBe(false); }
};
try {
  const headers = { Origin: origin, 'X-Roda-Request': '1' }, pages = [], errors = [];
  for (const [username, name] of [['ana', 'Ana'], ['bia', 'Bia']]) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, permissions: ['microphone', 'camera'] });
    await ctx.request.post(origin + '/api/register', { headers, data: { username, name, password: 'senha-forte-123' } });
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(`${name}: ${e.message}`)); pages.push(p);
    await p.goto(origin); await expect(p.locator('#connection')).toHaveText('● Conectado');
  }
  const [a, b] = pages;
  for (const p of pages) { await p.locator('#voices button').first().click(); await expect(p.locator('#call-controls')).toBeVisible(); }
  await a.locator('#screen-toggle').click();
  await b.locator('.video-tile.live-waiting').getByRole('button', { name: 'Assistir' }).click();
  const screen = p => p.locator('.video-tile[data-media="screen"]:not(.live-waiting)');
  await expect.poll(() => screen(b).locator('video').first().evaluate(v => v.videoWidth).catch(() => 0), { timeout: 15000 }).toBeGreaterThan(0);

  for (const [who, p] of [['assistindo', b], ['própria transmissão', a]]) {
    if (!await p.locator('#videos.has-focus').count()) await screen(p).first().locator('.tile-tools button[title="Destacar vídeo"]').click({ force: true });
    await expect(p.locator('#videos.has-focus')).toHaveCount(1);
    await expectReachable(p, '#call-controls .call-control', `barra (${who})`);
    await p.screenshot({ path: `${shots}/${who.replace(/\W/g, '-')}.png` });
  }

  // Tela cheia vendo a transmissão (quem assiste).
  await screen(b).first().hover();
  await screen(b).first().locator('.tile-tools button[title="Tela cheia"]').click();
  await expect.poll(() => b.evaluate(() => !!document.fullscreenElement)).toBe(true);
  await b.screenshot({ path: `${shots}/tela-cheia.png` });
  await b.mouse.move(600, 400); await b.mouse.move(640, 420);
  await expectReachable(b, '#call-controls .call-control', 'barra (tela cheia)');
  await expect(b.locator('#call-controls')).toBeVisible();
  const tools = '.videos .video-tile.focused .tile-tools button';
  await b.mouse.move(640, 400); // fora do canto: os botões não podem sumir nem depender de hover no próprio botão
  await expect(b.locator('.video-tile.focused .tile-tools')).toHaveCSS('opacity', '1');
  await expectReachable(b, tools, 'canto superior direito');
  // O clique tem efeito: o microfone da barra alterna; o botão do canto fecha a tela cheia.
  const mic = b.locator('#mic-toggle'), before = await mic.getAttribute('aria-label');
  await mic.click(); await expect.poll(() => mic.getAttribute('aria-label')).not.toBe(before);
  await b.screenshot({ path: `${shots}/tela-cheia-barra.png` });
  await b.mouse.move(700, 300);
  await b.locator('.video-tile.focused .tile-tools button[title="Sair da tela cheia"]').click();
  await expect.poll(() => b.evaluate(() => !!document.fullscreenElement)).toBe(false);
  await expectReachable(b, '#call-controls .call-control', 'barra (depois de sair da tela cheia)');
  expect(errors).toEqual([]);
  console.log('check-stream-controls: ok');
} finally { await browser.close(); await server.close?.(); rmSync(dataDir, { recursive: true, force: true }); }
