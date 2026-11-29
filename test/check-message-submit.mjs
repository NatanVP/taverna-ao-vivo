// B5: repeated Enter cannot submit twice or clear a later channel's draft.
import {chromium,expect} from '@playwright/test';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createRoda} from '../server/index.js';
const dir=mkdtempSync(join(tmpdir(),'roda-submit-')),server=await createRoda({dataDir:dir,requireInvite:false}),origin=await server.listen(0);let browser;
try{
 browser=await chromium.launch();const ctx=await browser.newContext(),headers={Origin:origin,'X-Roda-Request':'1'};
 await ctx.request.post(origin+'/api/register',{headers,data:{username:'ana',name:'Ana',password:'senha-longa-teste'}});await ctx.request.post(origin+'/api/channels',{headers,data:{name:'segundo',kind:'text'}});
 const p=await ctx.newPage();await p.goto(origin);await expect(p.locator('#connection')).toHaveText('● Conectado');
 let release;const gate=new Promise(r=>release=r);let requests=0;
 await p.route('**/api/channels/geral/messages',async r=>{if(r.request().method()==='POST'){requests++;await gate;}await r.continue();});
 await p.locator('#message-input').fill('duplo Enter');await p.locator('#message-input').press('Enter');await expect.poll(()=>requests).toBe(1);await p.locator('#message-input').press('Enter');release();
 await expect(p.locator('#composer button[type=submit]')).toBeEnabled();await expect(p.locator('.message-text',{hasText:'duplo Enter'})).toHaveCount(1);
 const saved=await(await ctx.request.get(origin+'/api/channels/geral/messages')).json();expect(saved.filter(m=>m.content==='duplo Enter')).toHaveLength(1);
 await p.unroute('**/api/channels/geral/messages');
 await p.route('**/api/channels/geral/messages',r=>r.request().method()==='POST'?r.fulfill({status:503,contentType:'application/json',body:'{"error":"Tente novamente"}'}):r.continue(),{times:1});
 await p.locator('#message-input').fill('nova tentativa');await p.locator('#message-input').press('Enter');await expect(p.locator('#toast')).toContainText('Tente novamente');await expect(p.locator('#composer button[type=submit]')).toBeEnabled();await p.locator('#message-input').press('Enter');await expect(p.locator('.message-text',{hasText:'nova tentativa'})).toHaveCount(1);
 let finish;const pending=new Promise(r=>finish=r);let posted=false;
 await p.route('**/api/channels/geral/messages',async r=>{if(r.request().method()==='POST'){posted=true;await pending;}await r.continue();},{times:1});
 await p.locator('#message-input').fill('rascunho igual');await p.locator('#message-input').press('Enter');await expect.poll(()=>posted).toBe(true);
 await p.locator('#channels button',{hasText:'segundo'}).click();await p.locator('#message-input').fill('rascunho igual');finish();await expect(p.locator('#composer button[type=submit]')).toBeEnabled();await expect(p.locator('#message-input')).toHaveValue('rascunho igual');
 console.log('PASS: Enter serializado, falha permite repetir, resposta antiga preserva rascunho do novo canal.');
}finally{await browser?.close();await server.close();rmSync(dir,{recursive:true,force:true});}
