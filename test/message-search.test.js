import {test} from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {DatabaseSync} from 'node:sqlite';import {createRoda} from '../server/index.js';
test('Busca: caixa Unicode é consistente antes do limite e da paginação, sem remover acentos',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'roda-search-')),server=await createRoda({dataDir:dir,requireInvite:false}),origin=await server.listen(0);t.after(async()=>{await server.close();rmSync(dir,{recursive:true,force:true});});
 const headers={Origin:origin,'X-Roda-Request':'1','Content-Type':'application/json'};const r=await fetch(origin+'/api/register',{method:'POST',headers,body:JSON.stringify({username:'ana',name:'Ana',password:'senha-longa-teste'})});const user=await r.json();headers.Cookie=r.headers.get('set-cookie').split(';')[0];
 const db=new DatabaseSync(join(dir,'roda.sqlite'));t.after(()=>db.close());const insert=db.prepare('INSERT INTO messages(id,channel_id,user_id,content,created) VALUES(?,?,?,?,?)'),stamp=Date.now()-10000;
 const fixtures=[['arvore','ÁRVORE na praça'],['acao','ação'],['ascii','HELLO'],['grego','ΩΜΕΓΑ'],['turco','İSTANBUL']];
 for(const [id,text] of fixtures)insert.run(id,'geral',user.id,text,stamp);
 for(let i=0;i<105;i++)insert.run('pagina-'+i,'geral',user.id,'ÁRVORE repetida '+i,stamp+1);
 for(let i=0;i<110;i++)insert.run('ruido-'+i,'geral',user.id,'sem correspondência '+i,stamp+2);
 const search=async(q,tail='')=>{const r=await fetch(origin+'/api/channels/geral/messages?q='+encodeURIComponent(q)+tail,{headers});assert.equal(r.status,200);return r.json();};
 const lower=await search('árvore'),upper=await search('ÁRVORE');assert.equal(lower.length,100,'Unicode deve filtrar antes do LIMIT, mesmo com 110 mensagens recentes sem correspondência');assert.deepEqual(lower.map(m=>m.id),upper.map(m=>m.id));
 const older=await search('árvore','&cursor='+encodeURIComponent(lower[0].historyCursor));assert.equal(older.length,6);assert.equal(new Set([...lower,...older].map(m=>m.id)).size,106);
 for(const [q,id] of [['AÇÃO','acao'],['hello','ascii'],['ωμεγα','grego'],['i\u0307stanbul','turco']])assert.deepEqual((await search(q)).map(m=>m.id),[id]);
 assert.equal((await search('arvore')).length,0,'caixa não significa remover acentos');
 assert.deepEqual((await search("' OR 1=1 --")).map(m=>m.id),[],'consulta continua parametrizada');
});
