import {desktopTestArgs,verifyDesktopGuard} from './desktop-test-args.mjs';
// Electron end to end: main process sends the source list to the page picker and honours the answer.
// getSources is replaced in the main process so no system portal opens during the test.
import { _electron as electron, expect } from '@playwright/test';
import { createRoda } from '../server/index.js';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dataDir = mkdtempSync(join(tmpdir(), 'roda-desktop-picker-')), userData = mkdtempSync(join(tmpdir(), 'roda-electron-picker-'));
const server = await createRoda({ dataDir }), origin = await server.listen(0);
let app;
try {
  app = await electron.launch({ executablePath: 'node_modules/electron/dist/electron', args: desktopTestArgs([process.cwd(), `--user-data-dir=${userData}`, '--use-fake-device-for-media-stream']) });await verifyDesktopGuard(app);
  const page = await app.firstWindow();
  await page.locator('#server').fill(origin); await page.locator('#enter').click();
  await page.locator('[name="username"]').fill('ana'); await page.locator('[name="name"]').fill('Ana');
  await page.locator('[name="password"]').fill('senha-longa-teste'); await page.locator('[name="invite"]').fill(readFileSync(join(dataDir, 'primeiro-convite.txt'), 'utf8').trim());
  await page.locator('#auth-submit').click(); await expect(page.locator('#connection')).toHaveText('● Conectado');
  await app.evaluate(({ dialog, desktopCapturer, nativeImage }) => {
    dialog.showMessageBox = async () => ({ response: 0 });
    globalThis.__requests = 0;
    const thumb = nativeImage.createFromDataURL('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=');
    desktopCapturer.getSources = async () => { globalThis.__requests++; return [{ id: 'screen:900:0', name: 'Tela A', thumbnail: thumb }, { id: 'window:901:0', name: 'Janela B', thumbnail: thumb }]; };
  });
  await page.locator('#voices button').first().click(); await expect(page.locator('#call-controls')).toBeVisible();
  const dialog = page.locator('#modal');

  await page.locator('#screen-toggle').click();
  await expect(page.locator('#modal-title')).toHaveText('Compartilhar tela');
  await expect(dialog.locator('.screen-source')).toHaveCount(1);
  await dialog.getByRole('button', { name: 'Atualizar' }).click();
  await expect(dialog.locator('.screen-source')).toHaveCount(1);
  expect(await app.evaluate(() => globalThis.__requests)).toBe(2);
  await page.locator('#close-modal').click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('#screen-toggle')).toHaveAttribute('aria-pressed', 'false');

  await page.locator('#screen-toggle').click();
  await dialog.getByRole('tab', { name: 'Janelas' }).click();
  await dialog.locator('.screen-source', { hasText: 'Janela B' }).click();
  await dialog.getByRole('button', { name: 'Compartilhar', exact: true }).click();
  await expect(dialog).toBeHidden();
  // The fake id cannot be captured: the page must recover instead of hanging.
  await expect(page.locator('#toast')).toBeVisible();
  await expect(page.locator('#screen-toggle')).toHaveAttribute('aria-pressed', 'false');
  // Wayland: the system portal already asked and returns one unnamed source. No Roda dialog at all.
  await app.evaluate(({ dialog, desktopCapturer, nativeImage }) => {
    globalThis.__titles = []; dialog.showMessageBox = async (...args) => { globalThis.__titles.push((args[1] || args[0]).title); return { response: 0 }; };
    desktopCapturer.getSources = async () => [{ id: 'screen:902:0', name: '', thumbnail: nativeImage.createEmpty() }];
  });
  await page.locator('#screen-toggle').click();
  await expect(page.locator('#toast')).toBeVisible();
  await expect(dialog).toBeHidden();
  // Only the agreed Linux question about which app's sound to send may appear, never a second screen choice.
  expect((await app.evaluate(() => globalThis.__titles)).filter(t => t !== 'Áudio da transmissão')).toEqual([]);
  console.log('PASS: app desktop envia as fontes ao seletor da página, atualiza, cancela e devolve a escolha; com uma fonte só (Wayland) não pergunta a tela de novo.');
} finally { if (app) await app.close(); await server.close(); rmSync(dataDir, { recursive: true, force: true }); rmSync(userData, { recursive: true, force: true }); }
