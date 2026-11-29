// B6: leaving a conversation invalidates its pending attachment, including A→B→A.
import {chromium,expect} from '@playwright/test';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createRoda} from '../server/index.js';
const dir=mkdtempSync(join(tmpdir(),'roda-upload-nav-')),server=await createRoda({dataDir:dir,requireInvite:false}),origin=await server.listen(0);let browser;
try{
 browser=await chromium.launch();const ctx=await browser.newContext(),headers={Origin:origin,'X-Roda-Request':'1'};await ctx.request.post(origin+'/api/register',{headers,data:{username:'ana',name:'Ana',password:'senha-longa-teste'}});await ctx.request.post(origin+'/api/channels',{headers,data:{name:'segundo',kind:'text'}});
 const p=await ctx.newPage();await p.addInitScript(()=>{window.uploadsDone=0;const f=fetch;window.fetch=async(...a)=>{const r=await f(...a);if(String(a[0]).endsWith('/files')){await r.clone().json();window.uploadsDone++;}return r;};});await p.goto(origin);await expect(p.locator('#connection')).toHaveText('● Conectado');
 const file=name=>({name,mimeType:'text/plain',buffer:Buffer.from(name)});let release,started;const gate=new Promise(r=>release=r),seen=new Promise(r=>started=r);
 await p.route('**/api/channels/geral/files',async r=>{const response=await r.fetch();started();await gate;await r.fulfill({response});},{times:1});
 await p.locator('#file-input').setInputFiles(file('antigo.txt'));await seen;await p.locator('#channels button',{hasText:'segundo'}).click();
 await p.locator('#message-input').fill('conversa livre');await p.locator('#message-input').press('Enter');const blocked=await p.locator('#toast').textContent();
 await p.locator('#channels button',{hasText:'geral'}).click();release();await expect.poll(()=>p.evaluate(()=>window.uploadsDone)).toBe(1);await p.evaluate(async()=>{await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});await expect(p.locator('#attachment-preview')).toBeHidden();
 await p.locator('#file-input').setInputFiles(file('novo.txt'));await expect(p.locator('#attachment-preview')).toContainText('novo.txt');await p.locator('#message-input').fill('somente novo');await p.locator('#message-input').press('Enter');await expect(p.locator('.message',{hasText:'somente novo'})).toContainText('novo.txt');
 expect(blocked).not.toContain('Aguarde o envio');console.log('PASS: upload descartado ao navegar, nova conversa desbloqueada e novo anexo preservado.');
}finally{await browser?.close();await server.close();rmSync(dir,{recursive:true,force:true});}
