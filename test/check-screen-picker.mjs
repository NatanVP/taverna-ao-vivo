// In-page screen picker used by the desktop app when the system did not choose already (Windows, X11).
import { chromium, expect } from '@playwright/test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';

const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
const dataDir = mkdtempSync(join(tmpdir(), 'roda-picker-'));
const server = await createRoda({ dataDir }), origin = await server.listen(0);
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const headers = { Origin: origin, 'X-Roda-Request': '1' };
  expect((await context.request.post(origin + '/api/register', { headers, data: { username: 'ana', name: 'Ana', password: 'senha-longa-teste', invite: readFileSync(join(dataDir, 'primeiro-convite.txt'), 'utf8').trim() } })).status()).toBe(201);
  await context.addInitScript(() => { window.rodaMedia = { linuxAudio: false, screenAudioMode: '', onPickSource(handler) { window.__pick = handler; } }; });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(origin); await expect(page.locator('#app')).toBeVisible();
  const sources = [
    { id: 'screen:1:0', name: 'Tela inteira', kind: 'screen', thumbnail: PIXEL },
    { id: 'window:2:0', name: 'Brave', kind: 'window', thumbnail: PIXEL },
    { id: 'window:3:0', name: 'Jogo', kind: 'window', thumbnail: null },
  ];
  const open = req => page.evaluate(req => { window.__result = window.__pick(req); }, req);
  const result = () => page.evaluate(() => window.__result);
  const dialog = page.locator('#modal');

  await open({ sources, audio: 'windows' });
  await expect(dialog).toBeVisible();
  await expect(page.locator('#modal-title')).toHaveText('Compartilhar tela');
  await expect(dialog.getByRole('tab', { name: 'Telas' })).toHaveAttribute('aria-selected', 'true');
  await expect(dialog.locator('.screen-source')).toHaveCount(1);
  await expect(dialog.locator('.screen-source img')).toHaveCount(1);
  const share = dialog.getByRole('button', { name: 'Compartilhar', exact: true });
  await expect(share).toBeDisabled();
  await dialog.getByRole('tab', { name: 'Janelas' }).click();
  await expect(dialog.locator('.screen-source')).toHaveCount(2);
  await expect(dialog.locator('.screen-source', { hasText: 'Jogo' }).locator('img')).toHaveCount(0);
  await dialog.locator('.screen-source', { hasText: 'Brave' }).click();
  await expect(dialog.locator('.screen-source', { hasText: 'Brave' })).toHaveAttribute('aria-pressed', 'true');
  const audio = dialog.getByLabel('Transmitir som dos outros programas');
  await expect(audio).not.toBeChecked();
  await audio.check();
  await share.click();
  await expect(dialog).toBeHidden();
  expect(await result()).toEqual({ id: 'window:2:0', audio: true });

  await open({ sources, audio: 'windows' });
  await dialog.locator('.screen-source').first().click();
  await share.click();
  expect(await result()).toEqual({ id: 'screen:1:0', audio: false });

  await open({ sources, audio: null });
  await expect(dialog.getByLabel('Transmitir som dos outros programas')).toHaveCount(0);
  await page.locator('#close-modal').click();
  expect(await result()).toBeNull();

  await open({ sources, audio: 'unsupported' });
  await expect(dialog).toContainText('Esta versão do Windows não transmite o som');
  await dialog.getByRole('button', { name: 'Atualizar' }).click();
  expect(await result()).toEqual({ refresh: true });
  await expect(dialog).toBeHidden();

  expect(errors).toEqual([]);
  console.log('PASS: seletor de tela com abas, miniaturas, áudio do Windows, cancelar e atualizar.');
} finally { await browser.close(); await server.close(); rmSync(dataDir, { recursive: true, force: true }); }
