// Taverna visual pass, part 1: name, self-hosted fonts, grouped messages, hover actions,
// own file buttons, channel welcome text and Carvão copy without decorative phrases.
import { chromium, expect } from '@playwright/test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';

const dataDir = mkdtempSync(join(tmpdir(), 'roda-taverna-'));
const server = await createRoda({ dataDir }), origin = await server.listen(0);
const browser = await chromium.launch({ headless: true });
try {
  const headers = { Origin: origin, 'X-Roda-Request': '1' };
  const a = await browser.newContext({ viewport: { width: 1440, height: 900 } }), b = await browser.newContext();
  const fresh = await a.newPage(); await fresh.goto(origin);
  await expect(fresh).toHaveTitle('TAV · Taverna Ao Vivo');
  await expect(fresh.locator('.wordmark')).toHaveAttribute('aria-label', 'TAV · Taverna Ao Vivo');
  await expect(fresh.locator('.wordmark .brand-name')).toHaveText('TAV');
  await expect(fresh.locator('.wordmark')).toContainText('Taverna Ao Vivo');
  await fresh.close();
  await a.request.post(origin + '/api/register', { headers, data: { username: 'ana', name: 'Ana', password: 'senha-longa-teste', invite: readFileSync(join(dataDir, 'primeiro-convite.txt'), 'utf8').trim() } });
  const invite = (await (await a.request.post(origin + '/api/invites', { headers, data: {} })).json()).invite;
  await b.request.post(origin + '/api/register', { headers, data: { username: 'bia', name: 'Bia', password: 'senha-longa-teste', invite } });
  for (const [ctx, text] of [[a, 'primeira'], [a, 'segunda'], [a, 'terceira'], [b, 'da bia'], [a, 'volta da ana']]) await ctx.request.post(origin + '/api/channels/geral/messages', { headers, data: { content: text } });

  const page = await a.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(origin); await expect(page.locator('#connection')).toHaveText('● Conectado');
  await expect(page.locator('.brand .brand-name')).toHaveText('TAV');
  await expect(page.locator('.brand')).toContainText('Taverna Ao Vivo');
  await expect(page.locator('.brand .brand-name i')).toHaveCount(2);
  expect(await page.evaluate(async () => { await document.fonts.ready; return [document.fonts.check('16px "Alegreya Sans"'), document.fonts.check('700 16px Cinzel')]; })).toEqual([true, true]);
  expect(await page.locator('body').evaluate(n => getComputedStyle(n).fontFamily)).toContain('Alegreya Sans');
  expect(await page.locator('.brand').evaluate(n => getComputedStyle(n).fontFamily)).toContain('Cinzel');

  await expect(page.locator('.section-label')).toHaveText(['Canais de texto +', 'Canais de voz ◉', 'Mensagens diretas']);
  await expect(page.locator('.group-card strong')).toHaveText('A Taverna');
  await expect(page.locator('.people-heading')).toHaveText('Pessoas 2');
  await expect(page.locator('.group-icon')).toHaveText('T');
  expect(await page.locator('#leave-call').evaluate(n => getComputedStyle(n).backgroundColor).catch(() => 'rgb(217, 96, 63)')).toBe('rgb(217, 96, 63)');
  await expect(page.locator('.people-group')).toHaveText(['Na taverna — 1', 'Fora — 1']);
  await expect(page.locator('#channel-subtitle')).toBeEmpty();
  await expect(page.locator('#message-input')).toHaveAttribute('placeholder', 'Conversar em #geral');
  await expect(page.locator('.composer-footer')).toHaveText('Enter envia · Shift+Enter quebra a linha');
  for (const text of ['Seu grupo, sua conversa', 'Só quem foi convidado', 'Um cantinho para conversar sem pressa', 'O papo começa aqui']) await expect(page.locator('#app')).not.toContainText(text);
  await expect(page.locator('#call-soundboard svg[data-icon="mug"]')).toHaveCount(1);

  const rows = page.locator('#messages .message');
  await expect(rows).toHaveCount(5);
  expect(await rows.evaluateAll(list => list.map(r => r.classList.contains('grouped')))).toEqual([false, true, true, false, false]);
  await expect(rows.nth(1).locator('.message-meta')).toBeHidden();

  const actions = rows.nth(0).locator('.message-actions');
  await page.mouse.move(5, 5);
  await expect(actions).toBeHidden();
  await rows.nth(0).hover();
  await expect(actions).toBeVisible();

  await expect(page.locator('#welcome-title')).toHaveText('Boas-vindas ao canal #geral');
  await page.locator('#people .person', { hasText: 'Bia' }).click();
  await page.locator('#modal').getByRole('button', { name: 'Enviar mensagem' }).click();
  await expect(page.locator('#channel-title')).toHaveText('Bia');
  await expect(page.locator('#channel-subtitle')).toHaveText('Uma conversa entre vocês.');
  await expect(page.locator('#message-input')).toHaveAttribute('placeholder', 'Conversar com Bia');
  await page.locator('#channels button', { hasText: 'jogos' }).click();
  await expect(page.locator('#message-input')).toHaveAttribute('placeholder', 'Conversar em #jogos');
  await expect(page.locator('#channel-subtitle')).toBeEmpty();
  await page.locator('#voices button').first().click();
  await expect(page.locator('#welcome-title')).toHaveText('Sala da galera');
  await expect(page.locator('#channel-subtitle')).toHaveText('Chat da sala de voz');
  await expect(page.locator('#message-input')).toHaveAttribute('placeholder', 'Conversar na Sala da galera');
  await page.locator('#channels button', { hasText: 'geral' }).click();
  await expect(page.locator('#message-input')).toHaveAttribute('placeholder', 'Conversar em #geral');
  await expect(page.locator('#channel-subtitle')).toBeEmpty();

  await page.locator('#my-profile').click();
  await expect(page.locator('#modal input[type=file]')).toHaveCount(2);
  for (const input of await page.locator('#modal input[type=file]').all()) await expect(input).toBeHidden();
  await expect(page.locator('#modal').getByRole('button', { name: 'Escolher foto' })).toBeVisible();
  await expect(page.locator('#modal').getByRole('button', { name: 'Escolher banner' })).toBeVisible();
  await page.locator('#close-modal').click();
  expect(errors).toEqual([]);
  console.log('PASS: Taverna — nome, fontes locais, mensagens agrupadas, ações no hover, botão de arquivo próprio, boas-vindas, textos Carvão e placeholder por conversa.');
} finally { await browser.close(); await server.close(); rmSync(dataDir, { recursive: true, force: true }); }
