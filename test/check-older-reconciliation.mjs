import {chromium,expect} from '@playwright/test';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createRoda} from '../server/index.js';
const dir=mkdtempSync(join(tmpdir(),'tav-older-events-')),server=await createRoda({dataDir:dir,requireInvite:false}),origin=await server.listen(0),browser=await chromium.launch();
try{
 const ctx=await browser.newContext(),headers={Origin:origin,'X-Roda-Request':'1'},user=await(await ctx.request.post(origin+'/api/register',{headers,data:{username:'ana',name:'Ana',password:'senha-longa-teste'}})).json();
 const ins=server.db.prepare('INSERT INTO messages(id,channel_id,user_id,content,created) VALUES(?,?,?,?,?)'),stamp=Date.now()-10000;for(let i=0;i<120;i++)ins.run('older-'+i,'geral',user.id,'Mensagem '+i,stamp+i);
 const p=await ctx.newPage();await p.goto(origin);await expect(p.locator('.message')).toHaveCount(100);
 for(const navigate of [false,true]){
  let release,snapshot;const gate=new Promise(r=>release=r);await p.route('**/api/channels/geral/messages?before=*',async route=>{const response=await route.fetch();snapshot=await response.json();await gate;await route.fulfill({response,json:snapshot});});
  await p.locator('#load-older').evaluate(b=>{window.olderTask=b.onclick(new Event('click'));});await expect.poll(()=>!!snapshot).toBe(true);
  if(navigate){await p.locator('#channels button').filter({hasText:'jogos'}).click();await p.locator('#channels button').filter({hasText:'geral'}).click();}
  else{
   await ctx.request.delete(origin+'/api/messages/'+snapshot[0].id,{headers});await ctx.request.patch(origin+'/api/messages/'+snapshot[1].id,{headers,data:{content:'Editada durante carregamento'}});
   await ctx.request.post(origin+'/api/channels/geral/messages',{headers,data:{content:'Barreira depois dos eventos'}});await expect(p.locator('.message-text',{hasText:'Barreira depois dos eventos'})).toBeVisible();
  }
  release();await p.evaluate(()=>window.olderTask);
  if(navigate)await expect(p.locator('.message')).toHaveCount(100);
  else{await expect(p.locator(`.message[data-id="${snapshot[0].id}"]`)).toHaveCount(0);await expect(p.locator(`.message[data-id="${snapshot[1].id}"] .message-text`)).toHaveText('Editada durante carregamento');}
  await p.unrouteAll({behavior:'wait'});await p.reload();await expect(p.locator('.message')).toHaveCount(100);
 }
 console.log('PASS: página anterior reconcilia exclusão/edição e descarta resposta obsoleta após A→B→A.');
}finally{await browser.close();await server.close();rmSync(dir,{recursive:true,force:true});}
