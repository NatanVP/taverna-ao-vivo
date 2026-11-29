import {test} from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {DatabaseSync} from 'node:sqlite';import {createRoda} from '../server/index.js';
test('Histórico: cursor composto percorre empates, sobrevive à exclusão e mantém before legado',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'roda-history-')),server=await createRoda({dataDir:dir,requireInvite:false}),origin=await server.listen(0);t.after(async()=>{await server.close();rmSync(dir,{recursive:true,force:true});});
 let cookie='';const req=async(path,method='GET',data)=>{const r=await fetch(origin+'/api'+path,{method,headers:{Origin:origin,'X-Roda-Request':'1',Cookie:cookie,'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data)});return {status:r.status,body:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};};
 const a=await req('/register','POST',{username:'ana',name:'Ana',password:'senha-longa-teste'});cookie=a.cookie;
 const db=new DatabaseSync(join(dir,'roda.sqlite')),stamp=Date.now()-10000,insert=db.prepare('INSERT INTO messages(id,channel_id,user_id,content,created) VALUES(?,?,?,?,?)');
 for(let i=0;i<205;i++)insert.run('tie-'+i,'geral',a.body.id,'empate '+i,stamp);
 for(let i=0;i<3;i++)insert.run('old-'+i,'geral',a.body.id,'antiga '+i,stamp-1);
 const first=(await req('/channels/geral/messages')).body;assert.equal(first.length,100);assert.equal(typeof first[0].historyCursor,'string','servidor fornece cursor opcional para desempatar created');
 const cursor=first[0].historyCursor;
 // Removing the anchor must not destroy the boundary carried by the cursor.
 assert.equal((await req('/messages/'+first[0].id,'DELETE')).status,200);
 const pages=[first];let page=first;
 while(page.length===100){const m=page[0];const result=await req('/channels/geral/messages?before='+m.created+'&cursor='+encodeURIComponent(m.historyCursor));assert.equal(result.status,200);page=result.body;pages.push(page);assert.ok(pages.length<5);}
 const ids=pages.flat().map(m=>m.id);assert.equal(ids.length,208);assert.equal(new Set(ids).size,208);assert.equal(pages.at(-1)[0].id,'old-0');
 assert.equal((await req('/channels/geral/messages?before='+stamp)).body.length,3,'cliente antigo continua usando before');
 assert.equal((await req('/channels/geral/messages?cursor='+encodeURIComponent(cursor))).body.length,100);
 for(const value of ['inválido','1:0','9007199254740992:1','1:-2'])assert.equal((await req('/channels/geral/messages?cursor='+encodeURIComponent(value))).status,400);
 // The cursor contains no authority: even a valid one cannot read an inaccessible DM.
 const dm='dm-privada';db.prepare('INSERT INTO channels VALUES(?,?,?,?)').run(dm,'Privada','dm','[]');
 assert.equal((await req('/channels/'+dm+'/messages?cursor='+encodeURIComponent(cursor))).status,404);db.close();
});
