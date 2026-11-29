// Part 5: in the desktop app the page hands its shortcuts to the system (rodaShortcuts bridge).
// Electron itself is covered by test/desktop-shortcuts.test.js; here the bridge is simulated.
import { chromium, expect } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';

const wav = seconds => { const b = Buffer.alloc(44 + seconds * 96000); b.write('RIFF'); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(48000, 24); b.writeUInt32LE(96000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(b.length - 44, 40); return b; };
const dataDir = mkdtempSync(join(tmpdir(), 'roda-global-keys-'));
const server = await createRoda({ dataDir, requireInvite: false }), origin = await server.listen(0);
const browser = await chromium.launch({ headless: true, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
try {
  const headers = { Origin: origin, 'X-Roda-Request': '1' };
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['microphone', 'camera'] });
  await ctx.request.post(origin + '/api/register', { headers, data: { username: 'ana', name: 'Ana', password: 'senha-forte-123' } });
  const sound = await (await ctx.request.post(origin + '/api/sounds', { headers: { ...headers, 'Content-Type': 'audio/wav', 'X-Sound-Name': 'Risada' }, data: wav(5) })).json();
  await ctx.addInitScript(id => {
    localStorage.setItem('roda-sound-shortcuts', JSON.stringify({ [id]: 'Control+Alt+1', stop: 'Control+Alt+9' }));
    window.setCalls = [];
    // The system refuses Control+Alt+9, as KDE may do.
    window.rodaShortcuts = { set: async list => { window.setCalls.push(list); return { failed: list.filter(x => x.accelerator === 'Control+Alt+9').map(x => x.id) }; }, onTrigger: fn => { window.fire = fn; } };
  }, sound.id);
  const p = await ctx.newPage(), errors = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(origin); await expect(p.locator('#connection')).toHaveText('● Conectado');
  await p.evaluate(async () => { const { Call } = await import('/call.js'); const play = Call.prototype.playSharedSound; Call.prototype.playSharedSound = function (...args) { window.plays = (window.plays || 0) + 1; window.lastCall = this; return play.apply(this, args); }; });

  // Sem chamada as teclas ficam livres; entrar entrega os atalhos ao sistema.
  await expect.poll(() => p.evaluate(() => window.setCalls.at(-1))).toEqual([]);
  await p.locator('#voices button').first().click(); await expect(p.locator('#call-controls')).toBeVisible();
  // O recusado gera aviso e continua valendo em foco.
  await expect.poll(() => p.evaluate(() => window.setCalls.at(-1))).toEqual([{ id: sound.id, accelerator: 'Control+Alt+1' }, { id: 'stop', accelerator: 'Control+Alt+9' }]);
  await expect(p.locator('#toast')).toContainText('O sistema não liberou o atalho Ctrl + Alt + 9');

  // Disparo global toca o som; o atalho registrado no sistema não dispara de novo pela página.
  await p.evaluate(id => window.fire(id), sound.id);
  await expect.poll(() => p.evaluate(() => window.plays || 0)).toBe(1);
  await p.keyboard.press('Control+Alt+Digit1');
  await p.waitForTimeout(300); expect(await p.evaluate(() => window.plays)).toBe(1);
  await p.keyboard.press('Control+Alt+Digit9');
  await expect.poll(() => p.evaluate(() => window.lastCall.boardSounds.size)).toBe(0);

  // Trocar um atalho refaz o registro no sistema.
  const calls = await p.evaluate(() => window.setCalls.length);
  await p.locator('#call-soundboard').click();
  await p.locator('.sound-library-row', { hasText: 'Risada' }).getByRole('button', { name: 'Ctrl + Alt + 1' }).click();
  await p.keyboard.press('Shift+F9');
  await expect.poll(() => p.evaluate(() => window.setCalls.at(-1))).toContainEqual({ id: sound.id, accelerator: 'Shift+F9' });
  expect(await p.evaluate(() => window.setCalls.length)).toBeGreaterThan(calls);
  await p.locator('#modal').evaluate(d => d.close());
  await p.locator('#leave-call').click();
  await expect.poll(() => p.evaluate(() => window.setCalls.at(-1))).toEqual([]);
  expect(errors).toEqual([]);
  console.log('PASS: atalhos entregues ao sistema, aviso do recusado (vale em foco), disparo global e novo registro ao trocar.');
} finally { await browser.close(); await server.close(); rmSync(dataDir, { recursive: true, force: true }); }
