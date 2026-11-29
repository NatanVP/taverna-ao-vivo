// B3: new clients use optional compound cursors and still accept old-server arrays.
import {chromium,expect} from '@playwright/test';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {DatabaseSync} from 'node:sqlite';import {createRoda} from '../server/index.js';
const dir=mkdtempSync(join(tmpdir(),'roda-history-ui-')),server=await createRoda({dataDir:dir,requireInvite:false}),origin=await server.listen(0);let browser;
try{
 browser=await chromium.launch();const ctx=await browser.newContext(),headers={Origin:origin,'X-Roda-Request':'1'};const user=await(await ctx.request.post(origin+'/api/register',{headers,data:{username:'ana',name:'Ana',password:'senha-longa-teste'}})).json();const legacy=await(await ctx.request.post(origin+'/api/channels',{headers,data:{name:'legado',kind:'text'}})).json();
 const db=new DatabaseSync(join(dir,'roda.sqlite')),stamp=Date.now()-10000,insert=db.prepare('INSERT INTO messages(id,channel_id,user_id,content,created) VALUES(?,?,?,?,?)');
 for(let i=0;i<205;i++)insert.run('tie-'+i,'geral',user.id,'empate '+i,stamp);
 for(let i=0;i<120;i++)insert.run('legacy-'+i,legacy.id,user.id,'legado '+i,stamp+i);db.close();
 const p=await ctx.newPage();await p.goto(origin);await expect(p.locator('.message')).toHaveCount(100);await p.locator('#load-older').click();await expect(p.locator('.message')).toHaveCount(200);await p.locator('#load-older').click();await expect(p.locator('.message')).toHaveCount(205);await expect(p.locator('#load-older')).toBeHidden();
 const cursors=[];await p.route(`**/api/channels/${legacy.id}/messages?*`,async r=>{cursors.push(new URL(r.request().url()).searchParams.has('cursor'));const response=await r.fetch();const data=await response.json();for(const m of data)delete m.historyCursor;await r.fulfill({response,json:data});});
 await p.locator('#channels button',{hasText:'legado'}).click();await expect(p.locator('.message')).toHaveCount(100);await p.locator('#load-older').click();await expect(p.locator('.message')).toHaveCount(120);expect(cursors).toEqual([false,false]);
 console.log('PASS: 205 mensagens empatadas sem perda e fallback para servidor sem cursor.');
}finally{await browser?.close();await server.close();rmSync(dir,{recursive:true,force:true});}
