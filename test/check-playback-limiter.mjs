import {chromium,expect} from '@playwright/test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';

const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path==='/'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Playback limiter</title>');return;}
  if(!/^\/[a-z-]+\.js$/.test(path)){res.writeHead(404).end();return;}
  res.setHeader('Content-Type','text/javascript');res.end(await readFile(new URL('../public'+path,import.meta.url)));
 }catch{res.writeHead(404).end();}
});
let browser;
try{
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 browser=await chromium.launch();const page=await browser.newPage();await page.goto(`http://127.0.0.1:${server.address().port}`);
 const result=await page.evaluate(async()=>{
  const {Playback}=await import('/call-audio.js');
  const rate=48000,length=rate*2,amplitude=.5,frequency=220;
  async function measure(volume,voices=1){
   const context=new OfflineAudioContext(1,length,rate),input=context.createBuffer(1,length,rate),samples=input.getChannelData(0);
   for(let i=rate/10;i<length;i++)samples[i]=amplitude*Math.sin(2*Math.PI*frequency*i/rate);
   // Offline contexts accept buffers instead of live MediaStreams; Playback builds the actual graph.
   const AudioContext=window.AudioContext;
   window.AudioContext=function(){return context;};
   context.resume=async()=>{};
   context.createMediaStreamSource=()=>{const source=context.createBufferSource();source.buffer=input;source.start();return source;};
   const playback=new Playback();
   try{await playback.start();for(let i=0;i<voices;i++)playback.attach(String(i),{getAudioTracks:()=>[{}]},volume);}
   finally{window.AudioContext=AudioContext;}
   const output=(await context.startRendering()).getChannelData(0);
   const rms=data=>Math.sqrt(data.slice(rate/2).reduce((sum,v)=>sum+v*v,0)/(length-rate/2));
   const peak=output.reduce((max,v)=>Math.max(max,Math.abs(v)),0);
   // The compressor has lookahead; compare the waveform after aligning that latency.
   let error=Infinity;
   for(let delay=0;delay<rate*.02;delay++){
    let sum=0;for(let i=rate/2;i<rate;i++)sum+=(output[i]-samples[i-delay])**2;
    error=Math.min(error,Math.sqrt(sum/(rate/2)));
   }
   return {peak,rms:rms(output),inputRms:rms(samples),waveformError:error};
  }
  return {normal:await measure(1),boosted:await measure(3.5),mixed:await measure(3.5,2)};
 });
 console.log(JSON.stringify(result,null,2));
 expect(result.normal.peak).toBeCloseTo(.5,2);
 expect(result.normal.rms).toBeCloseTo(result.normal.inputRms,3);
 expect(result.normal.waveformError).toBeLessThan(.005);
 for(const boosted of [result.boosted,result.mixed]){expect(boosted.peak).toBeLessThanOrEqual(1);expect(boosted.rms).toBeGreaterThan(result.normal.rms*1.1);}
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
