import {test} from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createRoda} from '../server/index.js';
test('Paginação usa o limite created no índice, além de isolar o canal',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'tav-query-plan-')),server=await createRoda({dataDir:dir,requireInvite:false}),origin=await server.listen(0);t.after(async()=>{await server.close();rmSync(dir,{recursive:true,force:true});});
 const headers={Origin:origin,'X-Roda-Request':'1','Content-Type':'application/json'},r=await fetch(origin+'/api/register',{method:'POST',headers,body:JSON.stringify({username:'ana',name:'Ana',password:'senha-longa-teste'})});headers.Cookie=r.headers.get('set-cookie').split(';')[0];const user=await r.json();
 const insert=server.db.prepare('INSERT INTO messages(id,channel_id,user_id,content,created) VALUES(?,?,?,?,?)');for(let i=0;i<200;i++)insert.run('plan-'+i,'geral',user.id,'Mensagem '+i,i);
 let query;const prepare=server.db.prepare.bind(server.db);server.db.prepare=sql=>{const statement=prepare(sql);if(sql.startsWith('SELECT id FROM messages WHERE channel_id='))return {all(...args){query={sql,args};return statement.all(...args);}};return statement;};
 const response=await fetch(origin+'/api/channels/geral/messages?before=150&cursor=150:1',{headers});assert.equal(response.status,200);assert.equal((await response.json()).length,100);
 const plan=prepare('EXPLAIN QUERY PLAN '+query.sql).all(...query.args).map(x=>x.detail).join('; ');
 assert.match(plan,/message_channel_time.*channel_id=\?.*created<\?/,'a página profunda deve buscar pela fronteira created, sem varrer todas as entradas mais novas do canal');assert.doesNotMatch(plan,/TEMP B-TREE/);
});
