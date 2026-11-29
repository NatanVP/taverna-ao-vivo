// Socket drop in a call: the client rejoins the same room by itself, mic mute kept, no duplicate peers/tiles.
import { chromium, expect } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';

const dataDir = mkdtempSync(join(tmpdir(), 'roda-rejoin-'));
const server = await createRoda({ dataDir, requireInvite: false }), origin = await server.listen(0);
const browser = await chromium.launch({ headless: true, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
try {
  const headers = { Origin: origin, 'X-Roda-Request': '1' };
  const pages = [], errors = [];
  for (const [username, name] of [['ana', 'Ana'], ['bia', 'Bia']]) {
    const ctx = await browser.newContext({ permissions: ['microphone'] });
    await ctx.request.post(origin + '/api/register', { headers, data: { username, name, password: 'senha-forte-123' } });
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(`${name}: ${e.message}`)); pages.push(p);
    await p.addInitScript(() => { const W = window.WebSocket; window.sockets = []; window.WebSocket = class extends W { constructor(...a) { super(...a); window.sockets.push(this); } }; window.gumCalls = 0; const gum = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = async c => { if (c?.audio) { window.gumCalls++; await new Promise(r => setTimeout(r, window.gumDelay || 0)); } return gum(c); }; });
    await p.goto(origin); await expect(p.locator('#connection')).toHaveText('● Conectado');
    await p.evaluate(async () => { const { Call } = await import('/call.js'); const render = Call.prototype.render; Call.prototype.render = function (...args) { window.lastCall = this; return render.apply(this, args); }; });
  }
  const [a, b] = pages;
  for (const p of [a, b]) { await p.locator('#voices button').first().click(); await expect(p.locator('#call-controls')).toBeVisible(); }
  const audioIn = p => p.evaluate(async () => { let n = 0; for (const peer of window.lastCall.peers.values()) for (const r of (await peer.pc.getStats()).values()) if (r.type === 'inbound-rtp' && r.kind === 'audio') n += r.bytesReceived; return n; });
  const peers = p => p.evaluate(() => window.lastCall.peers.size);
  await expect.poll(() => audioIn(a), { timeout: 20000 }).toBeGreaterThan(0);

  await a.locator('#mic-toggle').click();
  expect(await a.evaluate(() => window.lastCall.mic.getAudioTracks()[0].enabled)).toBe(false);

  // Drop Ana's socket (no logout, no hang-up).
  const micTrack = () => a.evaluate(() => window.lastCall.mic?.getAudioTracks()[0]?.id);
  const trackId = await micTrack(), gumBefore = await a.evaluate(() => window.gumCalls);
  expect(gumBefore).toBeGreaterThan(0);
  const oldPc = await a.evaluate(() => { window.oldPeers = [...window.lastCall.peers.values()].map(p => p.pc); return window.oldPeers.length; });
  expect(oldPc).toBe(1);
  await a.evaluate(() => window.sockets.at(-1).close());
  await expect(a.locator('#connection')).toHaveText('Reconectando…');
  await expect(a.locator('#connection')).toHaveText('● Conectado', { timeout: 20000 });
  await expect.poll(() => a.evaluate(() => !!window.lastCall.room && !window.lastCall.joining), { timeout: 20000 }).toBe(true);
  await expect(a.locator('#call-controls')).toBeVisible();
  // Old connections were closed, the new one carries audio.
  expect(await a.evaluate(() => window.oldPeers.every(pc => pc.connectionState === 'closed'))).toBe(true);
  await expect.poll(() => peers(a), { timeout: 20000 }).toBe(1);
  await expect.poll(() => peers(b), { timeout: 20000 }).toBe(1);
  await expect.poll(() => a.evaluate(() => window.lastCall.mic.getAudioTracks()[0].enabled), { timeout: 10000 }).toBe(false);
  // The mic capture survived the drop: no new getUserMedia, same track, still live.
  expect(await a.evaluate(() => window.gumCalls)).toBe(gumBefore);
  expect(await micTrack()).toBe(trackId);
  expect(await a.evaluate(() => window.lastCall.mic.getAudioTracks()[0].readyState)).toBe('live');
  const before = await audioIn(a);
  await expect.poll(() => audioIn(a), { timeout: 20000 }).toBeGreaterThan(before);
  await expect(a.locator('.video-tile')).toHaveCount(await b.locator('.video-tile').count());

  // Socket drop while the join is still in flight (no room yet): rejoins the pending room, no duplicate join.
  await a.locator('#leave-call').click();
  await expect.poll(() => a.evaluate(() => !window.lastCall.room && !window.lastCall.joining)).toBe(true);
  await a.evaluate(() => { const c = window.lastCall; window.joinMsgs = 0; const send = c.send; c.send = function (m) { if (m.type === 'join') window.joinMsgs++; return send.call(this, m); }; });
  await a.evaluate(() => { window.gumDelay = 1500; });
  await a.locator('#voices button').first().click();
  await expect.poll(() => a.evaluate(() => window.lastCall.joining && !window.lastCall.room), { timeout: 3000 }).toBe(true);
  await a.evaluate(() => { window.gumDelay = 0; window.sockets.at(-1).close(); });
  await expect(a.locator('#connection')).toHaveText('Reconectando…');
  await expect(a.locator('#connection')).toHaveText('● Conectado', { timeout: 20000 });
  await expect.poll(() => a.evaluate(() => !!window.lastCall.room && !window.lastCall.joining), { timeout: 20000 }).toBe(true);
  await expect.poll(() => peers(a), { timeout: 20000 }).toBe(1);
  expect(await a.evaluate(() => window.joinMsgs)).toBeLessThanOrEqual(2);

  // A second drop while the rejoin is still waiting for the mic must not lose the intent.
  await a.locator('#leave-call').click();
  await expect.poll(() => a.evaluate(() => !window.lastCall.room && !window.lastCall.joining)).toBe(true);
  await a.evaluate(() => { window.gumDelay = 1500; });
  await a.locator('#voices button').first().click();
  await expect.poll(() => a.evaluate(() => window.lastCall.joining && !window.lastCall.room), { timeout: 3000 }).toBe(true);
  await a.evaluate(() => window.sockets.at(-1).close());
  await expect(a.locator('#connection')).toHaveText('● Conectado', { timeout: 20000 });
  await expect.poll(() => a.evaluate(() => window.lastCall.joining && !window.lastCall.room), { timeout: 3000 }).toBe(true);
  await a.evaluate(() => { window.gumDelay = 0; window.sockets.at(-1).close(); });
  await expect(a.locator('#connection')).toHaveText('Reconectando…');
  await expect.poll(() => a.evaluate(() => !!window.lastCall.room && !window.lastCall.joining), { timeout: 20000 }).toBe(true);
  await expect.poll(() => peers(a), { timeout: 20000 }).toBe(1);

  // Hanging up must not rejoin.
  await a.locator('#leave-call').click();
  await a.evaluate(() => window.sockets.at(-1).close());
  await expect(a.locator('#connection')).toHaveText('Reconectando…');
  await expect(a.locator('#connection')).toHaveText('● Conectado', { timeout: 20000 });
  await a.waitForTimeout(1500);
  expect(await a.evaluate(() => window.lastCall.room)).toBeNull();
  expect(errors).toEqual([]);
  console.log('ok');
} finally { await browser.close(); await server.close?.(); rmSync(dataDir, { recursive: true, force: true }); }
