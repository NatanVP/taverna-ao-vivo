// Diagnóstico da chamada: o JavaScript parado de verdade (pelo depurador) vira um buraco, áudio mudo e
// saída suspensa aparecem no resumo e o botão manda o arquivo pela conversa atual, sem nomes nem mensagens.
// O headless não esconde a página, então a visibilidade e os eventos freeze/resume são simulados.
import { chromium, expect } from '@playwright/test';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';

const shots = 'artifacts/diagnostico-chamada'; mkdirSync(shots, { recursive: true });
const dataDir = mkdtempSync(join(tmpdir(), 'tav-diagnostico-'));
const server = await createRoda({ dataDir, requireInvite: false }), origin = await server.listen(0);
const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const headers = { Origin: origin, 'X-Roda-Request': '1' }, password = ['senha', 'somente', 'de', 'teste'].join('-'), errors = [], logs = [];
const wait = ms => new Promise(r => setTimeout(r, ms));
const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('tav-diag-current') || 'null'));
try {
  const people = [];
  for (const [username, name] of [['zuleica', 'Zuleica Remetente'], ['natanael', 'Natanael Receptor']]) {
    const context = await browser.newContext({ permissions: ['microphone'], viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    await context.request.post(origin + '/api/register', { headers, data: { username, name, password } });
    const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message)); page.on('console', m => logs.push(m.text()));
    await page.goto(origin); await expect(page.locator('#connection')).toHaveText('● Conectado');
    await page.evaluate(async () => { const { Call } = await import('/call.js'), render = Call.prototype.render; Call.prototype.render = function (...args) { window.lastCall = this; return render.apply(this, args); }; });
    people.push({ context, page });
  }
  const [{ page, context }, friend] = people;
  const users = await (await context.request.get(origin + '/api/users')).json();
  await context.request.post(origin + '/api/channels/geral/messages', { headers, data: { content: 'segredo-ultrassecreto' } });

  // Before any call there is nothing to send.
  await page.locator('#settings-button').click();
  await expect(page.locator('#call-diagnostics')).toContainText('Ainda não há chamada registrada neste aparelho.');
  await expect(page.getByRole('button', { name: 'Enviar diagnóstico na conversa atual', exact: true })).toBeDisabled();
  await page.locator('#close-modal').click();

  for (const p of [page, friend.page]) { await p.locator('#voices button').first().click(); await expect(p.locator('#call-controls')).toBeVisible(); }
  await expect.poll(async () => (await stored(page))?.samples.filter(s => s.peers[0]?.in[0]?.pr > 0).length || 0, { timeout: 40000 }).toBeGreaterThan(1);
  const peerId = await page.evaluate(() => [...lastCall.peers.keys()][0]);

  // A healthy call: what arrives is heard, even though Chromium's own level statistics stay at zero here.
  await expect.poll(async () => (await stored(page)).samples.filter(s => s.peers[0]?.heard > .01).length, { timeout: 20000 }).toBeGreaterThan(2);

  // Screen off: the page is hidden and its JavaScript really stops for a while.
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); document.dispatchEvent(new Event('freeze')); });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Debugger.enable'); await cdp.send('Debugger.pause'); await wait(12000); await cdp.send('Debugger.resume'); await cdp.send('Debugger.disable');
  await page.evaluate(() => { delete document.visibilityState; document.dispatchEvent(new Event('resume')); document.dispatchEvent(new Event('visibilitychange')); });
  await wait(4500);
  await page.evaluate(() => lastCall.playback.context.suspend()); await wait(6500); await page.evaluate(() => lastCall.playback.context.resume());
  await wait(4500);
  // The friend keeps the microphone on but sends silence.
  await friend.page.evaluate(() => { lastCall.mic.rodaMicrophone.gain.gain.value = 0; }); await wait(9000);
  await friend.page.evaluate(() => { lastCall.mic.rodaMicrophone.gain.gain.value = 1; }); await wait(4500);

  // She opens the private conversation and sends the report from Settings.
  await page.locator('#people button', { hasText: 'Natanael' }).click(); await page.getByRole('button', { name: 'Enviar mensagem', exact: true }).click();
  await expect(page.locator('#message-input')).toHaveAttribute('placeholder', 'Conversar com Natanael Receptor');
  // During a call the chat starts as a closed drawer.
  await expect(page.locator('#chat-toggle')).toBeVisible(); await page.locator('#chat-toggle').click();
  await page.locator('#message-input').fill('rascunho que continua aqui');
  await page.locator('#settings-button').click();
  const section = page.locator('#call-diagnostics');
  await expect(section).toContainText(/Buracos \(o app ficou parado\): 1; o maior, de 1\d s/);
  await expect(section).toContainText('com a tela apagada ou o app em segundo plano');
  await expect(section).toContainText('Áudio do aparelho suspenso: 1 período');
  await expect(section).toContainText('Áudio chegando mudo: 1 período');
  await expect(section).toContainText('Conversa atual: Natanael Receptor');
  await expect(section.getByRole('button')).not.toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0)'); await expect(section.locator('h4').first()).toHaveCSS('font-size', '13px');
  await section.scrollIntoViewIfNeeded(); await page.screenshot({ path: `${shots}/configuracoes-pc.png` });
  await page.setViewportSize({ width: 390, height: 844 }); await section.getByRole('button').evaluate(n => n.scrollIntoView({ block: 'end' })); await page.screenshot({ path: `${shots}/configuracoes-celular.png` });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole('button', { name: 'Enviar diagnóstico na conversa atual', exact: true }).click();
  await expect(page.locator('#toast')).toHaveText('Diagnóstico enviado na conversa com Natanael Receptor.');
  await page.locator('#close-modal').click();
  await expect(page.locator('#message-input')).toHaveValue('rascunho que continua aqui');

  // The friend receives a valid JSON attachment with numbers only.
  const api = friend.context.request, dm = (await (await api.get(origin + '/api/channels')).json()).find(c => c.kind === 'dm');
  const messages = await (await api.get(`${origin}/api/channels/${dm.id}/messages`)).json(), sent = messages.at(-1);
  expect(sent.file.name).toMatch(/^diagnostico-chamada-\d{8}-\d{4}\.json$/);
  const text = await (await api.get(`${origin}/api/files/${sent.file.id}`)).text(), report = JSON.parse(text);
  expect(Buffer.byteLength(text)).toBeLessThan(5 * 1024 * 1024);
  const record = report.sessions.at(-1), sample = record.samples.findLast(s => s.peers[0]?.in[0]?.pr > 0);
  expect(record.summary.gaps.length).toBe(1); expect(record.summary.gaps[0].ms).toBeGreaterThan(10000); expect(record.summary.gaps[0].hidden).toBe(true);
  expect(record.summary.silent.length).toBe(1); expect(record.summary.silent[0].ms).toBeGreaterThanOrEqual(4000); expect(record.summary.silent[0].ms).toBeLessThan(14000);
  expect(record.events.map(e => e.type)).toEqual(expect.arrayContaining(['visibilitychange', 'freeze', 'resume']));
  expect(sample.peers[0].id).toBe(peerId.slice(0, 8));
  expect(sample.peers[0]).toMatchObject({ conn: 'connected', ice: expect.stringMatching(/connected|completed/), pair: 'succeeded' });
  expect(sample.peers[0].rtt).toEqual(expect.any(Number));
  for (const key of ['pr', 'br', 'lost', 'jitter', 'samples', 'concealed', 'silentConcealed', 'level', 'energy']) expect(sample.peers[0].in[0][key], key).toEqual(expect.any(Number));
  expect(sample.peers[0].sent).toBeGreaterThan(0);
  expect(sample).toMatchObject({ vis: expect.any(Number), foc: expect.any(Number), mute: 0, ctx: { playback: 'running', mic: 'running' } });
  expect(sample.media.length).toBeGreaterThan(0);
  expect(sample.media[0]).toMatchObject({ paused: expect.any(Number), muted: expect.any(Number), volume: expect.any(Number), ready: expect.any(Number) });
  for (const secret of ['segredo', 'rascunho', 'zuleica', 'Zuleica', 'natanael', 'Natanael', peerId, ...users.map(u => u.id), dm.id]) expect(text.includes(secret), `vazou ${secret}`).toBe(false);

  // The record survives a reload; leaving the call stops it.
  await page.reload(); await expect(page.locator('#connection')).toHaveText('● Conectado');
  await page.locator('#settings-button').click(); await expect(page.locator('#call-diagnostics')).toContainText('Buracos (o app ficou parado): 1'); await page.locator('#close-modal').click();
  await friend.page.locator('#leave-call').click();
  await expect.poll(async () => !!(await stored(friend.page)).end).toBe(true);
  const stopped = (await stored(friend.page)).samples.length; await wait(5000); expect((await stored(friend.page)).samples.length).toBe(stopped);
  expect(errors).toEqual([]); expect(logs.filter(l => /diagn/i.test(l))).toEqual([]);
  console.log('PASS diagnóstico: buraco com o JavaScript parado, áudio mudo, saída suspensa, envio na conversa privada com JSON sem dados sensíveis, persistência e parada.');
} finally { await browser.close(); await server.close?.(); rmSync(dataDir, { recursive: true, force: true }); }
