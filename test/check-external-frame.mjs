import {desktopTestArgs,verifyDesktopGuard} from './desktop-test-args.mjs';
// Only clicks from the trusted top document can reach the system browser.
import {_electron as electron,expect} from '@playwright/test';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {resolve,join} from 'node:path';import {createRoda} from '../server/index.js';
const dir=mkdtempSync(join(tmpdir(),'tav-frame-')),profile=mkdtempSync(join(tmpdir(),'tav-frame-profile-')),server=await createRoda({dataDir:dir,requireInvite:false}),origin=await server.listen(0);let app;
try{
 app=await electron.launch({executablePath:'node_modules/electron/dist/electron',args:desktopTestArgs([process.cwd(),`--user-data-dir=${profile}`]),env:{...process.env,NODE_OPTIONS:`--require=${resolve('test/desktop-network-guard.cjs')}`}});await verifyDesktopGuard(app);
 expect(await app.evaluate(()=>globalThis.__rodaTestGuard)).toBe(true);const p=await app.firstWindow();await p.locator('#server').fill(origin);await p.locator('#enter').click();await expect(p.locator('#auth-form')).toBeVisible();
 await app.evaluate(({shell})=>{globalThis.opened=[];shell.openExternal=async url=>globalThis.opened.push(url);});
 const ctx=app.context(),headers={Origin:origin,'X-Roda-Request':'1'};await ctx.request.post(origin+'/api/register',{headers,data:{username:'ana',name:'Ana',password:'senha-longa-teste'}});await p.goto(origin);await expect(p.locator('#connection')).toHaveText('● Conectado');
 await ctx.route('https://www.youtube.com/embed/review',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:'<!doctype html><script>window.open("https://example.org/sem-gesto", "_blank")</script><a href="https://example.org/do-frame" target="_blank">Prévia de terceiro</a>'}));
 await p.evaluate(()=>{const f=document.createElement('iframe');f.src='https://www.youtube.com/embed/review';f.id='review-frame';document.body.append(f);});
 await p.locator('#review-frame').evaluate(f=>{f.style.cssText='position:fixed;right:0;top:0;width:250px;height:180px;z-index:9999;display:block';});const frame=p.frameLocator('#review-frame');await expect(frame.getByRole('link',{name:'Prévia de terceiro'})).toBeVisible();await frame.getByRole('link',{name:'Prévia de terceiro'}).click();
 expect(await app.evaluate(()=>globalThis.opened)).toEqual([]);
 // Main-document programmatic popup is also denied, regardless of protocol.
 await p.evaluate(()=>{window.open('https://example.org/popup');window.open('javascript:alert(1)');});expect(await app.evaluate(()=>globalThis.opened)).toEqual([]);
 await ctx.request.post(origin+'/api/channels/geral/messages',{headers,data:{content:'https://example.org/clique'}});const link=p.locator('.message-text a');await expect(link).toBeVisible();await link.click();await expect.poll(()=>app.evaluate(()=>globalThis.opened)).toEqual(['https://example.org/clique']);
 expect(p.url()).toBe(origin+'/');expect(app.windows().length).toBe(1);await expect(frame.getByRole('link')).toBeVisible();
 console.log('PASS: subframe e popups negados; clique do frame principal abre link seguro; prévia externa permanece disponível.');
}finally{await app?.close();await server.close();rmSync(dir,{recursive:true,force:true});rmSync(profile,{recursive:true,force:true});}
