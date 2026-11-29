// DM call ringing in the browser: incoming card, decline, accept and no-answer feedback.
import { chromium, expect } from '@playwright/test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';

const dataDir = mkdtempSync(join(tmpdir(), 'roda-dm-ring-'));
const server = await createRoda({ dataDir, ringMs: 2500 }), origin = await server.listen(0);
const browser = await chromium.launch({ headless: true, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
try {
  const headers = { Origin: origin, 'X-Roda-Request': '1' };
  const aContext = await browser.newContext({ permissions: ['microphone', 'camera'] }), bContext = await browser.newContext({ permissions: ['microphone', 'camera'] });
  const register = (c, username, invite) => c.request.post(origin + '/api/register', { headers, data: { username, name: username, password: 'senha-longa-teste', invite } });
  expect((await register(aContext, 'ana', readFileSync(join(dataDir, 'primeiro-convite.txt'), 'utf8').trim())).status()).toBe(201);
  const invite = (await (await aContext.request.post(origin + '/api/invites', { headers, data: {} })).json()).invite;
  const bia = await (await register(bContext, 'bia', invite)).json();
  await aContext.request.post(origin + '/api/dm', { headers, data: { userId: bia.id } });
  const a = await aContext.newPage(), b = await bContext.newPage(), errors = [];
  for (const p of [a, b]) { p.on('pageerror', e => errors.push(e.message)); await p.goto(origin); await expect(p.locator('#connection')).toHaveText('● Conectado'); }
  const incoming = b.locator('#incoming-call');
  const call = async () => { await a.locator('#dms button').first().click(); await a.locator('#join-call').click(); await expect(a.locator('#call-controls')).toBeVisible(); };

  await call();
  await expect(incoming).toBeVisible();
  await expect(incoming).toContainText('ana');
  await incoming.getByRole('button', { name: 'Recusar' }).click();
  await expect(incoming).toBeHidden();
  await expect(a.locator('#toast')).toContainText('bia recusou');
  await expect(a.locator('#call-controls')).toBeVisible();

  await a.locator('#leave-call').click(); await call();
  await expect(incoming).toBeVisible();
  await incoming.getByRole('button', { name: 'Atender' }).click();
  await expect(incoming).toBeHidden();
  await expect(b.locator('#call-controls')).toBeVisible();
  await expect(b.locator('#channel-title')).toHaveText('ana');

  await b.locator('#leave-call').click(); await a.locator('#leave-call').click(); await call();
  await expect(incoming).toBeVisible();
  await expect(a.locator('#toast')).toContainText('bia não atendeu', { timeout: 6000 });
  await expect(incoming).toBeHidden();
  expect(errors).toEqual([]);
  console.log('PASS: toque em DM com recusar, atender e não atendeu.');
} finally { await browser.close(); await server.close(); rmSync(dataDir, { recursive: true, force: true }); }
