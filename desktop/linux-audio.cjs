const {spawn}=require('node:child_process');
const fs=require('node:fs');
const {randomUUID}=require('node:crypto');
const router=require('./linux-audio-router.cjs');
module.exports=function installLinuxAudio({ipcMain,dialog,getWindow,trusted}){
 let active,allowedUntil=0,starting=false,cleanup=Promise.resolve();
 async function stop(){allowedUntil=0;const old=active;active=null;if(old){old.child?.kill('SIGTERM');cleanup=cleanup.then(()=>old.route.stop());}await cleanup;}
 function valid(event){const w=getWindow();return w&&!w.isDestroyed()&&event.sender===w.webContents&&event.senderFrame===w.webContents.mainFrame&&trusted(event.senderFrame.url);}
 ipcMain.handle('roda:loopback-start',async event=>{
  if(!valid(event)||process.platform!=='linux'||Date.now()>allowedUntil||starting)throw Error('Selecione uma tela com áudio antes de iniciar a captura.');
  starting=true;let route;
  try{
   await stop();if(!fs.existsSync('/usr/bin/pactl')||!fs.existsSync('/usr/bin/parec'))throw Error('Instale as ferramentas pactl e parec do PulseAudio/PipeWire.');
   const w=getWindow(),origin=event.senderFrame.url,groups=router.groups(await router.inputs()).slice(0,15);
   if(!groups.length)throw Error('Abra o jogo ou aplicativo e deixe algum áudio tocando antes de compartilhar.');
   const {response}=await dialog.showMessageBox(w,{type:'question',title:'Áudio da transmissão',message:'Qual aplicativo você quer transmitir?',detail:'Somente o áudio do aplicativo escolhido será enviado. Você continua ouvindo o jogo; as vozes do Roda ficam fora da transmissão.',buttons:[...groups.map(g=>g.name),'Sem áudio'],defaultId:groups.length,cancelId:groups.length});
   if(!groups[response]||!valid(event)||event.senderFrame.url!==origin)return {enabled:false};
   route=await router.createRoute(groups[response]);if(!valid(event)||event.senderFrame.url!==origin){await route.stop();return {enabled:false};}
   const id=randomUUID(),child=spawn('/usr/bin/parec',[`--device=${route.monitor}`,'--raw','--format=s16le','--rate=48000','--channels=2','--latency-msec=30'],{stdio:['ignore','pipe','ignore'],shell:false});
   const capture={id,child,route};active=capture;let remainder=Buffer.alloc(0);
   child.stdout.on('data',bytes=>{if(active!==capture)return;if(w.isDestroyed()||!trusted(w.webContents.getURL())){void stop();return;}const data=Buffer.concat([remainder,bytes]),end=data.length-data.length%4;remainder=Buffer.from(data.subarray(end));if(end)w.webContents.send('roda:loopback-data',id,new Uint8Array(data.subarray(0,end)));});
   const ended=()=>{if(active!==capture)return;void stop();if(!w.isDestroyed())w.webContents.send('roda:loopback-ended',id);};child.on('error',ended);child.on('close',ended);
   return {enabled:true,sampleRate:48000,id};
  }catch(e){await route?.stop();throw e;}finally{starting=false;}
 });
 ipcMain.handle('roda:loopback-stop',async(event,id)=>{if(valid(event)&&id===active?.id)await stop();});
 return {allow:()=>{allowedUntil=Date.now()+15000;},stop,shutdown:async()=>{await stop();while(starting)await new Promise(r=>setTimeout(r,20));await stop();}};
};
