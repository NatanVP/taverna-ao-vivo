import {chromium,expect} from '@playwright/test';
import {createRoda} from '../server/index.js';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';import {join} from 'node:path';
const dir=mkdtempSync(join(tmpdir(),'roda-denoise-')),server=await createRoda({dataDir:dir,requireInvite:false}),origin=await server.listen(0);
const browser=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
try {
 const page=await browser.newPage({permissions:['microphone']});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin);await page.click('body');
 const reports=await page.evaluate(async()=>{
  const {Microphone}=await import('/call-audio.js');const reports=[];
  for(const engine of ['rnnoise','deepfilter']) {
   const context=new AudioContext({sampleRate:48000});await context.resume();
   const destination=context.createMediaStreamDestination();
   // Deterministic voice-like fixture: 140 Hz glottal harmonics, 4 Hz syllable envelope.
   const speech=context.createBuffer(1,96000,48000),samples=speech.getChannelData(0);
   for(let i=0;i<samples.length;i++){const t=i/48000;let v=0;for(let h=1;h<=12;h++)v+=Math.sin(2*Math.PI*140*h*t)/h;samples[i]=.08*v*Math.max(0,Math.sin(2*Math.PI*4*t));}
   const voiceSource=context.createBufferSource();voiceSource.buffer=speech;voiceSource.loop=true;
   const voiceGain=context.createGain();voiceGain.gain.value=0;voiceSource.connect(voiceGain).connect(destination);voiceSource.start();
   const noise=context.createBuffer(1,48000,48000),data=noise.getChannelData(0);let seed=7;
   for(let i=0;i<data.length;i++){seed=(Math.imul(seed,1664525)+1013904223)|0;data[i]=(seed/2147483648)*.05;}
   const noiseSource=context.createBufferSource();noiseSource.buffer=noise;noiseSource.loop=true;
   const noiseGain=context.createGain();noiseSource.connect(noiseGain).connect(destination);noiseSource.start();
   localStorage.removeItem('roda-media');
   const settings={noise:true,noiseEngine:engine,inputVolume:100,voiceActivity:false,sensitivity:-45};
   const messages=[];const mic=new Microphone(destination.stream,settings,()=>{},m=>messages.push(m));
   const began=performance.now();await mic.start();const startupMs=performance.now()-began;
   const input=mic.context.createAnalyser();mic.source.connect(input);
   const output=mic.context.createAnalyser();mic.context.createMediaStreamSource(mic.stream).connect(output);
   async function rms(analyser){const array=new Float32Array(analyser.fftSize);let sum=0;for(let i=0;i<20;i++){await new Promise(r=>setTimeout(r,50));analyser.getFloatTimeDomainData(array);sum+=array.reduce((s,v)=>s+v*v,0)/array.length;}return Math.sqrt(sum/20);}
   await new Promise(r=>setTimeout(r,1000));const noiseIn=await rms(input),noiseOut=await rms(output);
   noiseGain.gain.value=0;voiceGain.gain.value=1;await new Promise(r=>setTimeout(r,700));const speechOut=await rms(output);
   mic.filter.node.dispatchEvent(new Event('processorerror'));const until=performance.now()+20000;while(mic.effectiveEngine!==(engine==='deepfilter'?'rnnoise':'standard')&&performance.now()<until)await new Promise(r=>setTimeout(r,50));
   const recovered=await rms(output);const effective=mic.effectiveEngine;
   mic.close();reports.push({engine,startupMs,noiseIn,noiseOut,speechOut,recovered,effective,messages,ended:mic.stream.getTracks().every(t=>t.readyState==='ended')});await context.close();
  }
  return reports;
 });
 // After starting, the real DeepFilterNet worklet reports overload and processing errors on its port.
 const faults=await page.evaluate(async()=>{
  const {Microphone}=await import('/call-audio.js');const result={};
  for(const type of ['overload','error']){
   localStorage.removeItem('roda-media');const context=new AudioContext({sampleRate:48000}),destination=context.createMediaStreamDestination(),messages=[];
   const mic=new Microphone(destination.stream,{noise:true,noiseEngine:'deepfilter',inputVolume:100,voiceActivity:false,sensitivity:-45},()=>{},m=>messages.push(m));await mic.start();const started=mic.effectiveEngine;
   mic.filter.node.port.dispatchEvent(new MessageEvent('message',{data:{type,load:.9,message:'falha simulada'}}));const until=performance.now()+8000;while(mic.effectiveEngine!=='rnnoise'&&performance.now()<until)await new Promise(r=>setTimeout(r,50));
   result[type]={started,effective:mic.effectiveEngine,messages};mic.close();await context.close();
  }
  return result;
 });
 console.log('faults',JSON.stringify(faults));
 expect(faults.overload).toEqual({started:'deepfilter',effective:'rnnoise',messages:['DeepFilterNet estava pesado neste aparelho; trocamos para RNNoise.']});
 expect(faults.error).toEqual({started:'deepfilter',effective:'rnnoise',messages:['DeepFilterNet falhou neste aparelho; trocamos para RNNoise.']});
 console.log(JSON.stringify(reports,null,2));
 for(const r of reports){expect(r.noiseOut).toBeLessThan(r.noiseIn*.75);expect(r.speechOut).toBeGreaterThan(.00001);expect(r.recovered).toBeGreaterThan(.00001);expect(r.effective).toBe(r.engine==='deepfilter'?'rnnoise':'standard');expect(r.ended).toBe(true);}
 expect(errors).toEqual([]);writeFileSync('artifacts/denoise-report.json',JSON.stringify({reports,errors,physicalAndroidTested:false},null,2));console.log(JSON.stringify(reports,null,2));
}finally{await browser.close();await server.close();rmSync(dir,{recursive:true,force:true});}
