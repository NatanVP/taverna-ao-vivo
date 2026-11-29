// Na tela cheia cada botão tem o seu lugar (nada embaixo da barra nem do ✕/⊡), o toque com os
// controles escondidos só os mostra, e trocar de câmera não sai da tela cheia.
import { chromium, devices, expect } from '@playwright/test';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';

const shots = process.env.SHOTS_DIR || 'artifacts/tela-cheia-toques'; mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--auto-select-desktop-capture-source=Entire screen'] });
const password = ['senha', 'somente', 'de', 'teste'].join('-'), errors = [], failures = [];
const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const phone = (width, height) => ({ ...devices['Pixel 7'], viewport: { width, height }, screen: { width, height } });
const devicesList = [['pixel7', devices['Pixel 7']], ['360x640', phone(360, 640)], ['deitado', phone(839, 412)], ['pc', { viewport: { width: 1280, height: 800 } }]];

async function enter(origin, username, name, options) {
  const context = await browser.newContext({ permissions: ['microphone', 'camera'], ...options });
  await context.request.post(origin + '/api/register', { headers: { Origin: origin, 'X-Roda-Request': '1' }, data: { username, name, password } });
  context.setDefaultTimeout(8000);
  const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
  // The fake camera has no facing mode: `allowFlip` lets the other camera "open".
  await page.addInitScript(() => { const media = navigator.mediaDevices, real = media.getUserMedia.bind(media); window.cameraRequests = 0; media.getUserMedia = async constraints => { if (constraints.video) { window.cameraRequests++; if (window.noCamera) throw new DOMException('Sem câmera', 'NotReadableError'); if (window.allowFlip) { const { facingMode, ...video } = constraints.video; constraints = { ...constraints, video }; } await new Promise(r => setTimeout(r, 400)); } return real(constraints); }; });
  await page.goto(origin); await expect(page.locator('#connection')).toHaveText('● Conectado');
  if (options.viewport?.width < 650 || options.isMobile && !await page.locator('#voices button').first().isVisible()) await page.locator('#sidebar-toggle').click();
  await page.locator('#voices button').first().click();
  await expect(page.locator('#call-controls')).toBeVisible();
  return page;
}
// Ana shares the screen; Bia watches it and also has the camera on.
async function scene(device, mode, run) {
  const dataDir = mkdtempSync(join(tmpdir(), 'roda-taps-'));
  const server = await createRoda({ dataDir, requireInvite: false }), origin = await server.listen(0), pages = [];
  try {
    const ana = await enter(origin, 'ana', 'Ana', { viewport: { width: 1280, height: 800 } }); pages.push(ana); await ana.locator('#screen-toggle').click();
    const page = await enter(origin, 'bia', 'Bia', device); pages.push(page);
    if (mode === 'expandida') await page.evaluate(() => Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: false }));
    await page.locator('#camera-toggle').click();
    await page.locator('.video-tile.live-waiting').getByRole('button', { name: 'Assistir' }).click();
    for (const tile of ['screen', 'camera']) await expect.poll(() => playing(page, tile), { timeout: 15000 }).toBeGreaterThan(0);
    await run(page);
  } finally { for (const p of pages) await p.context().close(); await server.close?.(); rmSync(dataDir, { recursive: true, force: true }); }
}
// 'screen' is Ana's feed; 'camera' is Bia's own camera.
const tileOf = (page, kind) => page.locator(kind === 'screen' ? '.video-tile[data-media="screen"]' : '.video-tile[data-key="local-camera"]');
const playing = (page, kind) => tileOf(page, kind).locator('video').evaluate(v => v.videoWidth, undefined, { timeout: 500 }).catch(() => 0);
const full = page => page.evaluate(() => document.fullscreenElement?.id === 'videos' ? 'nativa' : document.querySelector('#videos').classList.contains('call-expanded') ? 'expandida' : 'não');
const idle = page => page.evaluate(() => document.querySelector('#videos').classList.contains('controls-idle'));
async function goFull(page, mode, kind) {
  // By keyboard: it counts as a user gesture and leaves the pointer out of the way.
  await tileOf(page, kind).getByRole('button', { name: 'Tela cheia', exact: true }).focus(); await page.keyboard.press('Enter');
  await expect.poll(() => full(page)).toBe(mode);
  await page.waitForTimeout(350); // entry animations of the moved control bar
}
async function leaveFull(page, mode) {
  await page.evaluate(() => document.querySelector('#videos').classList.remove('controls-idle'));
  await page.locator('.video-tile.focused').getByRole('button', { name: 'Sair da tela cheia', exact: true }).evaluate(b => b.click());
  await expect.poll(() => full(page)).toBe('não');
}
// Overlaps and covered buttons of everything drawn over the focused feed.
const layout = page => page.evaluate(() => {
  const videos = document.querySelector('#videos'), shown = n => !n.hidden && getComputedStyle(n).display !== 'none' && n.getBoundingClientRect().width > 0;
  const buttons = [...videos.querySelectorAll('.video-tile.focused button,.video-tile.focused select,#call-controls button,.call-expanded-close')].filter(shown);
  const info = [...videos.querySelectorAll('.video-tile.focused .tile-caption,.video-tile.focused .viewer-eye,.video-tile.focused .viewer-faces,.video-tile.focused .tile-sound')].filter(shown);
  const name = n => n.id || n.getAttribute('aria-label') || n.className, problems = [];
  for (const b of buttons) {
    const r = b.getBoundingClientRect(), top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    if (top !== b && !b.contains(top)) problems.push(`${name(b)}: no centro há ${top && name(top.closest('button,select') || top)}`);
    if (r.left < 0 || r.top < 0 || r.right > innerWidth + .5 || r.bottom > innerHeight + .5) problems.push(`${name(b)}: fora da tela`);
  }
  const all = [...buttons, ...info], bar = videos.querySelector('#call-controls .call-dock');
  if (bar) all.push(bar);
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j]; if (a.contains(b) || b.contains(a)) continue;
    const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(), w = Math.min(p.right, q.right) - Math.max(p.left, q.left), h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
    if (w > 1 && h > 1) problems.push(`${name(a)} sobre ${name(b)} (${Math.round(w)}×${Math.round(h)} px)`);
  }
  return { problems, count: buttons.length };
});
const centre = locator => locator.evaluate(n => { const r = n.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
// A point of the feed itself, away from every control.
const emptySpot = page => page.evaluate(() => { for (const fy of [.4, .5, .3, .6]) for (const fx of [.5, .3, .7, .1, .9]) { const x = innerWidth * fx, y = innerHeight * fy, top = document.elementFromPoint(x, y); if (top && !top.closest('button,select,#call-controls,[popover],dialog')) return { x, y }; } return null; });
const snapshot = page => page.evaluate(() => ({ mic: document.querySelector('#mic-toggle').getAttribute('aria-label'), emChamada: !document.querySelector('#videos').hidden, assistindo: !!document.querySelector('.video-tile[data-media="screen"]'), dialogo: !!document.querySelector('dialog[open]'), menu: !!document.querySelector(':popover-open'), seletor: document.activeElement?.tagName === 'SELECT', camera: window.cameraRequests }));
async function check(label, run) {
  if (only && !only.test(label)) return;
  try { await run(); console.log('ok  ', label); }
  catch (error) { failures.push(label); console.log('FALHA', label, '—', error.message.replace(/\x1b\[[0-9;]*m/g, '').split('\n').filter(Boolean).slice(0, 14).join(' | ')); }
}

try {
  // Outside fullscreen the own camera is a thumbnail: its fullscreen button must be the one touched.
  for (const [device, options] of devicesList) await check(`${device}/miniatura`, () => scene(options, 'nativa', async page => {
    const button = tileOf(page, 'camera').getByRole('button', { name: 'Tela cheia', exact: true });
    await button.scrollIntoViewIfNeeded(); await tileOf(page, 'camera').hover({ position: { x: 3, y: 3 } });
    await page.screenshot({ path: `${shots}/${device}-miniatura.png`, animations: 'disabled' });
    expect(await button.evaluate(b => { const r = b.getBoundingClientRect(), top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return b === top || b.contains(top) ? 'o próprio botão' : top.closest('button')?.className || top.className; })).toBe('o próprio botão');
  }));
  for (const [device, options] of devicesList) for (const mode of ['nativa', 'expandida']) {
    for (const kind of ['screen', 'camera']) await check(`${device}/${mode}/áreas-${kind}`, () => scene(options, mode, async page => {
      await goFull(page, mode, kind);
      await page.screenshot({ path: `${shots}/${device}-${mode}-${kind}.png`, animations: 'disabled' });
      const result = await layout(page);
      expect(result.count).toBeGreaterThan(8);
      expect(result.problems).toEqual([]);
    }));
    if (!options.hasTouch) continue;
    const targets = {
      screen: [['sair-da-chamada', '#videos #leave-call'], ['microfone', '#videos #mic-toggle'], ['parar-de-assistir', '.video-tile.focused button[title="Parar de assistir"]'], ['qualidade', '.video-tile.focused .stream-quality'], ...(mode === 'expandida' ? [['fechar', '.call-expanded-close']] : [])],
      camera: [['trocar-câmera', '.video-tile.focused .tile-flip'], ['sair-da-tela-cheia', '.video-tile.focused button[data-fullscreen]']],
    };
    for (const [kind, list] of Object.entries(targets)) for (const [what, selector] of list) await check(`${device}/${mode}/toque-escondido-${what}`, () => scene(options, mode, async page => {
      await goFull(page, mode, kind);
      const point = await centre(page.locator(selector));
      await expect.poll(() => idle(page), { timeout: 6000 }).toBe(true);
      await expect(page.locator(selector)).toHaveCSS('opacity', '0').catch(async () => expect(await page.locator(selector).evaluate(n => getComputedStyle(n.closest('#call-controls,.tile-tools') || n).opacity), `${what} continua visível com os controles escondidos`).toBe('0'));
      const before = await snapshot(page);
      await page.touchscreen.tap(point.x, point.y);
      await page.waitForTimeout(700);
      expect(await snapshot(page), 'o primeiro toque acionou algo').toEqual(before);
      expect(await full(page)).toBe(mode);
      expect(await idle(page), 'o primeiro toque não mostrou os controles').toBe(false);
    }));
    await check(`${device}/${mode}/mostra-e-esconde`, () => scene(options, mode, async page => {
      await goFull(page, mode, 'screen');
      const spot = await emptySpot(page); expect(spot).not.toBeNull();
      await page.touchscreen.tap(spot.x, spot.y); await expect.poll(() => idle(page), { timeout: 1000, message: 'tocar na imagem deveria esconder' }).toBe(true);
      await page.waitForTimeout(400);
      await page.touchscreen.tap(spot.x, spot.y); await expect.poll(() => idle(page), { timeout: 1000, message: 'tocar de novo deveria mostrar' }).toBe(false);
      await page.waitForTimeout(400);
      // Visible controls act on the first tap and stay on screen.
      const mic = page.locator('#videos #mic-toggle'), label = await mic.getAttribute('aria-label');
      await mic.tap(); await expect.poll(() => mic.getAttribute('aria-label')).not.toBe(label);
      expect(await idle(page)).toBe(false);
      // Missing a button inside the bar is not a tap on the feed.
      await page.locator('#videos .call-dock').dispatchEvent('pointerdown', { pointerType: 'touch' }); await page.locator('#videos .call-dock').dispatchEvent('click');
      expect(await idle(page), 'tocar na barra entre os botões não deveria escondê-la').toBe(false);
      await page.locator('#videos #call-more').tap(); await expect(page.locator('#call-more-menu')).toBeVisible();
      const outside = await emptySpot(page); expect(outside).not.toBeNull(); // the open menu may cover the first spot
      await page.touchscreen.tap(outside.x, outside.y); await expect(page.locator('#call-more-menu')).toBeHidden();
      expect(await idle(page), 'fechar o menu não deveria esconder os controles').toBe(false);
      await page.locator('#videos #leave-call').tap(); await expect.poll(() => full(page)).toBe('não');
      await expect(page.locator('#join-call')).toBeVisible();
    }));
    for (const succeeds of [true, false]) await check(`${device}/${mode}/trocar-câmera-${succeeds ? 'funciona' : 'falha'}`, () => scene(options, mode, async page => {
      await goFull(page, mode, 'camera');
      await page.evaluate(ok => { window.allowFlip = ok; window.leftFull = 0; const videos = document.querySelector('#videos'); document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) window.leftFull++; }); new MutationObserver(changes => { for (const c of changes) if (c.oldValue?.includes('call-expanded') && !videos.classList.contains('call-expanded')) window.leftFull++; }).observe(videos, { attributes: true, attributeFilter: ['class'], attributeOldValue: true }); }, succeeds);
      const requests = await page.evaluate(() => window.cameraRequests);
      await page.locator('.video-tile.focused .tile-flip').tap();
      // A successful switch opens one camera; a failed one opens the previous camera again.
      await expect.poll(() => page.evaluate(() => window.cameraRequests)).toBe(requests + (succeeds ? 1 : 2));
      await expect.poll(() => playing(page, 'camera'), { timeout: 15000 }).toBeGreaterThan(0);
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${shots}/${device}-${mode}-troca-${succeeds ? 'ok' : 'falha'}.png`, animations: 'disabled' });
      expect(await page.evaluate(() => window.leftFull), 'saiu da tela cheia').toBe(0);
      expect(await full(page)).toBe(mode);
      await expect(tileOf(page, 'camera')).toHaveClass(/focused/);
      await expect(page.locator('.video-tile.focused .tile-flip')).toBeVisible();
    }));
    // Neither camera opens (switched from the bar): there is nothing left to show in fullscreen.
    await check(`${device}/${mode}/trocar-câmera-sem-câmera`, () => scene(options, mode, async page => {
      await goFull(page, mode, 'camera');
      // Muted: speaking updates would redraw the call anyway and hide a missing redraw.
      await page.locator('#videos #mic-toggle').tap(); await expect(page.locator('#mic-toggle')).toHaveAttribute('aria-label', 'Ativar microfone');
      await page.waitForTimeout(800);
      await page.evaluate(() => { window.noCamera = true; });
      await page.locator('#videos #camera-switch').tap();
      await expect.poll(() => full(page), { timeout: 8000 }).toBe('não');
      await expect(page.locator('.video-tile[data-key="local-camera"]')).toHaveCount(0);
      await expect(page.locator('#call-panel > #call-controls')).toHaveCount(1);
      await expect(page.locator('#join-call')).toBeHidden();
    }));
  }
  expect(errors).toEqual([]);
  console.log(failures.length ? `${failures.length} falharam.` : 'PASS toques na tela cheia: áreas sem sobreposição, primeiro toque só mostra, toque esconde e troca de câmera mantém a tela cheia.');
  if (failures.length) process.exitCode = 1;
} finally { await browser.close(); }
