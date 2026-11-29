// Real 2-client call: Bia talks quietly (−40 dBFS bursts); on Ana's side the leveler must make it clearly louder than without it.
import { chromium, expect } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';

const dataDir = mkdtempSync(join(tmpdir(), 'roda-leveler-call-'));
const server = await createRoda({ dataDir, requireInvite: false }), origin = await server.listen(0);
const browser = await chromium.launch({ headless: true, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
try {
  const headers = { Origin: origin, 'X-Roda-Request': '1' }, pages = [], errors = [];
  for (const [username, name] of [['ana', 'Ana'], ['bia', 'Bia']]) {
    const ctx = await browser.newContext({ permissions: ['microphone'] });
    await ctx.request.post(origin + '/api/register', { headers, data: { username, name, password: 'senha-de-teste-123' } });
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(`${name}: ${e.message}`)); pages.push(p);
    if (username === 'bia') await p.addInitScript(() => {
      // Quiet voice: 300 Hz sine at −40 dBFS RMS, 0.4 s on / 0.2 s off.
      navigator.mediaDevices.getUserMedia = async () => {
        const c = new AudioContext({ sampleRate: 48000 }), o = c.createOscillator(), g = c.createGain(), d = c.createMediaStreamDestination();
        o.frequency.value = 300; o.connect(g).connect(d); o.start(); await c.resume();
        const amp = Math.SQRT2 * 10 ** (-40 / 20);
        for (let t = 0; t < 600; t += 0.6) { g.gain.setValueAtTime(amp, c.currentTime + t); g.gain.setValueAtTime(0, c.currentTime + t + 0.4); }
        return d.stream;
      };
    });
    await p.goto(origin); await expect(p.locator('#connection')).toHaveText('● Conectado');
    await p.evaluate(async () => { const { Call } = await import('/call.js'); const render = Call.prototype.render; Call.prototype.render = function (...a) { window.lastCall = this; return render.apply(this, a); }; });
  }
  const [a, b] = pages;
  for (const p of [a, b]) { await p.locator('#voices button').first().click(); await expect(p.locator('#call-controls')).toBeVisible(); }
  await expect.poll(() => a.evaluate(() => window.lastCall?.playback?.nodes?.size || 0), { timeout: 20000 }).toBeGreaterThan(0);
  expect(await a.evaluate(() => [...window.lastCall.playback.nodes.values()].every(n => !!n.leveler))).toBe(true);
  // Loudest-third RMS of Ana's mixed output over 4 s (speech blocks only).
  const level = () => a.evaluate(async () => {
    const pb = window.lastCall.playback, an = pb.context.createAnalyser(); an.fftSize = 2048; pb.master.connect(an);
    const buf = new Float32Array(an.fftSize), values = [];
    for (let i = 0; i < 80; i++) { await new Promise(r => setTimeout(r, 50)); an.getFloatTimeDomainData(buf); values.push(Math.sqrt(buf.reduce((s, v) => s + v * v, 0) / buf.length)); }
    an.disconnect(); values.sort((x, y) => y - x); const top = values.slice(0, Math.ceil(values.length / 3));
    return 20 * Math.log10(top.reduce((s, v) => s + v, 0) / top.length || 1e-9);
  });
  const setLeveler = on => a.evaluate(on => { window.lastCall.settings.voiceLeveler = on; window.lastCall.render(); }, on);
  await setLeveler(false); await a.waitForTimeout(500); const off = await level();
  await setLeveler(true); await a.waitForTimeout(2500); const on = await level();
  const result = { offDb: +off.toFixed(1), onDb: +on.toFixed(1), gainDb: +(on - off).toFixed(1), errors };
  console.log(JSON.stringify(result, null, 2));
  expect(errors).toEqual([]);
  expect(on - off).toBeGreaterThan(12);
  expect(on).toBeLessThan(-3);
} finally { await browser.close(); await server.close(); rmSync(dataDir, { recursive: true, force: true }); }
