// Diagnostic only: no latency assertion; the route's actual SQL/args are measured before and after M2.
import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {performance} from 'node:perf_hooks';import {createRoda} from '../server/index.js';
const dir=mkdtempSync(join(tmpdir(),'tav-bench-history-')),server=await createRoda({dataDir:dir,requireInvite:false}),origin=await server.listen(0);
try{
 const headers={Origin:origin,'X-Roda-Request':'1','Content-Type':'application/json'},r=await fetch(origin+'/api/register',{method:'POST',headers,body:JSON.stringify({username:'benchmark',name:'Benchmark',password:'senha-sintetica-forte'})});headers.Cookie=r.headers.get('set-cookie').split(';')[0];const user=await r.json();
 const insert=server.db.prepare('INSERT INTO messages(id,channel_id,user_id,content,created) VALUES(?,?,?,?,?)');server.db.exec('BEGIN');for(let i=0;i<50000;i++)insert.run('bench-'+i,'geral',user.id,'ÁRVORE '+ 'x'.repeat(120),i);server.db.exec('COMMIT');
 let query;const prepare=server.db.prepare.bind(server.db);server.db.prepare=sql=>{const statement=prepare(sql);if(sql.startsWith('SELECT id FROM messages WHERE channel_id='))return {all(...args){query={sql,args};return statement.all(...args);}};return statement;};
 const response=await fetch(origin+'/api/channels/geral/messages?before=500',{headers});if(!response.ok)throw Error('Falha na consulta sintética');await response.json();
 const plan=prepare('EXPLAIN QUERY PLAN '+query.sql).all(...query.args).map(x=>x.detail).join('; '),statement=prepare(query.sql),times=[];let rows;
 for(let i=0;i<13;i++){const t=performance.now();rows=statement.all(...query.args);if(i>=3)times.push(performance.now()-t);}times.sort((a,b)=>a-b);
 console.log('Plano real:',plan);console.log('50000 registros, before=500, resultados='+rows.length+', mediana_ms='+times[5].toFixed(3));
}finally{await server.close();rmSync(dir,{recursive:true,force:true});}
