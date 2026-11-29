import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {EventEmitter} from 'node:events';
import {Readable} from 'node:stream';
import {generateKeyPairSync,createHash,sign} from 'node:crypto';
test('Atualizador baixa versão assinada e só inicia instalação quando o usuário sai',async t=>{
 const dir=fs.mkdtempSync(join(tmpdir(),'roda-lifecycle-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const {privateKey,publicKey}=generateKeyPairSync('ed25519'),bytes=Buffer.from('mock installer');
 const payload=JSON.stringify({product:'roda-windows-x64',version:'0.3.3',size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),path:'/api/updates/windows/files/0.3.3.exe'});
 const envelope=Buffer.from(JSON.stringify({payload,signature:sign(null,Buffer.from(payload),privateKey).toString('base64')}));
 const realRequire=createRequire(new URL('../desktop/windows-updater.cjs',import.meta.url)),calls=[],requests=[];
 const module={exports:{}};
 vm.runInNewContext(fs.readFileSync(new URL('../desktop/windows-updater.cjs',import.meta.url),'utf8'),{module,Buffer,process:{platform:'win32',pid:1234},__dirname:dir,setTimeout:()=>({unref(){}}),setInterval:()=>({unref(){}}),require(name){
  if(name==='node:fs')return {...fs,readFileSync:()=>publicKey.export({type:'spki',format:'pem'})};
  if(name==='node:https')return {get(url,options,cb){requests.push(url);const req=new EventEmitter();queueMicrotask(()=>{const res=Readable.from([url.endsWith('.exe')?bytes:envelope]);res.statusCode=200;cb(res);});return req;}};
  if(name==='node:child_process')return {spawn(file,args,options){calls.push({file,args,options});const child=new EventEmitter();child.unref=()=>{};queueMicrotask(()=>child.emit('spawn'));return child;}};
  return realRequire(name);
 }});
 const app=new EventEmitter();app.isPackaged=true;app.getPath=()=>dir;app.getVersion=()=> '0.3.2';let quit;const exited=new Promise(r=>quit=r);app.quit=quit;
 const updater=module.exports.installUpdater({app,dialog:{showMessageBox:async()=>{}},getWindow:()=>null});
 await updater.check();assert.match(updater.status(),/pronto/);assert.equal(calls.length,0);assert.equal(requests.length,2);
 let prevented=false;app.emit('before-quit',{preventDefault(){prevented=true;}});await exited;assert.ok(prevented);assert.equal(calls.length,1);assert.deepEqual(Array.from(calls[0].args),['/S','/UPDATE','/WAITPID=1234']);assert.deepEqual(fs.readFileSync(calls[0].file),bytes);
});
