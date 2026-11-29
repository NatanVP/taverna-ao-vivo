// Unread counters + message notifications, in local mode (server without /api/unread) and server mode.
import { chromium, expect } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';

const browser = await chromium.launch({ headless: true });
const password = 'senha-longa-teste';
const fakes = () => {
  window.__notes = []; window.__tlim = 0;
  window.Notification = class { static permission = 'granted'; static requestPermission = async () => 'granted'; constructor(title, o = {}) { this.title = title; this.body = o.body; window.__notes.push({ title, body: o.body, tag: o.tag }); } close() {} };
  window.AudioContext = class { constructor() { this.currentTime = 0; this.state = 'running'; this.destination = {}; } resume() { return Promise.resolve(); }
    createGain() { return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
    createOscillator() { window.__tlim++; return { frequency: { setValueAtTime() {}, value: 0 }, connect() {}, start() {}, stop() {} }; } };
};
// Pretend the tab is in the background or in front.
const show = (page, on) => page.evaluate(on => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => on ? 'visible' : 'hidden' });
  document.hasFocus = () => on; document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event(on ? 'focus' : 'blur'));
}, on);

async function scenario(mode) {
  const dataDir = mkdtempSync(join(tmpdir(), 'roda-unread-'));
  const server = await createRoda({ dataDir, requireInvite: false }), origin = await server.listen(0);
  const headers = { Origin: origin, 'X-Roda-Request': '1' };
  try {
    const ana = await browser.newContext({ viewport: { width: 1280, height: 700 } }), bia = await browser.newContext();
    for (const [c, n] of [[ana, 'ana'], [bia, 'bia']]) expect((await c.request.post(origin + '/api/register', { headers, data: { username: n, name: n === 'ana' ? 'Ana' : 'Bia', password } })).status()).toBe(201);
    if (mode === 'server' && (await ana.request.get(origin + '/api/unread', { headers })).status() === 404) return console.log('unread: modo servidor PULADO (servidor sem /api/unread)');
    const post = async (content, channel) => (await (await bia.request.post(`${origin}/api/channels/${channel}/messages`, { headers, data: { content } })).json());
    const channels = await (await ana.request.get(origin + '/api/channels', { headers })).json();
    const G = channels.find(c => c.kind === 'text').id;
    const S = (await (await ana.request.post(origin + '/api/channels', { headers, data: { name: 'segundo', kind: 'text' } })).json()).id;
    await ana.addInitScript(fakes);
    if (mode === 'local') await ana.route('**/api/unread', r => r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"nao"}' }));
    if (mode === 'local') await ana.route('**/api/channels/*/read', r => r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"nao"}' }));
    const open = async () => { const p = await ana.newPage(); await p.goto(origin); await expect(p.locator('#connection')).toHaveText('● Conectado'); return p; };
    const page = await open(), errors = []; page.on('pageerror', e => errors.push(e.message));
    const badge = (p, name) => p.locator('#channels button', { hasText: name }).locator('.unread-count');
    const notes = p => p.evaluate(() => window.__notes), tlim = p => p.evaluate(() => window.__tlim);
    await page.locator('#channels button', { hasText: 'segundo' }).click(); await show(page, true);

    // Another channel: number, title, one notification and one "tlim".
    const first = await post('oi Ana', G);
    await expect(badge(page, 'geral')).toHaveText('1'); await expect(page).toHaveTitle('(1) TAV');
    expect(await notes(page)).toEqual([{ title: 'Bia em #geral', body: 'oi Ana', tag: 'tav-' + G }]);
    expect(await tlim(page)).toBe(1);
    // Edit and reaction resend the same message: no new count, no new notification.
    expect((await bia.request.patch(`${origin}/api/messages/${first.id}`, { headers, data: { content: 'oi Ana!' } })).ok()).toBe(true);
    expect((await bia.request.post(`${origin}/api/messages/${first.id}/reactions`, { headers, data: { emoji: '👍' } })).ok()).toBe(true);
    await page.waitForTimeout(500);
    await expect(badge(page, 'geral')).toHaveText('1'); expect((await notes(page)).length).toBe(1); expect(await tlim(page)).toBe(1);
    // Opening the channel clears it; reloading keeps it clear.
    await page.locator('#channels button', { hasText: 'geral' }).click();
    await expect(badge(page, 'geral')).toHaveCount(0); await expect(page).toHaveTitle('TAV');
    await page.reload(); await expect(page.locator('#connection')).toHaveText('● Conectado'); await expect(badge(page, 'geral')).toHaveCount(0);

    // Watching the channel: nothing counts, nothing notifies.
    await show(page, true); await post('estou vendo', G);
    await expect(page.locator('.message-text', { hasText: 'estou vendo' })).toHaveCount(1); await page.waitForTimeout(400);
    await expect(badge(page, 'geral')).toHaveCount(0); expect((await notes(page)).length).toBe(0);
    // Hidden page: counts and notifies, no "tlim"; coming back marks it read.
    await show(page, false); await post('escondido', G);
    await expect(badge(page, 'geral')).toHaveText('1'); expect((await notes(page)).length).toBe(1); expect(await tlim(page)).toBe(0);
    await show(page, true); await expect(badge(page, 'geral')).toHaveCount(0); await expect(page).toHaveTitle('TAV');
    // Counted while the tab was closed.
    await page.close(); await post('com a aba fechada', S);
    const again = await open(); await expect(badge(again, 'segundo')).toHaveText('1'); await expect(again).toHaveTitle('(1) TAV');
    await again.locator('#channels button', { hasText: 'segundo' }).click(); await expect(badge(again, 'segundo')).toHaveCount(0);

    // Two tabs of the same person: reading in one clears the other, without a POST loop.
    if (mode === 'server') {
      const other = await open(); await other.locator('#channels button', { hasText: 'segundo' }).click(); await show(other, true);
      let reads = 0; again.on('request', r => { if (r.method() === 'POST' && r.url().includes('/read')) reads++; }); other.on('request', r => { if (r.method() === 'POST' && r.url().includes('/read')) reads++; });
      await again.locator('#channels button', { hasText: 'geral' }).click(); await show(again, false); await again.waitForTimeout(500); reads = 0; await post('para as duas', G);
      await expect(badge(other, 'geral')).toHaveText('1'); await expect(badge(again, 'geral')).toHaveText('1');
      await show(again, true); await expect(badge(again, 'geral')).toHaveCount(0); await expect(badge(other, 'geral')).toHaveCount(0);
      await other.waitForTimeout(800); expect(reads).toBe(1);
      await other.close();
    }

    if (mode === 'local') {
      // Older server: after a reload, removing the last reaction of an already counted message does not count it again.
      const V = (await (await ana.request.post(origin + '/api/channels', { headers, data: { name: 'reagir', kind: 'text' } })).json()).id;
      const m = await post('para reagir', V); await expect(badge(again, 'reagir')).toHaveText('1');
      await again.reload(); await expect(again.locator('#connection')).toHaveText('● Conectado'); await expect(badge(again, 'reagir')).toHaveText('1');
      for (let i = 0; i < 2; i++) expect((await bia.request.post(`${origin}/api/messages/${m.id}/reactions`, { headers, data: { emoji: '👍' } })).ok()).toBe(true);
      await again.waitForTimeout(500); await expect(badge(again, 'reagir')).toHaveText('1');
    }
    if (mode === 'server') {
      // Timestamps are in ms (beyond 32 bits); a reaction added and removed again is not a new message; an old `read` keeps newer ones.
      await show(again, true);
      const m = await post('para reagir', S);
      await expect(badge(again, 'segundo')).toHaveText('1');
      await again.reload(); await expect(again.locator('#connection')).toHaveText('● Conectado'); await show(again, true);
      await expect(badge(again, 'segundo')).toHaveText('1');
      for (let i = 0; i < 2; i++) expect((await bia.request.post(`${origin}/api/messages/${m.id}/reactions`, { headers, data: { emoji: '👍' } })).ok()).toBe(true);
      await again.waitForTimeout(500);
      await expect(badge(again, 'segundo')).toHaveText('1'); expect((await notes(again)).length).toBe(0);
      const m2 = await post('segunda', S);
      await expect(badge(again, 'segundo')).toHaveText('2');
      expect((await ana.request.post(`${origin}/api/channels/${S}/read`, { headers, data: { until: m.created } })).ok()).toBe(true);
      await expect(badge(again, 'segundo')).toHaveText('1'); await again.waitForTimeout(500); await expect(badge(again, 'segundo')).toHaveText('1');
      expect((await ana.request.post(`${origin}/api/channels/${S}/read`, { headers, data: { until: m2.created } })).ok()).toBe(true);
      await expect(badge(again, 'segundo')).toHaveCount(0);
    }
    // Opening a channel from a notification before the app finished loading wins over the initial channel.
    {
      const late = await ana.newPage(); await late.route('**/api/users', async r => { await new Promise(x => setTimeout(x, 800)); await r.continue(); });
      await late.goto(origin, { waitUntil: 'domcontentloaded' });
      await late.evaluate(id => window.dispatchEvent(new CustomEvent('roda-native-open-channel', { detail: id })), S);
      await expect(late.locator('#channel-title')).toHaveText('segundo', { timeout: 10000 }); await late.close();
    }

    // Messages that land after the snapshot was taken but before it reaches the page count once each.
    {
      // A channel no open tab is looking at (in local mode the tabs share localStorage).
      const T = (await (await ana.request.post(origin + '/api/channels', { headers, data: { name: 'terceiro', kind: 'text' } })).json()).id;
      let release; const held = new Promise(r => { release = r; setTimeout(r, 6000); });
      const slow = await ana.newPage();
      await slow.route(mode === 'server' ? '**/api/unread' : '**/api/channels/*/messages?q=', async r => { const response = await r.fetch(); await held; await r.fulfill({ response }); });
      await slow.goto(origin); await expect(slow.locator('#connection')).toHaveText('● Conectado');
      await post('durante 1', T); await post('durante 2', T); await slow.waitForTimeout(300); release();
      await expect(badge(slow, 'terceiro')).toHaveText('2'); await slow.waitForTimeout(500); await expect(badge(slow, 'terceiro')).toHaveText('2');
      await slow.close();
      // Every snapshot request sees one more message right after it was taken: each one counts, whatever the retries.
      if (mode === 'server') {
        const U = (await (await ana.request.post(origin + '/api/channels', { headers, data: { name: 'quarto', kind: 'text' } })).json()).id;
        const busy = await ana.newPage(); let fetched = 0; await busy.goto(origin); await expect(busy.locator('#connection')).toHaveText('● Conectado');
        await busy.route('**/api/unread', async r => { const response = await r.fetch(); fetched++; await post('no meio ' + fetched, U); await busy.waitForTimeout(300); await r.fulfill({ response }); });
        await busy.reload(); await expect(busy.locator('#connection')).toHaveText('● Conectado');
        await expect.poll(() => fetched, { timeout: 10000 }).toBeGreaterThan(0); await busy.waitForTimeout(1500);
        await expect(badge(busy, 'quarto')).toHaveText(String(fetched)); await busy.close();
      }
    }

    // Notifications off: still counts, never notifies.
    await again.evaluate(() => localStorage.setItem('tav-notify', JSON.stringify({ messages: false, sound: true })));
    await again.reload(); await expect(again.locator('#connection')).toHaveText('● Conectado');
    await again.locator('#channels button', { hasText: 'segundo' }).click(); await post('sem aviso', G);
    await expect(badge(again, 'geral')).toHaveText('1'); expect((await notes(again)).length).toBe(0);
    await again.evaluate(() => localStorage.setItem('tav-notify', JSON.stringify({ messages: true, sound: false })));
    await again.reload(); await expect(again.locator('#connection')).toHaveText('● Conectado');
    await again.locator('#channels button', { hasText: 'segundo' }).click(); await show(again, true); await post('sem som', G);
    await expect.poll(() => notes(again).then(n => n.length)).toBe(1); expect(await tlim(again)).toBe(0);
    await again.evaluate(() => localStorage.removeItem('tav-notify'));

    // Hostile and huge content: plain text, clipped (title ≤ 80, body ≤ 160).
    await again.reload(); await expect(again.locator('#connection')).toHaveText('● Conectado');
    await again.locator('#channels button', { hasText: 'segundo' }).click();
    await post('<img src=x onerror=alert(1)>' + 'x'.repeat(5000), G);
    await expect.poll(() => notes(again).then(n => n.length)).toBe(1);
    const [n] = await notes(again); expect(n.body.length).toBeLessThanOrEqual(160); expect(n.body.startsWith('<img src=x')).toBe(true);
    const long = await again.evaluate(async () => { const { createNotifier } = await import('/notify.js'); createNotifier({ openChannel() {} }).notify({ channelId: 'c', title: 'T'.repeat(500), body: 'b'.repeat(500) }); return window.__notes.at(-1); });
    expect(long.title.length).toBeLessThanOrEqual(80); expect(long.body.length).toBeLessThanOrEqual(160);
    await expect(again.locator('#messages img')).toHaveCount(0);
    expect(errors).toEqual([]);
    console.log(`unread: modo ${mode} ok`);
  } finally { await server.close?.(); rmSync(dataDir, { recursive: true, force: true }); }
}
try { await scenario('local'); await scenario('server'); } finally { await browser.close(); }
