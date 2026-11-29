// Quem assiste em tela cheia e perde a transmissão (✕, fim da live, saída) volta para a chamada,
// nunca para uma tela preta; trocar a janela compartilhada não tira ninguém da tela cheia.
import { chromium, devices, expect } from '@playwright/test';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';

const shots = process.env.SHOTS_DIR || 'artifacts/live-tela-preta'; mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--auto-select-desktop-capture-source=Entire screen'] });
const password = ['senha', 'somente', 'de', 'teste'].join('-'), errors = [];
const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;

async function enter(origin, username, name, options = { viewport: { width: 1280, height: 800 } }) {
  const context = await browser.newContext({ permissions: ['microphone', 'camera'], ...options }), mobile = !!options.isMobile;
  await context.request.post(origin + '/api/register', { headers: { Origin: origin, 'X-Roda-Request': '1' }, data: { username, name, password } });
  const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
  await page.goto(origin); await expect(page.locator('#connection')).toHaveText('● Conectado');
  if (mobile) await page.locator('#sidebar-toggle').click();
  await page.locator('#voices button').first().click();
  await expect(page.locator('#call-controls')).toBeVisible();
  return page;
}
// The person's own screen tile (the viewer may be watching more than one).
const live = (page, name) => page.locator('.video-tile[data-media="screen"]').filter({ hasText: `${name} · tela` });
async function watch(page, name = 'Ana') {
  await page.locator('.video-tile.live-waiting').filter({ hasText: name }).getByRole('button', { name: 'Assistir' }).click();
  await expect.poll(() => live(page, name).locator('video').evaluate(v => v.videoWidth).catch(() => 0), { timeout: 15000 }).toBeGreaterThan(0);
}
const full = page => page.evaluate(() => document.fullscreenElement?.id === 'videos' ? 'nativa' : document.querySelector('#videos').classList.contains('call-expanded') ? 'expandida' : 'não');
async function goFull(page, mode, tile = live(page, 'Ana')) {
  await tile.hover();
  await tile.getByRole('button', { name: 'Tela cheia', exact: true }).click();
  await expect.poll(() => full(page)).toBe(mode);
}
const wake = page => page.locator('#videos').dispatchEvent('pointerdown', { pointerType: 'touch' });
// The element is painted on top at its own centre, inside the viewport.
const onTop = (page, selector) => page.evaluate(sel => { const node = document.querySelector(sel); if (!node) return 'ausente'; const r = node.getBoundingClientRect(); if (r.width < 1 || r.top < 0 || r.bottom > innerHeight + 1) return `fora da tela ${JSON.stringify(r)}`; const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return node === top || node.contains(top) ? 'visível' : `coberto por ${top?.id || top?.className}`; }, selector);
async function expectPage(page, selectors) {
  await expect.poll(() => full(page), { message: 'continua em tela cheia, sem conteúdo', timeout: 5000 }).toBe('não');
  await expect(page.locator('.call-expanded-close')).toHaveCount(0);
  await expect(page.locator('#call-panel > #call-controls')).toHaveCount(1);
  expect(await page.evaluate(() => document.body.style.overflow)).toBe('');
  for (const selector of ['#sidebar-toggle', '#channel-title', ...selectors]) {
    if (selector === '#sidebar-toggle' && !await page.locator(selector).isVisible()) continue;
    await expect.poll(() => onTop(page, selector), { message: selector }).toBe('visível');
  }
}
const callView = ['#leave-call', '#mic-toggle', '.video-tile'];

const viewers = [
  ['pc', 'nativa', { viewport: { width: 1280, height: 800 } }],
  ['pc-expandida', 'expandida', { viewport: { width: 1280, height: 800 } }],
  ['celular', 'nativa', devices['Pixel 7']],
  ['celular-expandida', 'expandida', devices['Pixel 7']],
];
const failures = []; let passed = 0;
try {
  const scenarios = {
    // O ✕ "Parar de assistir" do canto.
    async x(page, mode, { mobile, shot }) {
      await watch(page); await goFull(page, mode); await wake(page);
      const stop = live(page, 'Ana').getByRole('button', { name: 'Parar de assistir', exact: true });
      await (mobile ? stop.tap() : stop.click());
      await expectPage(page, [...callView, '.live-card button']);
      await shot();
      await watch(page); await goFull(page, mode); // dá para voltar à live e à tela cheia
    },
    async 'x-com-duas-lives'(page, mode, { mobile, shot, join_ }) {
      const second = await join_('caio', 'Caio');
      await second.locator('#screen-toggle').click();
      await watch(page); await watch(page, 'Caio'); await goFull(page, mode); await wake(page);
      const stop = live(page, 'Ana').getByRole('button', { name: 'Parar de assistir', exact: true });
      await (mobile ? stop.tap() : stop.click());
      await expectPage(page, ['#leave-call', '#mic-toggle']);
      await expect(live(page, 'Caio')).toBeVisible();
      await shot();
    },
    async 'fim-da-live'(page, mode, { shot, streamer }) {
      await watch(page); await goFull(page, mode);
      await streamer.locator('#screen-toggle').click();
      await expect(live(page, 'Ana')).toHaveCount(0);
      await expectPage(page, callView);
      await shot();
    },
    async 'streamer-sai'(page, mode, { shot, streamer }) {
      await watch(page); await goFull(page, mode);
      await streamer.locator('#leave-call').click();
      await expect(live(page, 'Ana')).toHaveCount(0);
      await expectPage(page, ['#leave-call', '#mic-toggle']);
      await shot();
    },
    async 'camera-desligada'(page, mode, { shot, streamer }) {
      await streamer.locator('#camera-toggle').click();
      const camera = page.locator('.video-tile[data-media="camera"]').filter({ hasText: 'Ana' }).filter({ has: page.locator('video') });
      await expect.poll(() => camera.locator('video').evaluate(v => v.videoWidth).catch(() => 0), { timeout: 15000 }).toBeGreaterThan(0);
      await goFull(page, mode, camera);
      await streamer.locator('#camera-toggle').click();
      await expect(camera).toHaveCount(0);
      await expectPage(page, callView);
      await shot();
    },
    // O botão vermelho de sair da chamada, que vai junto para a tela cheia.
    async 'sair-da-chamada'(page, mode, { mobile, shot }) {
      await watch(page); await goFull(page, mode); await wake(page);
      const leave = page.locator('#videos #leave-call');
      await (mobile ? leave.tap() : leave.click());
      await expect(page.locator('#join-call')).toBeAttached();
      await expectPage(page, ['#join-call']);
      await shot();
    },
    async 'troca-de-janela'(page, mode, { shot, streamer }) {
      await watch(page); await goFull(page, mode);
      const before = await live(page, 'Ana').getAttribute('data-key');
      await page.evaluate(() => { window.leftFull = 0; const videos = document.querySelector('#videos'); document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) window.leftFull++; }); new MutationObserver(changes => { for (const c of changes) if (c.oldValue?.includes('call-expanded') && !videos.classList.contains('call-expanded')) window.leftFull++; }).observe(videos, { attributes: true, attributeFilter: ['class'], attributeOldValue: true }); });
      await streamer.locator('#call-more').click(); await streamer.locator('#change-screen').click();
      await expect.poll(() => live(page, 'Ana').getAttribute('data-key', { timeout: 500 }).catch(() => before), { timeout: 15000 }).not.toBe(before);
      await expect.poll(() => live(page, 'Ana').locator('video').evaluate(v => v.videoWidth).catch(() => 0), { timeout: 15000 }).toBeGreaterThan(0);
      expect(await page.evaluate(() => window.leftFull), 'saiu da tela cheia na troca').toBe(0);
      expect(await full(page)).toBe(mode);
      await expect(live(page, 'Ana')).toHaveClass(/focused/);
      await expect(live(page, 'Ana')).toBeVisible();
      await shot();
    },
  };
  for (const [kind, mode, device] of viewers) {
    for (const [name, run] of Object.entries(scenarios)) {
      const label = `${kind}/${name}`; if (only && !only.test(label)) continue;
      // One server per scenario: dozens of page loads would hit its per-address rate limit.
      const dataDir = mkdtempSync(join(tmpdir(), 'roda-live-close-'));
      const server = await createRoda({ dataDir, requireInvite: false }), origin = await server.listen(0), pages = [];
      const join_ = async (...args) => { const p = await enter(origin, ...args); pages.push(p); return p; };
      let page;
      try {
        const streamer = await join_('ana', 'Ana'); await streamer.locator('#screen-toggle').click();
        page = await join_('bia', 'Bia', device);
        if (mode === 'expandida') await page.evaluate(() => Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: false }));
        await run(page, mode, { mobile: !!device.isMobile, streamer, join_, shot: () => page.screenshot({ path: `${shots}/${kind}-${name}.png`, animations: 'disabled' }) });
        passed++; console.log('ok  ', label);
      } catch (error) {
        failures.push(label); console.log('FALHA', label, '—', error.message.split('\n').filter(Boolean).slice(0, 6).join(' | ').replace(/\x1b\[[0-9;]*m/g, ''));
        await page?.screenshot({ path: `${shots}/${kind}-${name}-falha.png` }).catch(() => {});
      } finally {
        for (const p of pages) await p.context().close();
        await server.close?.(); rmSync(dataDir, { recursive: true, force: true });
      }
    }
  }
  expect(errors).toEqual([]);
  console.log(`${passed} cenários passaram, ${failures.length} falharam.`);
  if (failures.length) process.exitCode = 1;
  else console.log('PASS tela cheia da live: ✕, fim da live, saída, câmera e troca de janela no PC e no celular, nativa e expandida.');
} finally { await browser.close(); }
