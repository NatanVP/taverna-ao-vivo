// Which filter to use: a device remembers the ones that were too heavy or failed. Kept in this module so every page
// load asks the server for one file less (its per-address request limit).
const ENGINES=['deepfilter','rnnoise','standard'];
export const noiseNames={deepfilter:'DeepFilterNet',rnnoise:'RNNoise',standard:'Padrão do navegador',unavailable:'Sem supressão (navegador indisponível)'};
export function blockedNoise(settings){return Array.isArray(settings.noiseFallback?.blocked)?settings.noiseFallback.blocked.filter(e=>e==='deepfilter'||e==='rnnoise'):[];}
export function noiseEngine(settings){
 if(!settings.noise)return 'standard';const selected=ENGINES.includes(settings.noiseEngine)?settings.noiseEngine:'standard',blocked=blockedNoise(settings);
 return ENGINES.slice(ENGINES.indexOf(selected)).find(e=>!blocked.includes(e))||'standard';
}
export function browserNoiseFallback(settings){return !!settings.noise&&settings.noiseEngine!=='standard'&&noiseEngine(settings)==='standard';}
// Only a newly remembered failure carries the decision: a state change must not restore an older copy of it.
export function noiseChanged(fallback){if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('roda-noise-changed',{detail:fallback||null}));}
export function rememberNoiseFailure(settings,engine){
 let saved={};try{saved=JSON.parse(localStorage.getItem('roda-media')||'{}')||{};}catch{}
 settings.noiseFallback={blocked:[...new Set([...blockedNoise(saved),...blockedNoise(settings),engine])].filter(e=>e==='deepfilter'||e==='rnnoise')};
 try{localStorage.setItem('roda-media',JSON.stringify({...saved,noiseFallback:settings.noiseFallback}));}catch{}
 noiseChanged(settings.noiseFallback);
}
let rnBinary;
export async function createNoiseFilter(context, engine, failed) {
  if (engine === 'deepfilter') {
    const { createDeepFilterNetAudioWorklet } = await import('/vendor/denoise/deepfilter/deepfilternet.js');
    const filter = await createDeepFilterNetAudioWorklet(context, {
      speechAttenuationDb: 25, pauseAttenuationDb: 25, postGain: false,
      readyTimeoutMs: 60000, onOverload: () => failed('overload'),
    });
    // The package only reports overload: a processing error arrives on the port and leaves raw audio passing through.
    const failure=event=>{if(event.data?.type==='error')failed('error');};
    filter.node.port.addEventListener('message',failure);
    return {node:filter.node,ready:filter.ready,dispose(){filter.node.port.removeEventListener('message',failure);filter.dispose();}};
  }
  const { loadRnnoise, RnnoiseWorkletNode } = await import('/vendor/denoise/rnnoise/index.js');
  rnBinary ||= loadRnnoise({url:'/vendor/denoise/rnnoise/rnnoise.wasm',simdUrl:'/vendor/denoise/rnnoise/rnnoise_simd.wasm'}).catch(error=>{rnBinary=null;throw error;});
  const binary = await rnBinary;
  await context.audioWorklet.addModule('/vendor/denoise/rnnoise/worklet.js');
  const node = new RnnoiseWorkletNode(context, {maxChannels:1,wasmBinary:binary});
  const ready = new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{finish();reject(new Error('RNNoise demorou demais para iniciar.'));},15000);
    const message=event=>{if(event.data?.type==='ready'){finish();resolve();}else if(event.data?.type==='error'){finish();reject(new Error(event.data.message));}};
    function finish(){clearTimeout(timer);node.port.removeEventListener('message',message);}
    node.port.addEventListener('message',message);node.port.start();
  });
  // This RNNoise worklet does not measure its load: only errors can be detected.
  const failure=event=>{if(event.data?.type==='error')failed('error');};
  node.port.addEventListener('message',failure);
  return {node,ready,dispose(){node.port.removeEventListener('message',failure);node.destroy();node.disconnect();}};
}
