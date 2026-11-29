let youtubeReady;
function loadYouTube(){
 if(window.YT?.Player)return Promise.resolve(window.YT);
 if(!youtubeReady)youtubeReady=new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{youtubeReady=null;reject(new Error('O YouTube demorou para responder. Tente novamente.'));},15000);
  window.onYouTubeIframeAPIReady=()=>{clearTimeout(timer);resolve(window.YT);};
  const script=document.createElement('script');script.src='https://www.youtube.com/iframe_api';script.onerror=()=>{clearTimeout(timer);youtubeReady=null;reject(new Error('Não foi possível carregar o YouTube.'));};document.head.append(script);
 });return youtubeReady;
}
export function createMusic({api,call,toast}){
 const panel=document.createElement('section');panel.className='music-panel';panel.hidden=true;panel.setAttribute('aria-label','Música da chamada');document.querySelector('#call-panel').append(panel);
 const title=document.createElement('strong'),host=document.createElement('div'),controls=document.createElement('div'),queue=document.createElement('ol'),help=document.createElement('small');
 help.textContent='/play link · /pause · /resume · /skip · /stop · /queue. YouTube pode exibir anúncios. Para áudio sem anúncios, anexe uma música nesta sala e envie /play.';
 const errorStatus=document.createElement('p');errorStatus.className='error';errorStatus.hidden=true;errorStatus.setAttribute('role','status');
 panel.append(title,host,errorStatus,controls,queue,help);
 let state,player,audio,loaded,epoch=0,ready=false,enabled=false,room,lastDeafened,lastSync=0,autoplayWarned=false,blockedVideo=false,musicSource,musicAttenuation;
 const position=()=>Math.max(0,(state?.position||0)+(state?.playing?(Date.now()-state.updatedAt)/1000:0));
 const post=(action,extra={})=>api(`/channels/${call.room}/music`,'POST',{action,...extra});
 const end=()=>{if(state?.current)post('ended',{trackId:state.current.id}).catch(e=>toast(e.message));};
 function clear(){musicSource?.disconnect();musicAttenuation?.dispose();musicSource=musicAttenuation=null;epoch++;blockedVideo=false;errorStatus.hidden=true;errorStatus.textContent='';player?.destroy();player=null;if(audio){audio.onended=null;audio.pause();}audio=null;ready=false;loaded=null;host.replaceChildren();}
 function sync(){
  lastSync=Date.now();
  if(!enabled||!state?.current)return;
  const pos=position(),muted=call.deafened;
  if(audio){audio.muted=muted;audio.volume=Number(volume.value)/100;if(Number.isFinite(audio.duration)&&Math.abs(audio.currentTime-pos)>2)audio.currentTime=Math.min(pos,audio.duration);if(state.playing)audio.play().catch(()=>{if(!autoplayWarned){autoplayWarned=true;toast('Clique em Ouvir música para autorizar o áudio.');}});else audio.pause();}
  if(player&&ready&&!blockedVideo){player.setVolume(Number(volume.value)*call.ducking.factor);muted?player.mute():player.unMute();if(Math.abs(player.getCurrentTime()-pos)>2)player.seekTo(pos,true);state.playing?player.playVideo():player.pauseVideo();}
 }
 async function render(){
  panel.hidden=!state?.current&&!state?.queue.length;if(panel.hidden){clear();return;}
  title.textContent='♫ '+(state.current?.title||'Fila de músicas');queue.replaceChildren();for(const item of state.queue){const li=document.createElement('li');li.textContent=item.title;queue.append(li);}
  if(!enabled)return;
  if(loaded!==state.current?.id){clear();loaded=state.current?.id;if(!loaded)return;const token=epoch;
   if(state.current.kind==='file'){audio=document.createElement('audio');audio.controls=true;audio.src='/api/files/'+state.current.fileId+'/audio';audio.onended=()=>{if(token===epoch)end();};audio.onloadedmetadata=sync;audio.onerror=()=>toast('Este arquivo não pôde ser reproduzido. Use /skip para avançar.');host.append(audio);await call.playback.start(call.settings.outputDevice);if(token!==epoch)return;musicSource=call.playback.context.createMediaElementSource(audio);musicAttenuation=call.ducking.stage(call.playback.context);musicSource.connect(musicAttenuation.gain).connect(call.playback.context.destination);}
   else{try{const YT=await loadYouTube();if(token!==epoch)return;const slot=document.createElement('div');host.append(slot);player=new YT.Player(slot,{width:'100%',height:225,videoId:state.current.videoId,playerVars:{origin:location.origin,playsinline:1},events:{onReady:()=>{if(token===epoch){ready=true;sync();}},onStateChange:e=>{if(token===epoch&&e.data===0)end();},onError:e=>{if(token!==epoch)return;blockedVideo=true;errorStatus.hidden=false;errorStatus.textContent=[101,150].includes(e.data)?'O proprietário deste vídeo bloqueou a reprodução em outros aplicativos. Use Próxima ou envie outro link com /play.':e.data===153?'O YouTube não conseguiu identificar este player. Reabra a Taverna e tente novamente.':'Este vídeo não está disponível no player. Use Próxima ou envie outro link.';}}});}catch(e){loaded=null;toast(e.message);}}
  }sync();
 }
 function button(name,fn){const b=document.createElement('button');b.type='button';b.textContent=name;b.onclick=()=>Promise.resolve().then(fn).catch(e=>toast(e.message));controls.append(b);}
 button('Ouvir música',()=>{enabled=true;autoplayWarned=false;return render();});button('Pausar',()=>post('pause'));button('Continuar',()=>post('resume'));button('Próxima',()=>post('skip'));button('Parar',()=>post('stop'));
 const label=document.createElement('label');label.textContent='Volume da música';const volume=document.createElement('input');volume.type='range';volume.min=0;volume.max=100;volume.value=60;volume.oninput=sync;label.append(volume);controls.append(label);
 call.ducking.subscribe(factor=>{if(player&&ready&&!blockedVideo)player.setVolume(Number(volume.value)*factor);});
 const update=s=>{if(s.room!==call.room)return;state=s;void render();};
 return {update,changed(){if(room===call.room){if(lastDeafened!==call.deafened||Date.now()-lastSync>5000){lastDeafened=call.deafened;sync();}return;}room=call.room;state=null;clear();panel.hidden=true;enabled=false;if(room)api(`/channels/${room}/music`).then(update).catch(()=>{});},async command(content,attachment){
  const [cmd,...args]=content.trim().split(/\s+/);if(!['/play','/pause','/resume','/skip','/stop','/queue'].includes(cmd))return false;
  if(!call.room)throw new Error('Entre numa chamada para usar música.');
  if(cmd==='/queue'){update(await api(`/channels/${call.room}/music`));toast(state.current?`Tocando: ${state.current.title} · ${state.queue.length} na fila`:'A fila está vazia.');}
  else update(await post(cmd.slice(1),cmd==='/play'?{url:args.join(' '),fileId:args.length?undefined:attachment?.id}:{}));return true;
 }};
}
