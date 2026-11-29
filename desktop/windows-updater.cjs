const https=require('node:https');
const fs=require('node:fs');
const fsp=require('node:fs/promises');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {spawn}=require('node:child_process');
const {manifest,newer}=require('./update-security.cjs');
const ORIGIN='https://natan.tailcdc9d1.ts.net';
function response(url){return new Promise((resolve,reject)=>{const req=https.get(url,{timeout:30000},res=>{if(res.statusCode!==200){res.resume();reject(Error(`Servidor de atualizações: ${res.statusCode}.`));}else resolve(res);});req.on('timeout',()=>req.destroy(Error('A rede privada não respondeu.')));req.on('error',reject);});}
async function hashFile(file){const hash=createHash('sha256');for await(const chunk of fs.createReadStream(file))hash.update(chunk);return hash.digest('hex');}
async function download(m,target,getResponse=response){
 const partial=target+'.part';let file;
 try{
  const res=await getResponse(ORIGIN+m.path);file=await fsp.open(partial,'w',0o600);const hash=createHash('sha256');let size=0;
  for await(const chunk of res){size+=chunk.length;if(size>m.size)throw Error('Tamanho da atualização inválido.');hash.update(chunk);await file.writeFile(chunk);}
  if(size!==m.size||hash.digest('hex')!==m.sha256)throw Error('O arquivo recebido não passou na verificação.');
  await file.close();file=null;await fsp.rename(partial,target);
 }catch(e){await file?.close();await fsp.rm(partial,{force:true});throw e;}
}
function installUpdater({app,dialog,getWindow}){
 let busy,ready,quitting=false,status='Nenhuma atualização verificada ainda.';
 const enabled=process.platform==='win32'&&app.isPackaged;
 const key=fs.readFileSync(path.join(__dirname,'update-public.pem'),'utf8');
 const directory=path.join(app.getPath('userData'),'updates');
 async function check(){
  if(!enabled){status='Atualizações automáticas estão disponíveis no programa instalado no Windows.';return;}
  if(busy)return busy;
  busy=(async()=>{
   try{
    status='Verificando atualização…';const res=await response(ORIGIN+'/api/updates/windows');let raw='';for await(const chunk of res){raw+=chunk;if(Buffer.byteLength(raw)>16384)throw Error('Resposta inválida.');}
    const m=manifest(JSON.parse(raw),key);if(!newer(m.version,app.getVersion())){status=`Roda ${app.getVersion()} está atualizado.`;return;}
    await fsp.mkdir(directory,{recursive:true});const target=path.join(directory,`Roda-${m.version}.exe`);status=`Baixando Roda ${m.version}…`;
    let cached=false;try{cached=(await fsp.stat(target)).size===m.size&&await hashFile(target)===m.sha256;}catch{}
    if(!cached)await download(m,target);ready={...m,target};status=`Roda ${m.version} pronto. Será instalado ao sair; abra o Roda novamente depois.`;
   }catch(e){status='Não foi possível atualizar: '+e.message;}finally{busy=null;}
  })();return busy;
 }
 async function manual(){await check();const options={type:'info',title:'Atualizações do Roda',message:status,detail:'O download ocorre pela rede privada. A instalação acontece ao sair do Roda, sem interromper uma chamada. Contas e configurações são preservadas.'};const win=getWindow();if(win&&!win.isDestroyed())await dialog.showMessageBox(win,options);else await dialog.showMessageBox(options);}
 if(enabled){
  const initial=setTimeout(()=>void check(),10000);initial.unref();const interval=setInterval(()=>void check(),30*60*1000);interval.unref();
  app.on('before-quit',event=>{
   if(!ready||quitting)return;event.preventDefault();quitting=true;
   void (async()=>{
    try{
     if(await hashFile(ready.target)!==ready.sha256)throw Error('Arquivo alterado após o download.');
     const args=['/S','/UPDATE',`/WAITPID=${process.pid}`];
     await new Promise((resolve,reject)=>{const child=spawn(ready.target,args,{detached:true,stdio:'ignore',windowsHide:true});child.once('error',reject);child.once('spawn',()=>{child.unref();resolve();});});
    }catch(e){await dialog.showMessageBox({type:'error',message:'A atualização não foi instalada.',detail:e.message+' O Roda atual continua disponível.'});}
    finally{app.quit();}
   })();
  });
 }
 return {check,manual,status:()=>status};
}
module.exports={installUpdater,hashFile,download};
