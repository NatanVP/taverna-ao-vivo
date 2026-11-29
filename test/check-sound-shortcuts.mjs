// Part 5: the soundboard button turns into "Parar" for your own sound, shows who plays what,
// and each person records their own shortcuts (in focus here; global in the desktop app).
import { chromium, expect } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';

const wav = seconds => { const b = Buffer.alloc(44 + seconds * 96000); b.write('RIFF'); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(48000, 24); b.writeUInt32LE(96000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(b.length - 44, 40); return b; };
const dataDir = mkdtempSync(join(tmpdir(), 'roda-sound-keys-'));
const server = await createRoda({ dataDir, requireInvite: false }), origin = await server.listen(0);
const browser = await chromium.launch({ headless: true, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
try {
  const headers = { Origin: origin, 'X-Roda-Request': '1' };
  const pages = [], errors = [];
  for (const [username, name] of [['ana', 'Ana'], ['bia', 'Bia']]) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['microphone', 'camera'] });
    await ctx.request.post(origin + '/api/register', { headers, data: { username, name, password: 'senha-forte-123' } });
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message)); pages.push(p);
  }
  const [a, b] = pages;
  for (const [name, seconds] of [['Risada', 5], ['Plim', 1]]) await a.context().request.post(origin + '/api/sounds', { headers: { ...headers, 'Content-Type': 'audio/wav', 'X-Sound-Name': encodeURIComponent(name) }, data: wav(seconds) });
  for (const p of [a, b]) {
    await p.goto(origin); await expect(p.locator('#connection')).toHaveText('● Conectado');
    await p.evaluate(async () => { const { Call } = await import('/call.js'); const play = Call.prototype.playSharedSound; Call.prototype.playSharedSound = function (...args) { window.soundPlays = (window.soundPlays || 0) + 1; window.lastCall = this; return play.apply(this, args); }; });
    await p.locator('#voices button').first().click(); await expect(p.locator('#call-controls')).toBeVisible();
  }
  const row = (p, name) => p.locator('.sound-library-row', { hasText: name });
  const plays = p => p.evaluate(() => window.soundPlays || 0);

  // Tocar vira Parar só para quem tocou; o outro vê quem está tocando.
  for (const p of [a, b]) await p.locator('#call-soundboard').click();
  await row(a, 'Risada').getByRole('button', { name: 'Tocar' }).click();
  await expect(row(a, 'Risada').getByRole('button', { name: 'Parar' })).toBeVisible();
  await expect(row(b, 'Risada')).toContainText('Ana');
  await expect(row(b, 'Risada').getByRole('button', { name: 'Parar' })).toHaveCount(0);
  // No quadro de quem está tocando aparece qual som.
  for (const p of [a, b]) await expect(p.locator('.video-tile', { hasText: p === a ? 'Você' : 'Ana' }).locator('.tile-sound')).toContainText('Risada');
  await row(a, 'Risada').getByRole('button', { name: 'Parar' }).click();
  await expect(row(a, 'Risada').getByRole('button', { name: 'Tocar' })).toBeVisible();
  await expect(row(b, 'Risada')).not.toContainText('Ana');
  await expect(b.locator('.tile-sound')).toHaveCount(0);
  await row(a, 'Plim').getByRole('button', { name: 'Tocar' }).click();
  await expect(row(a, 'Plim').getByRole('button', { name: 'Parar' })).toBeVisible();
  await expect(row(a, 'Plim').getByRole('button', { name: 'Tocar' })).toBeVisible({ timeout: 5000 });

  // Atalho gravado pela própria pessoa, com aviso sobre o jogo; repetido é recusado.
  await expect(a.locator('#modal')).toContainText('o jogo deixa de receber');
  await row(a, 'Risada').getByRole('button', { name: 'Definir atalho' }).click();
  await a.keyboard.press('Control+Alt+Digit1');
  await expect(row(a, 'Risada').getByRole('button', { name: 'Ctrl + Alt + 1' })).toBeVisible();
  await row(a, 'Plim').getByRole('button', { name: 'Definir atalho' }).click();
  await a.keyboard.press('Control+Alt+Digit1');
  await expect(a.locator('#toast')).toContainText('já é o atalho de Risada');
  await a.locator('.soundboard-stop-shortcut').getByRole('button', { name: 'Definir atalho' }).click();
  await a.keyboard.press('Control+Alt+Digit0');
  await a.locator('#close-modal').click(); await b.locator('#close-modal').click();
  const before = await plays(b);
  await a.keyboard.press('Control+Alt+Digit1');
  await expect.poll(() => plays(b)).toBe(before + 1);
  await expect.poll(() => b.evaluate(() => window.lastCall.boardSounds.size)).toBe(1);
  await a.keyboard.press('Control+Alt+Digit0');
  await expect.poll(() => b.evaluate(() => window.lastCall.boardSounds.size)).toBe(0);

  // Digitando no chat o atalho não dispara.
  await a.locator('#chat-toggle').click(); await a.locator('#message-input').focus();
  await a.keyboard.press('Control+Alt+Digit1');
  await a.waitForTimeout(300); expect(await plays(b)).toBe(before + 1);

  // Configurações → Atalhos lista os sons e o atalho de parar.
  await a.locator('#settings-button').click();
  await a.locator('#modal .settings-nav').getByRole('button', { name: 'Atalhos', exact: true }).click();
  await expect(a.locator('#modal .shortcut-row', { hasText: 'Risada' })).toContainText('Ctrl + Alt + 1');
  await expect(a.locator('#modal .shortcut-row', { hasText: 'Parar meu som' })).toContainText('Ctrl + Alt + 0');
  expect(errors).toEqual([]);
  console.log('PASS: Tocar/Parar do próprio som, quem está tocando, atalhos gravados, repetido recusado, sem disparar digitando, lista nas configurações.');
} finally { await browser.close(); await server.close(); rmSync(dataDir, { recursive: true, force: true }); }
