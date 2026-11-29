import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign,createHash} from 'node:crypto';
import {mkdtempSync,writeFileSync,rmSync,existsSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import express from 'express';
import security from '../desktop/update-security.cjs';
import updater from '../desktop/windows-updater.cjs';
import {installWindowsUpdates} from '../server/windows-updates.js';
const {publicKey,privateKey}=generateKeyPairSync('ed25519');
const body=Buffer.from('test executable');
const meta={product:'roda-windows-x64',version:'0.3.3',size:body.length,sha256:createHash('sha256').update(body).digest('hex'),path:'/api/updates/windows/files/0.3.3.exe'};
const envelope=m=>{const payload=JSON.stringify(m);return {payload,signature:sign(null,Buffer.from(payload),privateKey).toString('base64')};};
test('Windows: assinatura, produto, caminho e versão são validados',()=>{
 assert.deepEqual(security.manifest(envelope(meta),publicKey),meta);
 const bad=envelope(meta);bad.payload=bad.payload.replace('0.3.3','9.9.9');assert.throws(()=>security.manifest(bad,publicKey));
 assert.throws(()=>security.manifest(envelope({...meta,path:'https://evil.example/file.exe'}),publicKey));
 assert.throws(()=>security.manifest(envelope({...meta,product:'outro'}),publicKey));
 assert.equal(security.newer('0.3.3','0.3.2'),true);assert.equal(security.newer('0.3.2','0.3.2'),false);assert.equal(security.newer('0.3.1','0.3.2'),false);assert.equal(security.newer('1.0.0','0.99.99'),true);
});
test('Download não publica executável incompleto ou corrompido',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'roda-win-download-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const target=join(dir,'update.exe');
 await assert.rejects(updater.download(meta,target,async()=>Readable.from([Buffer.from('errado')])));assert.equal(existsSync(target),false);assert.equal(existsSync(target+'.part'),false);
 await assert.rejects(updater.download(meta,target,async()=>Readable.from([Buffer.alloc(body.length)])));assert.equal(existsSync(target),false);
 await updater.download(meta,target,async url=>{assert.equal(url,'https://natan.tailcdc9d1.ts.net'+meta.path);return Readable.from([body.subarray(0,3),body.subarray(3)]);});assert.deepEqual(readFileSync(target),body);
});
test('Publicação Windows serve somente versões publicadas e suporta download parcial',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'roda-win-release-'));const app=express();installWindowsUpdates(app,dir);const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(async()=>{await new Promise(r=>server.close(r));rmSync(dir,{recursive:true,force:true});});const base='http://127.0.0.1:'+server.address().port;
 assert.equal((await fetch(base+'/api/updates/windows')).status,204);
 const release=envelope(meta);for(const name of ['latest','0.3.3'])writeFileSync(join(dir,name+'.json'),JSON.stringify(release));writeFileSync(join(dir,'0.3.3.exe'),body);
 assert.deepEqual(await(await fetch(base+'/api/updates/windows')).json(),release);
 const part=await fetch(base+meta.path,{headers:{Range:'bytes=0-3'}});assert.equal(part.status,206);assert.equal(await part.text(),'test');
 assert.equal((await fetch(base+'/api/updates/windows/files/private.exe')).status,404);
 writeFileSync(join(dir,'0.3.3.exe'),'broken');assert.equal((await fetch(base+'/api/updates/windows')).status,503);
});
