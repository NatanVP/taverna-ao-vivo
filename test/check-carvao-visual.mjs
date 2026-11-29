// Paleta "Carvão" (N8): cores, fontes e canal selecionado neutro. Sem roxo, Cinzel só na marca e no título do canal.
import { chromium, expect } from '@playwright/test';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';

const shots = process.env.SHOTS_DIR || 'artifacts/carvao-visual'; mkdirSync(shots, { recursive: true });
const dataDir = mkdtempSync(join(tmpdir(), 'roda-carvao-'));
const server = await createRoda({ dataDir, requireInvite: false }), origin = await server.listen(0);
const browser = await chromium.launch({ headless: true });
const PURPLE = 'rgb(180, 155, 232)';
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.request.post(origin + '/api/register', { headers: { Origin: origin, 'X-Roda-Request': '1' }, data: { username: 'ana', name: 'Ana', password: 'senha-forte-123' } });
  const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto(origin); await expect(p.locator('#connection')).toHaveText('● Conectado');
  const css = (sel, props) => p.locator(sel).first().evaluate((el, ps) => { const s = getComputedStyle(el); return Object.fromEntries(ps.map(k => [k, s[k]])); }, props);

  expect((await css('.sidebar', ['backgroundColor'])).backgroundColor, 'laterais').toBe('rgb(21, 19, 17)');
  expect((await css('body', ['backgroundColor'])).backgroundColor, 'fundo do chat').toBe('rgb(28, 26, 23)');
  expect((await css('.me-panel', ['backgroundColor'])).backgroundColor, 'barra do usuário').toBe('rgb(18, 17, 16)');
  const sel = await css('.sidebar nav button.selected', ['backgroundColor', 'boxShadow', 'color']);
  expect(sel.boxShadow, 'canal selecionado sem faixa').toBe('none');
  expect(sel.backgroundColor, 'canal selecionado neutro').toBe('rgb(46, 41, 37)');
  expect(sel.color, 'texto do canal selecionado').toBe('rgb(239, 230, 216)');
  for (const s of ['.section-label', '.people-group']) {
    if (!await p.locator(s).count()) continue;
    const f = await css(s, ['fontFamily', 'textTransform', 'fontVariantCaps']);
    expect(f.fontFamily, s + ' fonte').not.toContain('Cinzel'); expect(f.textTransform, s + ' caixa').not.toBe('uppercase'); expect(f.fontVariantCaps, s + ' versalete').toBe('normal');
  }
  expect((await css('.brand', ['fontFamily'])).fontFamily, '.brand').toContain('Cinzel');
  expect((await css('.topbar strong', ['fontFamily'])).fontFamily, 'título do canal').toContain('Cinzel');

  // Nenhum elemento visível usa o roxo antigo em cor, fundo ou borda.
  const purple = await p.evaluate(c => [...document.querySelectorAll('body *')].filter(el => el.offsetParent !== null).filter(el => { const s = getComputedStyle(el); return [s.color, s.backgroundColor, s.borderTopColor, s.outlineColor].includes(c); }).map(el => el.tagName + '.' + el.className), PURPLE);
  expect(purple, 'sobras de roxo').toEqual([]);
  // O roxo também não pode sobrar nos tokens nem nas regras só de chamada/perfil/sons (fora da tela agora).
  const css0 = await (await fetch(origin + '/style.css')).text();
  expect(css0.match(/arcane|b49be8|bba4e4|c9b6f0/gi) || [], 'roxo no CSS').toEqual([]);
  expect(css0, 'ember vira brasa').toContain('--ember:#d9603f');
  // Review fixes: no eyebrow labels, readable composer hint, success is green, muted is ember.
  expect(await p.locator('.eyebrow').count()).toBe(0);
  const probed = await p.evaluate(() => { const probe = (cls, tag = 'div', host = document.body) => { const n = document.createElement(tag); n.className = cls; host.append(n); const s = getComputedStyle(n); const r = { color: s.color, opacity: s.opacity }; n.remove(); return r; }; return { footer: probe('composer-footer'), online: probe('connection online', 'span'), offline: probe('person offline'), muted: probe('call-control is-muted', 'button', document.getElementById('call-controls')) }; });
  expect(probed.footer.color).toBe('rgb(171, 159, 143)');
  expect(probed.online.color).toBe('rgb(95, 191, 127)');
  expect(probed.offline.opacity).toBe('1');
  expect(probed.muted.color).toBe('rgb(240, 138, 108)');
  expect(errors).toEqual([]);
  await p.screenshot({ path: `${shots}/chat.png` });
  console.log('check-carvao-visual: ok');
} finally { await browser.close(); await server.close?.(); }
