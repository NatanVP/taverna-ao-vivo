import {chromium,expect} from '@playwright/test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {voiceFixture,voiceMeasurement} from './voice-leveler-fixtures.js';

const server=createServer(async(req,res)=>{
 try{
  if(req.url==='/'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Nivelador de voz</title>');return;}
  if(req.url!=='/leveler-worklet.js'){res.writeHead(404).end();return;}
  res.setHeader('Content-Type','text/javascript');res.end(await readFile(new URL('../public/leveler-worklet.js',import.meta.url)));
 }catch{res.writeHead(404).end();}
});
let browser;
try{
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 browser=await chromium.launch();const page=await browser.newPage();await page.goto(`http://127.0.0.1:${server.address().port}`);
 await page.addScriptTag({content:`window.voiceFixture=${voiceFixture};window.voiceMeasurement=${voiceMeasurement};`});
 const result=await page.evaluate(async()=>{
  const result={};
  for(const kind of ['quiet','noise','loud','disabled']){
   const rate=48000,samples=window.voiceFixture(kind,rate),context=new OfflineAudioContext(1,samples.length,rate);
   await context.audioWorklet.addModule('/leveler-worklet.js');
   const source=context.createBufferSource(),buffer=context.createBuffer(1,samples.length,rate);buffer.copyToChannel(samples,0);source.buffer=buffer;
   const node=new AudioWorkletNode(context,'roda-voice-leveler',{processorOptions:{enabled:kind!=='disabled'}});
   source.connect(node).connect(context.destination);source.start();
   const output=(await context.startRendering()).getChannelData(0);result[kind]=window.voiceMeasurement(kind,samples,output,rate);
  }
  return result;
 });
 console.log(JSON.stringify(result,null,2));
 expect(result.quiet.outputDb).toBeGreaterThanOrEqual(-24);expect(result.quiet.outputDb).toBeLessThanOrEqual(-16);
 expect(result.noise.gainDb).toBeLessThanOrEqual(3);expect(Math.abs(result.loud.gainDb)).toBeLessThanOrEqual(1);
 expect(result.disabled.error).toBe(0);for(const measurement of Object.values(result))expect(measurement.peak).toBeLessThanOrEqual(1);
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
