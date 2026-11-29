// Taverna part 4: in a call the chat is a drawer with a handle on the side it docks to.
import { chromium, expect } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';

const dataDir = mkdtempSync(join(tmpdir(), 'roda-drawer-'));
const server = await createRoda({ dataDir, requireInvite: false }), origin = await server.listen(0);
const browser = await chromium.launch({ headless: true, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
try {
  const headers = { Origin: origin, 'X-Roda-Request': '1' };
  const aContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['microphone', 'camera'] });
  const bContext = await browser.newContext();
  await aContext.request.post(origin + '/api/register', { headers, data: { username: 'ana', name: 'Ana', password: 'senha-forte-123' } });
  await bContext.request.post(origin + '/api/register', { headers, data: { username: 'bia', name: 'Bia', password: 'senha-forte-123' } });
  const room = (await (await bContext.request.get(origin + '/api/channels')).json()).find(c => c.kind === 'voice');
  const say = content => bContext.request.post(origin + `/api/channels/${room.id}/messages`, { headers, data: { content } });
  const p = await aContext.newPage(), errors = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(origin); await expect(p.locator('#connection')).toHaveText('● Conectado');
  const handle = p.locator('#chat-toggle');
  const join = async () => { await p.locator('#voices button').first().click(); await expect(p.locator('#call-controls')).toBeVisible(); };

  // Primeira chamada: chat recolhido, só a alça; nada de seletor no cabeçalho.
  await join();
  await expect(p.locator('#chat')).toBeHidden();
  await expect(handle).toBeVisible();
  await expect(handle).toHaveAttribute('aria-expanded', 'false');
  await expect(handle).toHaveAccessibleName('Abrir o chat');
  await expect(handle.locator('svg')).toHaveCount(1);
  expect(await handle.evaluate(n => n.innerText.trim())).toBe('');
  await expect(handle).toHaveAttribute('data-dock', 'bottom');
  await expect(p.locator('#chat-position')).toHaveCount(0);

  // Mensagens novas aparecem como contador; abrir zera.
  await say('Alguém viu meu dado de vinte lados?');
  await expect(handle.locator('.drawer-count')).toHaveText('1');
  await say('Era azul.');
  await expect(handle.locator('.drawer-count')).toHaveText('2');
  await handle.click();
  await expect(p.locator('#chat')).toBeVisible();
  await expect(handle).toHaveAttribute('aria-expanded', 'true');
  await expect(handle).toHaveAccessibleName('Recolher o chat');
  await expect(handle.locator('.drawer-count')).toBeHidden();
  await say('Achei!');
  await expect(handle.locator('.drawer-count')).toBeHidden();

  // A Taverna lembra que o chat ficou aberto.
  await p.reload(); await expect(p.locator('#connection')).toHaveText('● Conectado');
  await join();
  await expect(p.locator('#chat')).toBeVisible();

  // À direita: alça encostada na borda direita quando recolhido.
  await p.locator('#settings-button').click();
  await p.locator('#modal .settings-nav').getByRole('button', { name: 'Aparência', exact: true }).click();
  await p.locator('#modal').getByRole('radio', { name: 'À direita' }).check();
  await p.locator('#modal').getByLabel('Abrir o chat sozinho quando chega mensagem').check();
  await p.locator('#close-modal').click();
  await expect(p.locator('#app')).toHaveClass(/chat-right/);
  await expect(handle).toHaveAttribute('data-dock', 'right');
  await handle.click();
  await expect(p.locator('#chat')).toBeHidden();
  const main = await p.locator('#app > main').boundingBox(), box = await handle.boundingBox();
  expect(box.height).toBeGreaterThan(box.width);
  expect(await handle.evaluate(n => getComputedStyle(n).writingMode)).toBe('horizontal-tb');
  expect(Math.abs(box.x + box.width - (main.x + main.width))).toBeLessThan(4);

  // Abrir sozinho quando chega mensagem.
  await say('Partiu masmorra?');
  await expect(p.locator('#chat')).toBeVisible();
  await expect(handle).toHaveAttribute('aria-expanded', 'true');
  // Animação: desliza para fora e para dentro pelo lado da gaveta; "reduzir movimento" desliga.
  await p.evaluate(() => { window.drawerAnimations = []; document.addEventListener('animationstart', e => window.drawerAnimations.push(e.animationName)); });
  const animations = () => p.evaluate(() => window.drawerAnimations), reset = () => p.evaluate(() => { window.drawerAnimations = []; });
  await handle.click();
  await expect(handle).toHaveAttribute('aria-expanded', 'false');
  await expect(p.locator('#chat')).toBeHidden();
  await expect.poll(animations).toContain('drawer-out-right');
  await reset(); await handle.click();
  await expect(p.locator('#chat')).toBeVisible();
  await expect.poll(animations).toContain('drawer-in-right');
  await expect.poll(() => p.locator('#app').getAttribute('class')).not.toMatch(/drawer-opening/);
  await p.evaluate(() => document.documentElement.classList.add('reduce-motion')); await reset();
  await handle.click();
  await expect(p.locator('#chat')).toBeHidden();
  expect(await animations()).toEqual([]);
  expect(errors).toEqual([]);
  console.log('PASS: chat em gaveta com alça, contador, memória, posição pelas configurações e abertura automática.');
} finally { await browser.close(); await server.close(); rmSync(dataDir, { recursive: true, force: true }); }
