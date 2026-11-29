const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const exec=promisify(execFile);
async function pactl(...args){return (await exec('/usr/bin/pactl',args,{timeout:5000,maxBuffer:2*1024*1024})).stdout.trim();}
async function inputs(){return JSON.parse(await pactl('-f','json','list','sink-inputs'));}
function groups(streams){
 const result=new Map();
 for(const stream of streams){const p=stream.properties||{},name=p['application.name']||p['media.name']||'Aplicativo',pid=p['application.process.id'];
  if(!pid||/roda|electron|loopback/i.test(name+' '+(p['application.process.binary']||'')))continue;
  const key=String(pid);if(!result.has(key))result.set(key,{pid:key,name,streams:[]});result.get(key).streams.push(stream);
 }
 return [...result.values()];
}
async function createRoute(group){
 const name='roda_capture_'+process.pid+'_'+Date.now(),moved=new Map(),modules=[];let stopped=false,timer,busy=false;
 const stop=async()=>{
  if(stopped)return;stopped=true;clearInterval(timer);
  // Wait for an in-flight move before restoring routes.
  while(busy)await new Promise(r=>setTimeout(r,20));
  let streams=[];try{streams=await inputs();}catch{}
  for(const [id,sink]of moved){const stream=streams.find(s=>s.index===id);if(!stream)continue;try{const sinks=JSON.parse(await pactl('-f','json','list','sinks'));if(sinks.find(s=>s.index===stream.sink)?.name!==name)continue;await pactl('move-sink-input',String(id),String(sink));}catch{try{await pactl('move-sink-input',String(id),'@DEFAULT_SINK@');}catch{}}}
  for(const id of [...modules].reverse())try{await pactl('unload-module',id);}catch{}
 };
 const move=async()=>{if(stopped||busy)return;busy=true;try{for(const s of await inputs()){if(stopped)break;if(String(s.properties?.['application.process.id'])!==group.pid||moved.has(s.index))continue;await pactl('move-sink-input',String(s.index),name);moved.set(s.index,s.sink);}}finally{busy=false;}};
 try{
  modules.push(await pactl('load-module','module-null-sink',`sink_name=${name}`,'rate=48000','channels=2','sink_properties=device.description=Roda_Transmissao'));
  // Monitor the dedicated sink back to the original output, so the player still hears the game.
  modules.push(await pactl('load-module','module-loopback',`source=${name}.monitor`,`sink=${group.streams[0].sink}`,'latency_msec=30','source_dont_move=true','sink_dont_move=true'));
  await move();if(!moved.size)throw Error('O aplicativo parou de reproduzir áudio. Inicie o som e tente novamente.');
  timer=setInterval(()=>void move().catch(()=>{}),1000);timer.unref();return {monitor:name+'.monitor',stop};
 }catch(e){await stop();throw e;}
}
module.exports={pactl,inputs,groups,createRoute};
