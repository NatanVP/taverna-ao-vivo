import { request as httpRequest } from 'node:http';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';

test('Perfil de teste local: reutilização, isolamento de privilégios e preservação do primeiro administrador', async t => {
  const dataDir=mkdtempSync(join(tmpdir(),'roda-local-profile-'));
  let server=await createRoda({dataDir,testProfile:true}),origin=await server.listen(0);
  t.after(async()=>{await server.close();rmSync(dataDir,{recursive:true,force:true});});
  const req=async(path,method='GET',data,cookie='')=>{
    const r=await fetch(origin+'/api'+path,{method,headers:{Origin:origin,'X-Roda-Request':'1','Content-Type':'application/json',Cookie:cookie},body:data===undefined?undefined:JSON.stringify(data)});
    return {status:r.status,body:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};
  };
  assert.equal((await req('/meta')).body.testProfileEnabled,true);
  const a=await req('/test-profile','POST',{role:'admin'});assert.equal(a.status,200);assert.equal(a.body.role,'member');assert.equal(a.body.authProvider,'test');
  const b=await req('/test-profile','POST',{});assert.equal(a.body.id,b.body.id);
  assert.equal((await req('/meta')).body.setup,true,'perfil de teste não ocupa o primeiro administrador');
  assert.equal((await req('/me','GET',undefined,a.cookie)).status,200);
  assert.equal((await req('/invites','POST',{},a.cookie)).status,403);
  assert.equal((await req('/password','POST',{current:'qualquer',password:'12345678'},a.cookie)).status,403);
  assert.equal((await req('/login','POST',{username:a.body.username,password:'12345678'})).status,401);
  const invite=readFileSync(join(dataDir,'primeiro-convite.txt'),'utf8').trim();
  const admin=await req('/register','POST',{username:'admin_real',name:'Admin',password:'12345678',invite});assert.equal(admin.status,201);assert.equal(admin.body.role,'admin');
  await server.close();server=await createRoda({dataDir,testProfile:false});origin=await server.listen(0);
  assert.equal((await req('/meta')).body.testProfileEnabled,false);
  assert.equal((await req('/test-profile','POST',{})).status,403);
  assert.equal((await req('/me','GET',undefined,a.cookie)).status,401,'desativar perfil também desautoriza sessões antigas');
});

test('Origem remota não oferece perfil de teste mesmo com conexão de proxy localhost',async t=>{
  const dataDir=mkdtempSync(join(tmpdir(),'roda-remote-profile-'));
  const server=await createRoda({dataDir,testProfile:true,origin:'https://grupo.example'});
  await server.listen(0);
  t.after(async()=>{await server.close();rmSync(dataDir,{recursive:true,force:true});});
  const listener=server.app.listen(0,'127.0.0.1');await new Promise(resolve=>listener.once('listening',resolve));
  try{
    const endpoint=`http://127.0.0.1:${listener.address().port}/api`;
    const headers={Host:'grupo.example',Origin:'https://grupo.example','X-Roda-Request':'1','Content-Type':'application/json'};
    const proxyRequest=(path,method)=>new Promise((resolve,reject)=>{
      const request=httpRequest(endpoint+path,{method,headers},response=>{let body='';response.on('data',chunk=>body+=chunk);response.on('end',()=>resolve({status:response.statusCode,body:JSON.parse(body)}));});
      request.on('error',reject);request.end(method==='POST'?'{}':undefined);
    });
    const meta=await proxyRequest('/meta','GET');assert.equal(meta.status,200);assert.equal(meta.body.testProfileEnabled,false);
    assert.equal((await proxyRequest('/test-profile','POST')).status,403);
  }finally{await new Promise(resolve=>listener.close(resolve));}
});
