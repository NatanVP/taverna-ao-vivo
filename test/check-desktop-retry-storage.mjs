import {desktopTestArgs,verifyDesktopGuard} from './desktop-test-args.mjs';
// The actual main must preserve retry intent when the failed launcher is destroyed.
import {_electron as electron,expect} from '@playwright/test';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join,resolve} from 'node:path';import {createRoda} from '../server/index.js';
const dir=mkdtempSync(join(tmpdir(),'tav-retry-')),profile=mkdtempSync(join(tmpdir(),'tav-retry-profile-')),server=await createRoda({dataDir:dir,requireInvite:false}),origin=await server.listen(0);let app;
try{
 app=await electron.launch({executablePath:'node_modules/electron/dist/electron',args:desktopTestArgs([process.cwd(),`--user-data-dir=${profile}`]),env:{...process.env,NODE_OPTIONS:`--require=${resolve('test/desktop-network-guard.cjs')}`}});await verifyDesktopGuard(app);const p=await app.firstWindow();
 await app.context().addInitScript(()=>{Object.defineProperty(window,'sessionStorage',{get(){throw new Error('Storage indisponível');}});});await p.reload();await expect(p.locator('#server')).toBeVisible();
 await app.evaluate(({BrowserWindow})=>{const win=BrowserWindow.getAllWindows()[0],load=win.loadURL.bind(win);globalThis.attempts=[];win.loadURL=async(...args)=>{globalThis.attempts.push(args[0]);if(globalThis.attempts.length===1)throw new Error('Falha transitória simulada');return load(...args);};});
 await p.locator('#server').fill(origin);await p.locator('#enter').click();await expect.poll(()=>p.url()).toContain('failed=1');await expect(p.locator('#server')).toHaveValue(origin);
 await expect(p.locator('#auth-form')).toBeVisible({timeout:10000});expect(await app.evaluate(()=>globalThis.attempts)).toEqual([origin,origin]);
 console.log('PASS: main conserva URL entre reloads, mesmo sem sessionStorage; segunda tentativa abre servidor temporário.');
}finally{await app?.close();await server.close();rmSync(dir,{recursive:true,force:true});rmSync(profile,{recursive:true,force:true});}
