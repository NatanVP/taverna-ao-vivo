import {chromium,expect} from '@playwright/test';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createRoda} from '../server/index.js';
const dir=mkdtempSync(join(tmpdir(),'tav-reselect-')),server=await createRoda({dataDir:dir,requireInvite:false}),origin=await server.listen(0),browser=await chromium.launch();
try{
 const ctx=await browser.newContext(),headers={Origin:origin,'X-Roda-Request':'1'};await ctx.request.post(origin+'/api/register',{headers,data:{username:'ana',name:'Ana',password:'senha-longa-teste'}});const p=await ctx.newPage();await p.goto(origin);await expect(p.locator('#connection')).toHaveText('● Conectado');
 const input=p.locator('#message-input'),channel=name=>p.locator('#channels button').filter({hasText:name});
 for(const roundTrip of [false,true]){
  let release,seen=false;const gate=new Promise(r=>release=r),content=roundTrip?'Envio A B A':'Envio no mesmo canal';await p.route('**/api/channels/geral/messages',async r=>{if(r.request().method()==='POST'){seen=true;await gate;}await r.continue();});
  await input.fill(content);await input.press('Enter');await expect.poll(()=>seen).toBe(true);if(roundTrip)await channel('jogos').click();await channel('geral').click();release();await expect(p.locator('#composer button[type=submit]')).toBeEnabled();await expect(input).toHaveValue('');
  await input.press('Enter');expect(server.db.prepare('SELECT COUNT(*) AS n FROM messages WHERE content=?').get(content).n).toBe(1);await p.unrouteAll({behavior:'wait'});await p.reload();await expect(input).toHaveValue('');
 }
 console.log('PASS: resseleção e A→B→A sem edição limpam envio confirmado, sem duplicação ou rascunho recriado.');
}finally{await browser.close();await server.close();rmSync(dir,{recursive:true,force:true});}
