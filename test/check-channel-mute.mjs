import {chromium,expect} from '@playwright/test';import {mkdtempSync,rmSync,mkdirSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createRoda} from '../server/index.js';
const dir=mkdtempSync(join(tmpdir(),'tav-mute-')),server=await createRoda({dataDir:dir,requireInvite:false}),origin=await server.listen(0),browser=await chromium.launch({headless:true});
try{
 const ctx=await browser.newContext({viewport:{width:1440,height:900}}),other=await browser.newContext(),headers={Origin:origin,'X-Roda-Request':'1'},password='senha-longa-teste';
 for(const [c,username]of [[ctx,'ana'],[other,'bia']])await c.request.post(origin+'/api/register',{headers,data:{username,name:username,password}});
 const extra=await(await ctx.request.post(origin+'/api/channels',{headers,data:{name:'avisos',kind:'text'}})).json();
 await ctx.addInitScript(()=>{window.notes=[];window.tlims=0;window.rodaDesktopNotify={show:async m=>window.notes.push(m),setUnread(){},onOpen(){}};
  window.AudioContext=class{constructor(){this.currentTime=0;this.destination={};}resume(){return Promise.resolve();}createGain(){return {gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}};}createOscillator(){window.tlims++;return {frequency:{setValueAtTime(){}},connect(){},start(){},stop(){}};}};
 });
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(origin);await expect(page.locator('#connection')).toHaveText('● Conectado');
 const channel=name=>page.locator('#channels button').filter({hasText:name});
 const menu=()=>page.getByRole('button',{name:'Opções da conversa',exact:true});
 await menu().click();await page.getByRole('button',{name:'Silenciar notificações',exact:true}).click();await channel('jogos').click();
 const post=async(id,text)=>{expect((await other.request.post(`${origin}/api/channels/${id}/messages`,{headers,data:{content:text}})).status()).toBe(201);};
 await post('geral','Silenciada 1');await expect(channel('geral').locator('.unread-count')).toHaveText('1');expect(await page.evaluate(()=>window.notes.length)).toBe(0);expect(await page.evaluate(()=>window.tlims)).toBe(0);
 await post(extra.id,'Normal 1');await expect.poll(()=>page.evaluate(()=>window.notes.length)).toBe(1);expect(await page.evaluate(()=>window.tlims)).toBe(1);
 await page.reload();await menu().click();await expect(page.getByRole('button',{name:'Reativar notificações',exact:true})).toBeVisible();await page.locator('#close-modal').click();
 // Mesmo dispositivo, outra pessoa: não herda a conversa silenciada.
 await ctx.request.post(origin+'/api/logout',{headers,data:{}});await ctx.request.post(origin+'/api/login',{headers,data:{username:'bia',password}});await page.reload();await expect(page.locator('#my-name')).toHaveText('bia');await menu().click();await expect(page.getByRole('button',{name:'Silenciar notificações',exact:true})).toBeVisible();await page.locator('#close-modal').click();
 await ctx.request.post(origin+'/api/logout',{headers,data:{}});await ctx.request.post(origin+'/api/login',{headers,data:{username:'ana',password}});await page.reload();await menu().click();await expect(page.getByRole('button',{name:'Reativar notificações',exact:true})).toBeVisible();await page.locator('#close-modal').click();
 // DND continua bloqueando alertas de conversas que não foram silenciadas.
 await channel('jogos').click();await ctx.request.patch(origin+'/api/profile',{headers,data:{name:'ana',bio:'',avatar:'🌿',status:'dnd'}});await expect(page.locator('#my-status')).toHaveText('Não perturbe');
 await post(extra.id,'DND 1');await expect(channel('avisos').locator('.unread-count')).toHaveText('2');expect(await page.evaluate(()=>window.notes.length)).toBe(0);
 await ctx.request.patch(origin+'/api/profile',{headers,data:{name:'ana',bio:'',avatar:'🌿',status:'online'}});await expect(page.locator('#my-status')).toHaveText('Online');
 await channel('geral').click();await menu().click();await page.getByRole('button',{name:'Reativar notificações',exact:true}).click();await channel('jogos').click();
 await post('geral','Normal de novo');await expect.poll(()=>page.evaluate(()=>window.notes.length)).toBe(1);
 await page.setViewportSize({width:390,height:844});await page.reload();await menu().click();await expect(page.getByRole('button',{name:'Silenciar notificações',exact:true})).toBeVisible();mkdirSync('artifacts/revisao-recursos',{recursive:true});await page.screenshot({path:'artifacts/revisao-recursos/mute-mobile.png'});
 expect(errors).toEqual([]);console.log('PASS: silenciar por conversa/usuário preserva não lidas e DND; persiste após reload e reativação volta a notificar; menu móvel acessível.');
}finally{await browser.close();await server.close();rmSync(dir,{recursive:true,force:true});}
