import {chromium,expect} from '@playwright/test';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createRoda} from '../server/index.js';
const dir=mkdtempSync(join(tmpdir(),'tav-identical-')),server=await createRoda({dataDir:dir,requireInvite:false}),origin=await server.listen(0),browser=await chromium.launch();
try{
 const ctx=await browser.newContext(),headers={Origin:origin,'X-Roda-Request':'1'},user=await(await ctx.request.post(origin+'/api/register',{headers,data:{username:'ana',name:'Ana',password:'senha-longa-teste'}})).json(),p=await ctx.newPage();await p.goto(origin);await expect(p.locator('#connection')).toHaveText('● Conectado');
 const input=p.locator('#message-input'),channel=name=>p.locator('#channels button').filter({hasText:name});
 for(const navigate of [true,false]){
  let release,seen=false;const gate=new Promise(r=>release=r);await p.route('**/api/channels/geral/messages',async r=>{if(r.request().method()==='POST'){seen=true;await gate;}await r.continue();});
  await input.fill('Rascunho igual');await input.press('Enter');await expect.poll(()=>seen).toBe(true);
  if(navigate){await channel('jogos').click();await channel('geral').click();}
  await input.fill('Edição intermediária');await input.fill('Rascunho igual');release();await expect(p.locator('#composer button[type=submit]')).toBeEnabled();
  expect(await p.evaluate(id=>localStorage.getItem('tav-draft:'+id+':geral'),user.id),'resposta antiga não remove edição nova idêntica do storage').toBe('Rascunho igual');await expect(input).toHaveValue('Rascunho igual');await p.unrouteAll({behavior:'wait'});
 }
 console.log('PASS: nova edição idêntica preservada no campo/storage com e sem navegação A→B→A.');
}finally{await browser.close();await server.close();rmSync(dir,{recursive:true,force:true});}
