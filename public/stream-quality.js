const pending=new WeakMap();
export const watchQuality=value=>['economic','standard'].includes(value)?value:undefined;
// Serialize updates: getParameters transactions are invalidated by concurrent setParameters.
export function setSenderQuality(sender,label,settings,quality){
 const update=async()=>{
  if(!sender.track)return;
  const params=sender.getParameters();if(!params.encodings?.length)return;
  for(const e of params.encodings){
   if(sender.track.kind==='audio')e.maxBitrate=Number(settings.audioBitrate)*1000;
   else{
    const screen=label==='screen',economic=screen&&quality==='economic';
    e.maxBitrate=Math.min(Number(screen?settings.screenBitrate:settings.videoBitrate)*1000000,economic?2000000:Infinity);
    e.maxFramerate=Math.min(Number(screen?settings.screenFps:settings.fps),economic?15:Infinity);
   }
  }
  if(sender.track.kind==='video')params.degradationPreference=label==='screen'&&settings.contentHint==='detail'?'maintain-resolution':'maintain-framerate';
  await sender.setParameters(params);
 };
 const next=(pending.get(sender)||Promise.resolve()).catch(()=>{}).then(update);pending.set(sender,next);return next;
}
export function streamQualityControl(tile,peer,call){
 let select=tile.querySelector('.stream-quality');
 if(!select){select=document.createElement('select');select.className='stream-quality';select.setAttribute('aria-label','Qualidade da transmissão');
  for(const [value,text]of [['standard','Padrão'],['economic','Econômico']]){const option=document.createElement('option');option.value=value;option.textContent=text;select.append(option);}
  select.onchange=()=>call.setWatchQuality(peer.id,select.value);tile.append(select);
 }
 select.value=peer.receiveQuality||'standard';
}
