import {readFile,stat} from 'node:fs/promises';
import {join} from 'node:path';
export function installWindowsUpdates(app,directory){
 async function release(version='latest'){
  const raw=await readFile(join(directory,version+'.json'),'utf8');if(raw.length>16384)throw Error('Metadados inválidos');
  const envelope=JSON.parse(raw),m=JSON.parse(envelope.payload);
  if(!/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(m.version)||m.product!=='roda-windows-x64'||(version!=='latest'&&version!==m.version))throw Error('Versão inválida');
  const file=join(directory,m.version+'.exe');if((await stat(file)).size!==m.size)throw Error('Arquivo incompleto');return {envelope,m,file};
 }
 app.get('/api/updates/windows',async(req,res)=>{try{res.json((await release()).envelope);}catch(e){res.status(e.code==='ENOENT'?204:503).end();}});
 app.get('/api/updates/windows/files/:version.exe',async(req,res,next)=>{
  if(!/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(req.params.version))return res.status(404).end();
  try{const {file,m}=await release(req.params.version);res.download(file,`Roda-${m.version}-Windows-Instalador.exe`,{cacheControl:false},e=>{if(e)next(e);});}catch(e){res.status(e.code==='ENOENT'?404:503).end();}
 });
}
