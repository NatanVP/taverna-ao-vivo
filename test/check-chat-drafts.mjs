import {chromium,expect} from '@playwright/test';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createRoda} from '../server/index.js';
const dir=mkdtempSync(join(tmpdir(),'tav-drafts-')),server=await createRoda({dataDir:dir,requireInvite:false}),origin=await server.listen(0),browser=await chromium.launch({headless:true});
try{
 const ctx=await browser.newContext({viewport:{width:1440,height:900}}),headers={Origin:origin,'X-Roda-Request':'1'},password='senha-longa-teste';
 await ctx.request.post(origin+'/api/register',{headers,data:{username:'ana',name:'Ana',password}});
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(origin);await expect(page.locator('#connection')).toHaveText('● Conectado');
 const input=page.locator('#message-input'),channel=name=>page.locator('#channels button').filter({hasText:name});
 await input.fill('Ana no geral');await channel('jogos').click();await expect(input).toHaveValue('');
 await input.fill('Ana nos jogos');await channel('geral').click();await expect(input).toHaveValue('Ana no geral');await page.reload();await expect(input).toHaveValue('Ana no geral');
 // Resposta lenta não apaga texto digitado depois do envio.
 let release,seen=false;const gate=new Promise(r=>release=r);
 await page.route('**/api/channels/geral/messages',async route=>{if(route.request().method()==='POST'){seen=true;await gate;}await route.continue();});
 await input.fill('Mensagem enviada');await input.press('Enter');await expect.poll(()=>seen).toBe(true);await input.fill('Rascunho mais novo');release();
 await expect(page.locator('.message-text',{hasText:'Mensagem enviada'})).toBeVisible();await expect(input).toHaveValue('Rascunho mais novo');await page.reload();await expect(input).toHaveValue('Rascunho mais novo');await page.unrouteAll({behavior:'wait'});
 // Texto igual em outra conversa não é o texto que acabou de ser enviado.
 let release2,seen2=false;const gate2=new Promise(r=>release2=r);
 await page.route('**/api/channels/geral/messages',async route=>{if(route.request().method()==='POST'){seen2=true;await gate2;}await route.continue();});
 await input.fill('Texto igual');await input.press('Enter');await expect.poll(()=>seen2).toBe(true);await channel('jogos').click();await input.fill('Texto igual');
 const response=page.waitForResponse(r=>r.url()===origin+'/api/channels/geral/messages'&&r.request().method()==='POST');release2();await response;
 await expect(page.locator('#composer button[type="submit"]')).toBeEnabled();await expect(input).toHaveValue('Texto igual');await channel('geral').click();await expect(input).toHaveValue('');await channel('jogos').click();await expect(input).toHaveValue('Texto igual');
 await page.unrouteAll({behavior:'wait'});
 // Logout conserva o rascunho, mas outra conta no mesmo storage não o vê.
 await page.locator('#settings-button').click();await page.getByRole('button',{name:'Sair da conta',exact:true}).click();await expect(page.locator('#auth')).toBeVisible();
 await ctx.request.post(origin+'/api/register',{headers,data:{username:'bia',name:'Bia',password}});await page.reload();await expect(page.locator('#connection')).toHaveText('● Conectado');await expect(input).toHaveValue('');
 await input.fill('Bia no geral');await ctx.request.post(origin+'/api/logout',{headers,data:{}});await ctx.request.post(origin+'/api/login',{headers,data:{username:'ana',password}});await page.reload();await channel('jogos').click();await expect(input).toHaveValue('Texto igual');
 expect(errors).toEqual([]);console.log('PASS: rascunhos por conversa/usuário, reload/logout e envio lento sem apagar texto novo ou de outro canal.');
}finally{await browser.close();await server.close();rmSync(dir,{recursive:true,force:true});}
