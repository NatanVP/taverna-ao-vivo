// Taverna part 2: one-click voice rooms with their seats, DMs with photo, status dots,
// invisible, automatic away and the self panel.
import { chromium, expect } from '@playwright/test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';

const GIF = Buffer.from('47494638396101000100800000000000ffffff21f904000a0000002c00000000010001000002024401002c00000000010001000002024c01003b', 'hex');
// The profile is a settings page: saving keeps the window open until it is closed.
const saveProfile = async page => { const save = page.getByRole('button', { name: 'Salvar perfil' }); await save.click(); await expect(save).toBeEnabled(); await page.locator('#close-modal').click(); };
const dataDir = mkdtempSync(join(tmpdir(), 'roda-sidebar-'));
const server = await createRoda({ dataDir }), origin = await server.listen(0);
const browser = await chromium.launch({ headless: true, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--auto-select-desktop-capture-source=Entire screen'] });
try {
  const headers = { Origin: origin, 'X-Roda-Request': '1' };
  const aContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['microphone', 'camera'] });
  const bContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['microphone', 'camera'] });
  await aContext.request.post(origin + '/api/register', { headers, data: { username: 'ana', name: 'Ana', password: 'senha-longa-teste', invite: readFileSync(join(dataDir, 'primeiro-convite.txt'), 'utf8').trim() } });
  const invite = (await (await aContext.request.post(origin + '/api/invites', { headers, data: {} })).json()).invite;
  const bia = await (await bContext.request.post(origin + '/api/register', { headers, data: { username: 'bia', name: 'Bia', password: 'senha-longa-teste', invite } })).json();
  expect((await bContext.request.put(origin + '/api/profile/photo', { headers: { ...headers, 'Content-Type': 'image/gif' }, data: GIF })).status()).toBe(200);
  await aContext.request.post(origin + '/api/dm', { headers, data: { userId: bia.id } });
  const a = await aContext.newPage(), b = await bContext.newPage(), errors = [];
  await a.clock.install();
  for (const p of [a, b]) { p.on('pageerror', e => errors.push(e.message)); await p.goto(origin); await expect(p.locator('#connection')).toHaveText('● Conectado'); }
  const person = (page, name) => page.locator('#people .person', { hasText: name });

  // Mensagens diretas com a foto e o status de quem está do outro lado.
  await expect(a.locator('#dms button img')).toHaveCount(1);
  await expect(a.locator('#dms button .status-dot')).toHaveClass(/online/);
  await expect(person(a, 'Bia').locator('.status-dot')).toHaveClass(/online/);

  // Ausente automático depois de 10 minutos sem mexer.
  await a.clock.fastForward('10:30');
  await expect(person(b, 'Ana').locator('.status-dot')).toHaveClass(/away/);
  await a.mouse.move(200, 200);
  await expect(person(b, 'Ana').locator('.status-dot')).toHaveClass(/online/);

  // Não perturbe e invisível, escolhidos no perfil.
  await b.locator('#my-profile').click();
  await expect(b.locator('#modal select[name=status] option')).toHaveText(['Online', 'Ausente', 'Não perturbe', 'Invisível']);
  await b.locator('#modal select[name=status]').selectOption('dnd'); await saveProfile(b);
  await expect(person(a, 'Bia').locator('.status-dot')).toHaveClass(/dnd/);
  await b.locator('#my-profile').click(); await b.locator('#modal select[name=status]').selectOption('invisible'); await saveProfile(b);
  await expect(person(a, 'Bia')).toHaveClass(/offline/);
  await expect(person(b, 'Bia (você)').locator('.status-dot')).toHaveClass(/invisible/);
  await b.locator('#my-profile').click(); await b.locator('#modal select[name=status]').selectOption('online'); await saveProfile(b);

  // Um clique na sala de voz já entra; quem está fora vê os assentos e o estado de cada um.
  await a.locator('#voices button').first().click();
  await expect(a.locator('#call-controls')).toBeVisible();
  // Alone in the room: the hidden joke of T·A·V.
  await expect(a.locator('#call-alone')).toHaveText('Tem algum vivo? Por enquanto só você na sala.');
  const seat = b.locator('.voice-seat', { hasText: 'Ana' });
  await expect(seat).toBeVisible();
  await a.locator('#mic-toggle').click();
  await expect(seat.getByLabel('Microfone desligado')).toBeVisible();
  await a.locator('#self-deafen').click();
  await expect(a.locator('#deafen-toggle')).toHaveAttribute('aria-pressed', 'false');
  await expect(seat.getByLabel('Áudio desligado')).toBeVisible();
  // Deafening also mutes the mic, so both icons show.
  await expect(seat.getByLabel('Microfone desligado')).toBeVisible();
  await a.locator('#self-deafen').click();
  await a.locator('#screen-toggle').click();
  await expect(seat.locator('.live-badge')).toHaveAttribute('title', /^Ana está transmitindo/);
  await a.locator('#leave-call').click();
  await expect(seat).toHaveCount(0);
  expect(errors).toEqual([]);
  console.log('PASS: barra lateral com assentos, mensagens diretas com foto, status, invisível, ausente automático e painel próprio.');
} finally { await browser.close(); await server.close(); rmSync(dataDir, { recursive: true, force: true }); }
