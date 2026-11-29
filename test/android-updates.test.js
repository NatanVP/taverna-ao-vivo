import test from 'node:test';
import { get } from 'node:http';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { createRoda } from '../server/index.js';
import { validateAndroidRelease } from '../server/android-updates.js';

test('atualizações: publicação, download exato/range, host, metadados e isolamento de arquivos', async t => {
 const dataDir=mkdtempSync(join(tmpdir(),'roda-updates-'));
 const server=await createRoda({dataDir}); const origin=await server.listen(0);
 t.after(async()=>{await server.close();rmSync(dataDir,{recursive:true,force:true});});
 assert.equal((await fetch(origin+'/api/updates/android')).status,204);
 const dir=join(dataDir,'releases','android');mkdirSync(dir,{recursive:true});
 const bytes=Buffer.from('fixture-only-not-an-installable-apk');
 const meta={packageName:'br.roda.app',versionCode:101,versionName:'0.4.0',size:bytes.length,minSdk:26,sha256:createHash('sha256').update(bytes).digest('hex'),notes:'Teste'};
 writeFileSync(join(dir,'101.apk'),bytes);writeFileSync(join(dir,'101.json'),JSON.stringify(meta));writeFileSync(join(dir,'latest.json'),JSON.stringify({...meta,secret:'not-public',file:'../../roda.sqlite'}));
 const feed=await (await fetch(origin+'/api/updates/android')).json();assert.equal(feed.path,'/api/updates/android/files/101.apk');assert.equal(feed.secret,undefined);assert.equal(feed.file,undefined);
 const download=await fetch(origin+feed.path);assert.equal(download.status,200);assert.match(download.headers.get('content-type'),/android.package-archive/);assert.deepEqual(Buffer.from(await download.arrayBuffer()),bytes);
 const range=await fetch(origin+feed.path,{headers:{Range:'bytes=0-6'}});assert.equal(range.status,206);assert.equal(await range.text(),bytes.subarray(0,7).toString());
 assert.equal((await fetch(origin+'/api/updates/android/download')).status,200);
 assert.equal(await new Promise((resolve,reject)=>get(origin+'/api/updates/android',{headers:{Host:'evil.invalid'}},res=>{res.resume();resolve(res.statusCode);}).on('error',reject)),403);
 assert.equal((await fetch(origin+'/api/updates/android/files/999.apk')).status,404);
 assert.equal((await fetch(origin+'/api/updates/android/files/roda.sqlite.apk')).status,404);
 assert.equal((await fetch(origin+'/api/updates/android/files/%2e%2e%2froda.sqlite.apk')).status,404);
 writeFileSync(join(dir,'latest.json'),'{broken');assert.equal((await fetch(origin+'/api/updates/android')).status,503);
 writeFileSync(join(dir,'latest.json'),JSON.stringify(meta));writeFileSync(join(dir,'101.apk'),'truncated');assert.equal((await fetch(origin+'/api/updates/android')).status,503);
 writeFileSync(join(dir,'101.apk'),bytes);
 const newer={...meta,versionCode:102};writeFileSync(join(dir,'102.apk'),bytes);writeFileSync(join(dir,'102.json'),JSON.stringify(newer));writeFileSync(join(dir,'next.json'),JSON.stringify(newer));renameSync(join(dir,'next.json'),join(dir,'latest.json'));
 assert.equal((await (await fetch(origin+'/api/updates/android')).json()).versionCode,102);assert.equal((await fetch(origin+feed.path)).status,200);
});
test('metadados rejeitam identidade, versão, tamanho e checksum inválidos',()=>{
 const good={packageName:'br.roda.app',versionCode:3,versionName:'0.4.0',size:1,minSdk:26,sha256:'a'.repeat(64)};
 for(const invalid of [{packageName:'other.app'},{versionCode:0},{versionCode:2**40},{versionName:'../secret'},{size:300*1024*1024},{sha256:'x'},{minSdk:0}])assert.throws(()=>validateAndroidRelease({...good,...invalid}));
});
