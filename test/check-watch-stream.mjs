// Part 5 (N6): a screen share only reaches people who click "Assistir",
// and everyone can see who is watching.
import { chromium, expect } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';

const dataDir = mkdtempSync(join(tmpdir(), 'roda-watch-'));
const server = await createRoda({ dataDir, requireInvite: false }), origin = await server.listen(0);
const browser = await chromium.launch({ headless: true, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--auto-select-desktop-capture-source=Entire screen'] });
try {
  const headers = { Origin: origin, 'X-Roda-Request': '1' };
  const pages = [], errors = [];
  for (const [username, name] of [['ana', 'Ana'], ['bia', 'Bia'], ['caio', 'Caio']]) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['microphone', 'camera'] });
    await ctx.request.post(origin + '/api/register', { headers, data: { username, name, password: 'senha-forte-123' } });
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(`${name}: ${e.message}`)); pages.push(p);
    await p.goto(origin); await expect(p.locator('#connection')).toHaveText('● Conectado');
    await p.evaluate(async () => { const { Call } = await import('/call.js'); const render = Call.prototype.render; Call.prototype.render = function (...args) { window.lastCall = this; return render.apply(this, args); }; });
  }
  const [a, b, c] = pages;
  for (const p of [a, b]) { await p.locator('#voices button').first().click(); await expect(p.locator('#call-controls')).toBeVisible(); }
  // People A sends the screen to, and screen streams B receives.
  const sentScreens = () => a.evaluate(() => { const own = window.lastCall.screen?.getTracks() || []; return [...window.lastCall.peers.values()].filter(p => p.pc.getSenders().some(s => own.includes(s.track))).length; });
  const liveTile = p => p.locator('.video-tile.live-waiting');
  const screenVideo = p => p.locator('.video-tile[data-media="screen"]:not(.live-waiting) video');

  // Transmitir não manda nada até alguém clicar em Assistir.
  await a.locator('#screen-toggle').click();
  await expect(liveTile(b)).toContainText('Ana está transmitindo');
  await expect(liveTile(b).getByRole('button', { name: 'Assistir' })).toBeVisible();
  await expect(screenVideo(b)).toHaveCount(0);
  await b.waitForTimeout(1000); expect(await sentScreens()).toBe(0);

  // Assistir: a tela chega, e todos veem quem está assistindo.
  await liveTile(b).getByRole('button', { name: 'Assistir' }).click();
  await expect.poll(() => screenVideo(b).first().evaluate(v => v.videoWidth).catch(() => 0), { timeout: 15000 }).toBeGreaterThan(0);
  expect(await sentScreens()).toBeGreaterThan(0);
  const ownScreen = a.locator('.video-tile[data-key="local-screen"]');
  await expect(ownScreen.locator('.viewer-eye')).toHaveText(/1/);
  await expect(ownScreen.locator('.viewer-eye')).toHaveAttribute('title', /Bia/);
  await expect(b.locator('.video-tile[data-media="screen"] .viewer-eye')).toHaveText(/1/);
  await expect(c.locator('.voice-seat', { hasText: 'Ana' }).locator('.live-badge')).toContainText('1');

  // Quem transmite pode trocar o olhinho pelas fotos, com tamanho e transparência.
  await a.locator('#settings-button').click();
  await a.locator('#modal .settings-nav').getByRole('button', { name: 'Transmissão', exact: true }).click();
  await a.locator('#modal [name=viewerDisplay]').selectOption('faces');
  await a.locator('#close-modal').click();
  const face = ownScreen.locator('.viewer-faces .avatar');
  await expect(face).toHaveCount(1);
  expect(await face.evaluate(n => [Math.round(n.getBoundingClientRect().width), getComputedStyle(n.parentElement).opacity])).toEqual([28, '0.8']);

  // Trocar a fonte da tela mantém quem assiste.
  await a.evaluate(() => window.lastCall.changeScreen());
  await expect.poll(() => screenVideo(b).first().evaluate(v => v.videoWidth).catch(() => 0), { timeout: 15000 }).toBeGreaterThan(0);
  await expect(face).toHaveCount(1);

  // Clicar no AO VIVO da barra lateral entra na sala e já assiste.
  await c.locator('.voice-seat', { hasText: 'Ana' }).locator('.live-badge').click();
  await expect.poll(() => screenVideo(c).first().evaluate(v => v.videoWidth).catch(() => 0), { timeout: 20000 }).toBeGreaterThan(0);
  await expect(face).toHaveCount(2);

  // Parar de assistir: a tela deixa de chegar a essa pessoa.
  await b.locator('.video-tile[data-media="screen"]').getByRole('button', { name: 'Parar de assistir' }).click();
  await expect(liveTile(b).getByRole('button', { name: 'Assistir' })).toBeVisible();
  await expect(face).toHaveCount(1);
  await expect.poll(sentScreens).toBe(1);

  // Parar e voltar a transmitir: ninguém recebe até clicar de novo.
  await a.locator('#screen-toggle').click(); await expect(liveTile(c)).toHaveCount(0);
  await a.locator('#screen-toggle').click();
  await expect(liveTile(c).getByRole('button', { name: 'Assistir' })).toBeVisible();
  await c.waitForTimeout(1000); expect(await sentScreens()).toBe(0);
  expect(errors).toEqual([]);
  console.log('PASS: tela só para quem assiste, olhinho e fotos, troca de fonte, AO VIVO da barra lateral, parar de assistir, reinício.');
} finally { await browser.close(); await server.close(); rmSync(dataDir, { recursive: true, force: true }); }
