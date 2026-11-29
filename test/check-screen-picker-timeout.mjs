import {desktopTestArgs,verifyDesktopGuard} from './desktop-test-args.mjs';
import {_electron as electron,expect} from '@playwright/test';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createRoda} from '../server/index.js';
const dir=mkdtempSync(join(tmpdir(),'tav-picker-timeout-')),profile=mkdtempSync(join(tmpdir(),'tav-picker-timeout-profile-')),server=await createRoda({dataDir:dir,requireInvite:false}),origin=await server.listen(0);let app;
try{
 app=await electron.launch({executablePath:'node_modules/electron/dist/electron',args:desktopTestArgs([process.cwd(),`--user-data-dir=${profile}`,'--use-fake-device-for-media-stream'])});await verifyDesktopGuard(app);
 const p=await app.firstWindow();await p.locator('#server').fill(origin);await p.locator('#enter').click();await expect(p.locator('#auth-form')).toBeVisible();await app.context().request.post(origin+'/api/register',{headers:{Origin:origin,'X-Roda-Request':'1'},data:{username:'ana',name:'Ana',password:'senha-longa-teste'}});await p.goto(origin);await expect(p.locator('#connection')).toHaveText('● Conectado');
 await app.evaluate(({dialog,desktopCapturer,nativeImage,BrowserWindow})=>{
  dialog.showMessageBox=async()=>({response:0});desktopCapturer.getSources=async()=>[{id:'screen:1:0',name:'Tela A',thumbnail:nativeImage.createEmpty()},{id:'window:2:0',name:'Janela B',thumbnail:nativeImage.createEmpty()}];
  globalThis.expirePickers=[];globalThis.pickerIds=[];const timeout=setTimeout;globalThis.setTimeout=(fn,ms,...args)=>{if(ms===120000){globalThis.expirePickers.push(()=>fn(...args));return timeout(()=>{},600000);}return timeout(fn,ms,...args);};
  const wc=BrowserWindow.getAllWindows()[0].webContents,send=wc.send.bind(wc);wc.send=(name,...args)=>{if(name==='roda:pick-source')globalThis.pickerIds.push(args[0]);return send(name,...args);};
 });
 await p.locator('#voices button').first().click();await expect(p.locator('#call-controls')).toBeVisible();
 const open=async()=>{await p.locator('#screen-toggle').click();await expect(p.locator('.screen-sources')).toBeVisible();};
 const expire=()=>app.evaluate(()=>globalThis.expirePickers.shift()());
 await open();await expire();await expect(p.locator('#modal')).toBeHidden();await expect(p.locator('#screen-toggle')).toHaveAttribute('aria-pressed','false');
 expect(await app.evaluate(({ipcMain})=>ipcMain.listenerCount('roda:pick-source-result'))).toBe(0);
 await open();await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].webContents.send('roda:pick-source-cancel',globalThis.pickerIds[0]));await expect(p.locator('#modal')).toBeVisible();await expect(p.locator('.screen-sources')).toBeVisible();await expire();await expect(p.locator('#modal')).toBeHidden();await expect(p.locator('#screen-toggle')).toHaveAttribute('aria-pressed','false');
 // Replacing the picker with settings must not let the old timeout close settings.
 await open();await p.locator('#settings-button').evaluate(b=>b.click());await expect(p.locator('#modal-title')).toHaveText('Voz e vídeo');await expire();await expect(p.locator('#modal')).toBeVisible();await expect(p.locator('#modal-title')).toHaveText('Voz e vídeo');await p.locator('#close-modal').click();await expect(p.locator('#screen-toggle')).toHaveAttribute('aria-pressed','false');
 // Old web handlers know neither requestId nor the cancel event; preload must close only their own panel.
 await p.evaluate(()=>window.rodaMedia.onPickSource(()=>new Promise(resolve=>{const d=document.querySelector('#modal'),box=document.querySelector('#modal-content'),panel=document.createElement('div');panel.className='screen-sources';panel.textContent='Seletor legado';box.replaceChildren(panel);document.querySelector('#modal-title').textContent='Compartilhar tela';d.addEventListener('close',()=>resolve(null),{once:true});d.showModal();})));
 await open();await expire();await expect(p.locator('#modal')).toBeHidden();await expect(p.locator('#screen-toggle')).toHaveAttribute('aria-pressed','false');
 // A new picker without requestId (old desktop) still has its local 120-second deadline.
 await p.evaluate(async()=>{const {openScreenPicker}=await import('/screen-picker.js'),timeout=window.setTimeout;window.setTimeout=(fn,ms,...args)=>{if(ms===120000){window.expireLegacyPicker=()=>fn(...args);return timeout(()=>{},600000);}return timeout(fn,ms,...args);};window.legacyResult=openScreenPicker({modal:()=>{const d=document.querySelector('#modal'),b=document.querySelector('#modal-content');b.replaceChildren();d.showModal();return b;},sources:[],audio:null});window.setTimeout=timeout;});
 expect(await p.evaluate(()=>typeof window.expireLegacyPicker)).toBe('function');await p.evaluate(()=>window.expireLegacyPicker());await expect(p.locator('#modal')).toBeHidden();expect(await p.evaluate(()=>window.legacyResult)).toBeNull();
 console.log('PASS: timeout fecha por id, ignora id antigo e modal substituído, limpa listener; combinações legadas cancelam sem travar.');
}finally{await app?.close();await server.close();rmSync(dir,{recursive:true,force:true});rmSync(profile,{recursive:true,force:true});}
