import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { createRoda } from '../server/index.js';

test('Contas, privacidade, mensagens, arquivos, sessões e sinalização', async t => {
  const dir=mkdtempSync(join(tmpdir(),'roda-test-'));let server=await createRoda({dataDir:dir});let origin=await server.listen(0);const sockets=[];
  t.after(async()=>{for(const ws of sockets)ws.terminate();await server.close();rmSync(dir,{recursive:true,force:true});});
  async function req(path,method='GET',body,cookie='',extra={}) {
    const headers={Origin:origin,'X-Roda-Request':'1',Cookie:cookie,...extra};
    if(body!==undefined)headers['Content-Type']='application/json';
    const r=await fetch(origin+'/api'+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
    return {status:r.status,body:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0],headers:r.headers};
  }
  const code=readFileSync(join(dir,'primeiro-convite.txt'),'utf8').trim();
  const account=(username,invite)=>({username,name:username,password:'Uma senha de teste bem longa!',invite});
  const a=await req('/register','POST',account('alice',code));assert.equal(a.status,201);assert.equal(a.body.role,'admin');assert.match(a.headers.get('set-cookie'),/HttpOnly/);assert.match(a.headers.get('set-cookie'),/SameSite=Strict/);
  assert.equal((await req('/register','POST',account('extra',code))).status,403,'convite não é reutilizável');
  const inviteB=await req('/invites','POST',{},a.cookie);const b=await req('/register','POST',account('bob',inviteB.body.invite));assert.equal(b.status,201);
  const inviteC=await req('/invites','POST',{},a.cookie);const c=await req('/register','POST',account('carol',inviteC.body.invite));assert.equal(c.status,201);
  assert.equal((await req('/users')).status,401,'lista exige autenticação');
  assert.equal((await req('/invites','POST',{},b.cookie)).status,403,'membro não gera convite');
  assert.equal((await req('/channels','POST',{name:'Invadido'},b.cookie)).status,403);
  assert.equal((await req('/profile','PATCH',{name:'Alice',avatar:'🌿',bio:'Oi',status:'online'},a.cookie,{Origin:'https://evil.example'})).status,403,'CSRF bloqueado');
  assert.equal((await req('/profile','PATCH',{name:'Alice',avatar:'🌿',bio:'Oi',status:'online'},a.cookie,{'X-Roda-Request':'0'})).status,403);
  const profile=await req('/profile','PATCH',{name:'Alice',avatar:'🌿',bio:'Minha bio',status:'online'},a.cookie);assert.equal(profile.body.bio,'Minha bio');
  const text='<img src=x onerror=alert(1)> Olá galera';
  const m=await req('/channels/geral/messages','POST',{content:text},a.cookie);assert.equal(m.status,201);assert.equal(m.body.content,text);
  assert.equal((await req(`/messages/${m.body.id}`,'PATCH',{content:'forjado'},b.cookie)).status,403,'edição alheia negada');
  assert.equal((await req(`/messages/${m.body.id}`,'DELETE',undefined,b.cookie)).status,403);
  assert.equal((await req(`/messages/${m.body.id}`,'PATCH',{content:'editado'},a.cookie)).body.content,'editado');
  assert.equal((await req(`/messages/${m.body.id}/reactions`,'POST',{emoji:'🔥'},b.cookie)).body.reactions.length,1);
  assert.equal((await req(`/messages/${m.body.id}/reactions`,'POST',{emoji:'🔥'},b.cookie)).body.reactions.length,0);
  const dm=await req('/dm','POST',{userId:b.body.id},a.cookie);
  assert.equal((await req(`/channels/${dm.body.id}/messages`,'POST',{content:'Privado'},a.cookie)).status,201);
  assert.equal((await req(`/channels/${dm.body.id}/messages`,'GET',undefined,c.cookie)).status,404,'terceiro não lê DM');
  assert.equal((await req(`/channels/${dm.body.id}/messages`,'POST',{content:'intruso'},c.cookie)).status,404);
  assert.ok(!(await req('/channels','GET',undefined,c.cookie)).body.some(x=>x.id===dm.body.id));
  const upload=await fetch(origin+`/api/channels/${dm.body.id}/files`,{method:'POST',headers:{Origin:origin,'X-Roda-Request':'1',Cookie:a.cookie,'Content-Type':'application/octet-stream','X-File-Name':encodeURIComponent('teste.html')},body:'<script>alert(1)</script>'});const file=await upload.json();assert.equal(upload.status,201);
  const download=await fetch(origin+`/api/files/${file.id}`,{headers:{Cookie:b.cookie}});assert.equal(download.status,200);assert.match(download.headers.get('Content-Disposition'),/attachment/);assert.equal(download.headers.get('X-Content-Type-Options'),'nosniff');
  assert.equal((await req(`/files/${file.id}`,'GET',undefined,c.cookie)).status,404);
  assert.equal((await req('/channels/geral/messages','POST',{attachment:file.id},a.cookie)).status,400,'anexo de DM não vaza para canal');
  assert.equal((await req('/channels/geral/messages?q=editado','GET',undefined,b.cookie)).body.length,1);
  async function socket(cookie,customOrigin=origin){const ws=new WebSocket(origin.replace('http','ws')+'/ws',{headers:{Cookie:cookie,Origin:customOrigin}});sockets.push(ws);ws.queue=[];ws.on('message',raw=>ws.queue.push(JSON.parse(raw)));await new Promise((resolve,reject)=>{ws.once('open',resolve);ws.once('error',reject);});return ws;}
  async function wait(ws,type){const start=Date.now();while(Date.now()-start<3000){const i=ws.queue.findIndex(x=>x.type===type);if(i>=0)return ws.queue.splice(i,1)[0];await new Promise(r=>setTimeout(r,10));}throw Error('Esperando '+type);}
  const wa=await socket(a.cookie),wb=await socket(b.cookie),wc=await socket(c.cookie);const pa=await wait(wa,'welcome'),pb=await wait(wb,'welcome'),pc=await wait(wc,'welcome');
  wa.send(JSON.stringify({type:'join',room:dm.body.id}));await wait(wa,'joined');wb.send(JSON.stringify({type:'join',room:dm.body.id}));await wait(wb,'joined');
  wc.send(JSON.stringify({type:'join',room:dm.body.id}));assert.equal((await wait(wc,'error')).error,'Canal não encontrado.');
  wa.send(JSON.stringify({type:'signal',to:pb.peerId,signal:{candidate:{candidate:'test'}}}));assert.equal((await wait(wb,'signal')).from,pa.peerId);
  wc.send(JSON.stringify({type:'signal',to:pb.peerId,signal:{candidate:{candidate:'intrusion'}}}));assert.equal((await wait(wc,'error')).error,'Participante fora da sala.');
  await assert.rejects(socket(a.cookie,'https://evil.example'),/403/,'WebSocket verifica origem');
  await req('/logout','POST',{},b.cookie);assert.equal((await req('/me','GET',undefined,b.cookie)).status,401,'logout revoga sessão');
  await req(`/users/${c.body.id}`,'DELETE',undefined,a.cookie);assert.equal((await req('/me','GET',undefined,c.cookie)).status,401,'remoção revoga acesso');
  const login=await req('/login','POST',{username:'alice',password:'Uma senha de teste bem longa!'});assert.equal(login.status,200);
  await req('/password','POST',{current:'Uma senha de teste bem longa!',password:'Outra senha de teste longa!'},a.cookie);assert.equal((await req('/me','GET',undefined,login.cookie)).status,401,'troca de senha revoga outras sessões');
  assert.equal((await req('/login','POST',{username:'alice',password:'senha incorreta'})).status,401);
  const newLogin=await req('/login','POST',{username:'alice',password:'Outra senha de teste longa!'});assert.equal(newLogin.status,200);
  for(const ws of sockets)ws.terminate();await server.close();server=await createRoda({dataDir:dir});origin=await server.listen(0);
  assert.equal((await req('/channels/geral/messages','GET',undefined,newLogin.cookie)).body[0].content,'editado','dados persistem depois de reiniciar');
});

test('Não lidas e leitura sincronizada respeitam pessoa, canal e migração', async t => {
  const dir=mkdtempSync(join(tmpdir(),'roda-unread-'));let server=await createRoda({dataDir:dir,requireInvite:false}),origin;const sockets=[];
  t.after(async()=>{for(const ws of sockets)ws.terminate();await server.close();rmSync(dir,{recursive:true,force:true});});
  origin=await server.listen(0);
  async function req(path,method='GET',body,cookie='',extra={}) {
    const headers={Origin:origin,'X-Roda-Request':'1',Cookie:cookie,...extra};
    if(body!==undefined)headers['Content-Type']='application/json';
    const r=await fetch(origin+'/api'+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
    return {status:r.status,body:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};
  }
  async function account(username){const r=await req('/register','POST',{username,name:username,password:'Uma senha de teste bem longa!'});assert.equal(r.status,201);return r;}
  const a=await account('alice'),b=await account('bob'),c=await account('carol');
  const dm=await req('/dm','POST',{userId:b.body.id},a.cookie);assert.equal(dm.status,200);
  const sent=await req('/channels/geral/messages','POST',{content:'Da Bia'},b.cookie);assert.equal(sent.status,201);
    // The snapshot counts messages created before its own instant; step past this one's millisecond.
    await new Promise(r=>setTimeout(r,2));
  assert.equal((await req('/channels/geral/messages','POST',{content:'Minha'},a.cookie)).status,201);
  assert.equal((await req(`/channels/${dm.body.id}/messages`,'POST',{content:'Privada'},b.cookie)).status,201);
  await t.test('Conta somente mensagens de outras pessoas e omite canais sem acesso',async()=>{
    assert.equal((await req('/unread')).status,401);
    const unread=await req('/unread','GET',undefined,a.cookie);assert.equal(unread.status,200);
    // `at` lets the client tell which socket messages the snapshot already counted.
    assert.ok(unread.body.at>sent.body.created&&unread.body.at<=Date.now());
    assert.deepEqual(unread.body.channels.geral,{count:1,lastRead:0});assert.deepEqual(unread.body.channels.sala,{count:0,lastRead:0});
    assert.deepEqual(unread.body.channels[dm.body.id],{count:1,lastRead:0});
    assert.equal((await req('/unread','GET',undefined,c.cookie)).body.channels[dm.body.id],undefined);
    assert.equal((await req(`/channels/${dm.body.id}/read`,'POST',{until:Date.now()},c.cookie)).status,404);
    assert.equal((await req('/channels/inexistente/read','POST',{until:0},a.cookie)).status,404);
  });
  await t.test('Read zera com created igual ao marco, respeita max e persiste',async()=>{
    const read=await req('/channels/geral/read','POST',{until:sent.body.created},a.cookie);assert.equal(read.status,200);assert.equal(read.body.lastRead,sent.body.created);
    assert.deepEqual((await req('/unread','GET',undefined,a.cookie)).body.channels.geral,{count:0,lastRead:sent.body.created});
    assert.equal((await req('/channels/geral/read','POST',{until:0},a.cookie)).body.lastRead,sent.body.created);
    await server.close();server=await createRoda({dataDir:dir,requireInvite:false});origin=await server.listen(0);
    assert.deepEqual((await req('/unread','GET',undefined,a.cookie)).body.channels.geral,{count:0,lastRead:sent.body.created});
    assert.deepEqual((await req('/unread','GET',undefined,a.cookie)).body.channels[dm.body.id],{count:1,lastRead:0},'reinício não inicializa pares novos');
  });
  await t.test('Until no futuro vira agora e valores inválidos não alteram leitura',async()=>{
    const before=Date.now(),read=await req('/channels/geral/read','POST',{until:before+86400000},a.cookie),after=Date.now();
    assert.equal(read.status,200);assert.ok(read.body.lastRead>=before&&read.body.lastRead<=after);
    for(const body of [{},{until:-1},{until:'123'},{until:null},{until:true},{until:Infinity}])assert.equal((await req('/channels/geral/read','POST',body,a.cookie)).status,400);
    const overflow=await fetch(origin+'/api/channels/geral/read',{method:'POST',headers:{Origin:origin,'X-Roda-Request':'1',Cookie:a.cookie,'Content-Type':'application/json'},body:'{"until":1e400}'});assert.equal(overflow.status,400);
    assert.equal((await req('/unread','GET',undefined,a.cookie)).body.channels.geral.lastRead,read.body.lastRead);
    assert.equal((await req('/channels/geral/read','POST',{until:0},a.cookie,{'X-Roda-Request':''})).status,403);
    assert.equal((await req('/channels/geral/read','POST',{until:0},a.cookie,{Origin:'https://evil.example'})).status,403);
  });
  await t.test('Evento read chega a todos os sockets da mesma pessoa e a nenhum outro',async()=>{
    async function socket(cookie){const ws=new WebSocket(origin.replace('http','ws')+'/ws',{headers:{Cookie:cookie,Origin:origin}});sockets.push(ws);ws.queue=[];ws.on('message',raw=>ws.queue.push(JSON.parse(raw)));await new Promise((resolve,reject)=>{ws.once('open',resolve);ws.once('error',reject);});return ws;}
    async function barrier(ws){await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Sem pong')),3000);ws.once('pong',()=>{clearTimeout(timer);resolve();});ws.ping();});}
    const wa=await socket(a.cookie),wa2=await socket(a.cookie),wb=await socket(b.cookie);
    const read=await req(`/channels/${dm.body.id}/read`,'POST',{until:Date.now()},a.cookie);assert.equal(read.status,200);
    for(const ws of [wa,wa2,wb])await barrier(ws);
    const expected={type:'read',channelId:dm.body.id,lastRead:read.body.lastRead};
    assert.deepEqual(wa.queue.filter(x=>x.type==='read'),[expected]);assert.deepEqual(wa2.queue.filter(x=>x.type==='read'),[expected]);assert.deepEqual(wb.queue.filter(x=>x.type==='read'),[]);
    for(const ws of sockets)ws.terminate();
  });
  await t.test('Evento de mensagem marca new só na criação; edição e reação não',async()=>{
    const ws=new WebSocket(origin.replace('http','ws')+'/ws',{headers:{Cookie:b.cookie,Origin:origin}});const queue=[];ws.on('message',raw=>queue.push(JSON.parse(raw)));await new Promise((resolve,reject)=>{ws.once('open',resolve);ws.once('error',reject);});
    const sent=await req('/channels/geral/messages','POST',{content:'oi'},a.cookie);
    await req(`/messages/${sent.body.id}/reactions`,'POST',{emoji:'👍'},a.cookie);await req(`/messages/${sent.body.id}`,'PATCH',{content:'oi!'},a.cookie);
    await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Sem pong')),3000);ws.once('pong',()=>{clearTimeout(timer);resolve();});ws.ping();});
    assert.deepEqual(queue.filter(x=>x.type==='message'&&x.message.id===sent.body.id).map(x=>x.new),[true,undefined,undefined]);
    ws.terminate();
  });
  await t.test('Migração inicia pares existentes sem não lidas e canal posterior conta tudo',async()=>{
    // Removing only reads recreates the database shape from before this feature.
    server.db.exec('DROP TABLE reads');await server.close();const before=Date.now();
    server=await createRoda({dataDir:dir,requireInvite:false});origin=await server.listen(0);const after=Date.now();
    const unread=await req('/unread','GET',undefined,a.cookie);assert.equal(unread.status,200);
    for(const value of Object.values(unread.body.channels)){assert.equal(value.count,0);assert.ok(value.lastRead>=before&&value.lastRead<=after);}
    assert.equal(server.db.prepare('SELECT * FROM reads WHERE user_id=? AND channel_id=?').get(c.body.id,dm.body.id),undefined,'migração não cria acesso à DM alheia');
    const channel=await req('/channels','POST',{name:'Depois'},a.cookie);assert.equal(channel.status,201);
    assert.equal((await req(`/channels/${channel.body.id}/messages`,'POST',{content:'Nova'},b.cookie)).status,201);await new Promise(r=>setTimeout(r,2));
    assert.deepEqual((await req('/unread','GET',undefined,a.cookie)).body.channels[channel.body.id],{count:1,lastRead:0});
  });
  await t.test('Read limita atualizações por pessoa',async()=>{
    for(let i=0;i<120;i++)assert.equal((await req('/channels/geral/read','POST',{until:0},a.cookie)).status,200);
    assert.equal((await req('/channels/geral/read','POST',{until:0},a.cookie)).status,429);
    assert.equal((await req('/channels/geral/read','POST',{until:0},b.cookie)).status,200);
  });
});
