import {desktopTestArgs,verifyDesktopGuard} from './desktop-test-args.mjs';
import { _electron as electron, expect } from '@playwright/test';
import { createRoda } from '../server/index.js';
import { mkdtempSync,readFileSync,rmSync,mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const dataDir=mkdtempSync(join(tmpdir(),'roda-desktop-test-'));const userData=mkdtempSync(join(tmpdir(),'roda-electron-test-'));
const server=await createRoda({dataDir});const origin=await server.listen(0);let app;
try{
  app=await electron.launch({executablePath:process.env.RODA_TEST_PACKAGED ? 'dist/Roda-linux-x64/Roda' : 'node_modules/electron/dist/electron',args:desktopTestArgs([...(process.env.RODA_TEST_PACKAGED ? [] : [process.cwd()]),`--user-data-dir=${userData}`,'--use-fake-device-for-media-stream'])});await verifyDesktopGuard(app);
  const page=await app.firstWindow();await expect(page.locator('#server')).toBeVisible();await page.locator('#server').fill(origin);await page.locator('#enter').click();await expect(page.locator('#auth-form')).toBeVisible();
  await page.locator('[name="username"]').fill('desktop_teste');await page.locator('[name="name"]').fill('Desktop · teste');await page.locator('[name="password"]').fill('Uma senha desktop bem longa!');await page.locator('[name="invite"]').fill(readFileSync(join(dataDir,'primeiro-convite.txt'),'utf8').trim());await page.locator('#auth-submit').click();await expect(page.locator('#app')).toBeVisible();await expect(page.locator('#connection')).toHaveText('● Conectado');
  const isolation=await app.evaluate(({BrowserWindow})=>{const p=BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences();return {sandbox:p.sandbox,contextIsolation:p.contextIsolation,nodeIntegration:p.nodeIntegration,webSecurity:p.webSecurity};});
  expect(isolation).toEqual({sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true});expect(await page.evaluate(()=>typeof window.require)).toBe('undefined');expect(await page.evaluate(()=>typeof window.rodaDesktop)).toBe('undefined');
  await app.evaluate(({dialog})=>{globalThis.__permissionDialogs=0;dialog.showMessageBox=async()=>{globalThis.__permissionDialogs++;return {response:0};};});
  await page.locator('#voices button').first().click();await expect(page.locator('#call-controls')).toBeVisible();await expect(page.locator('#mic-toggle')).toHaveAttribute('aria-pressed','true');expect(await app.evaluate(()=>globalThis.__permissionDialogs)).toBe(1);
  await page.locator('#camera-toggle').click();await expect(page.locator('#videos video')).toHaveCount(1);await page.locator('#leave-call').click();
  mkdirSync('artifacts',{recursive:true});await page.screenshot({path:'artifacts/05-desktop-linux.png'});console.log('Desktop Linux: conectar, cadastrar, sessão WebSocket, isolamento, consentimento de mídia e captura sintética confirmados.',isolation);
}finally{if(app)await app.close();await server.close();rmSync(dataDir,{recursive:true,force:true});rmSync(userData,{recursive:true,force:true});}
