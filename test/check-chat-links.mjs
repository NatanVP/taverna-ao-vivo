import {desktopTestArgs,verifyDesktopGuard} from './desktop-test-args.mjs';
import {chromium,_electron as electron,expect} from '@playwright/test';
import {mkdtempSync,rmSync,mkdirSync} from 'node:fs';import {tmpdir} from 'node:os';import {join,resolve} from 'node:path';import {createRoda} from '../server/index.js';
const dir=mkdtempSync(join(tmpdir(),'tav-links-')),profile=mkdtempSync(join(tmpdir(),'tav-links-desktop-'));
const server=await createRoda({dataDir:dir,requireInvite:false}),origin=await server.listen(0);let browser,app;
try{
 let ctx,page;
 if(process.argv.includes('--desktop')){
  app=await electron.launch({executablePath:'node_modules/electron/dist/electron',args:desktopTestArgs([process.cwd(),`--user-data-dir=${profile}`]),env:{...process.env,NODE_OPTIONS:`--require=${resolve('test/desktop-network-guard.cjs')}`}});await verifyDesktopGuard(app);
  page=await app.firstWindow();await page.locator('#server').fill(origin);await page.locator('#enter').click();await expect(page.locator('#auth-form')).toBeVisible();ctx=app.context();
  await app.evaluate(({shell})=>{globalThis.external=[];shell.openExternal=async url=>{globalThis.external.push(url);};});
 }else{browser=await chromium.launch({headless:true});ctx=await browser.newContext({viewport:{width:1440,height:900}});page=await ctx.newPage();}
 const headers={Origin:origin,'X-Roda-Request':'1'};
 await ctx.request.post(origin+'/api/register',{headers,data:{username:'links',name:'Leitora',password:'senha-longa-teste'}});
 const text='Veja https://example.com/rota_(teste). E http://example.org/a?x=1&y=2, <img src=x onerror=alert(1)> javascript:alert(1) https://usuario:senha@example.net/';
 await ctx.request.post(origin+'/api/channels/geral/messages',{headers,data:{content:text}});
 await page.goto(origin);await expect(page.locator('#connection')).toHaveText('● Conectado');
 const links=page.locator('.message-text a');await expect(links).toHaveCount(2);
 await expect(links.nth(0)).toHaveText('https://example.com/rota_(teste)');await expect(links.nth(1)).toHaveText('http://example.org/a?x=1&y=2');
 for(const a of await links.all()){await expect(a).toHaveAttribute('target','_blank');await expect(a).toHaveAttribute('rel','noopener noreferrer');}
 await expect(page.locator('.message-text')).toHaveText(text);await expect(page.locator('.message-text img')).toHaveCount(0);
 expect(await links.first().evaluate(a=>a.nextSibling.textContent.startsWith('.'))).toBe(true);
 if(app){
  await links.first().click();await expect.poll(()=>app.evaluate(()=>globalThis.external)).toEqual(['https://example.com/rota_(teste)']);expect(page.url()).toBe(origin+'/');expect(app.windows().length).toBe(1);
  await page.evaluate(()=>window.open('javascript:alert(1)','_blank'));expect(await app.evaluate(()=>globalThis.external.length)).toBe(1);
 }else{mkdirSync('artifacts/revisao-recursos',{recursive:true});await page.screenshot({path:'artifacts/revisao-recursos/links-desktop.png'});await page.setViewportSize({width:390,height:844});await page.reload();await expect(page.locator('.message-text a')).toHaveCount(2);await page.screenshot({path:'artifacts/revisao-recursos/links-mobile.png'});}
 console.log('PASS: links seguros, pontuação preservada, HTML literal'+(app?', navegador externo chamado sem navegar janela Electron.':', layout desktop/celular.'));
}finally{await app?.close();await browser?.close();await server.close();rmSync(dir,{recursive:true,force:true});rmSync(profile,{recursive:true,force:true});}
