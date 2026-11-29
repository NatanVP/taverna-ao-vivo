import {chromium,expect} from '@playwright/test';
import {createRoda} from '../server/index.js';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const dir=mkdtempSync(join(tmpdir(),'tav-duck-')),server=await createRoda({dataDir:dir,requireInvite:false}),origin=await server.listen(0);
const browser=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
try{
 const page=await browser.newPage();await page.goto(origin);
 const ramps=await page.evaluate(async()=>{
  const {LocalDucking}=await import('/call-ducking.js'),context=new OfflineAudioContext(1,96000,48000),d=new LocalDucking(),source=context.createConstantSource(),stage=d.stage(context);
  source.connect(stage.gain).connect(context.destination);source.start();d.update(true,{duckingAmount:'65'});
  const resume=context.suspend(.3).then(()=>{d.update(false,{});return context.resume();});
  const result=await context.startRendering();await resume;const data=result.getChannelData(0);stage.dispose();return [.01,.06,.24,.31,.6,1.8].map(t=>data[Math.round(t*48000)]);
 });
 expect(ramps[0]).toBeGreaterThan(.85);expect(ramps[1]).toBeGreaterThan(.58);expect(ramps[1]).toBeLessThan(.6);expect(ramps[2]).toBeLessThan(.37);expect(ramps[3]).toBeGreaterThan(ramps[2]);expect(ramps[3]).toBeLessThan(.5);expect(ramps[4]).toBeGreaterThan(.74);expect(ramps[5]).toBeGreaterThan(.99);
 console.log('PASS rampas WebAudio (10/60/240/310/600/1800 ms):',ramps);
 await page.evaluate(async()=>{
  const {Playback}=await import('/call-audio.js');const p=window.playback=new Playback();await p.start();p.hasLeveler=false;
  const context=p.context,osc=context.createOscillator(),sourceGain=context.createGain(),destination=context.createMediaStreamDestination();sourceGain.gain.value=.1;osc.frequency.value=440;osc.connect(sourceGain).connect(destination);osc.start();
  p.attach('voice',destination.stream,1,false);p.attach('screen',destination.stream,1,false,true);
  window.meters={};for(const key of ['voice','screen']){const item=p.nodes.get(key),node=item.attenuation?.gain||item.gain,meter=context.createAnalyser();meter.fftSize=2048;node.connect(meter);window.meters[key]=meter;}
  window.rms=key=>{const a=new Float32Array(2048);window.meters[key].getFloatTimeDomainData(a);return Math.sqrt(a.reduce((sum,v)=>sum+v*v,0)/a.length);};
  window.audioStream=destination.stream;
 });
 await expect.poll(()=>page.evaluate(()=>rms('screen'))).toBeGreaterThan(.06);
 const before=await page.evaluate(()=>({voice:rms('voice'),screen:rms('screen')}));
 await page.evaluate(()=>playback.ducking?.update(true,{ducking:true,duckingAmount:'65'}));
 await expect.poll(()=>page.evaluate(()=>rms('screen')),{timeout:3000}).toBeLessThan(before.screen*.4);
 const reduced=await page.evaluate(()=>({voice:rms('voice'),screen:rms('screen'),base:playback.nodes.get('screen').gain.gain.value}));
 expect(reduced.voice/before.voice).toBeGreaterThan(.95);expect(reduced.voice/before.voice).toBeLessThan(1.05);expect(reduced.base).toBe(1);
 await page.evaluate(()=>playback.attach('screen',audioStream,.5,false,true));
 await expect.poll(()=>page.evaluate(()=>rms('screen'))).toBeLessThan(before.screen*.2);
 await page.evaluate(()=>playback.ducking.update(true,{ducking:false,duckingAmount:'65'}));
 await expect.poll(()=>page.evaluate(()=>rms('screen'))).toBeGreaterThan(before.screen*.47);
 await page.evaluate(()=>playback.attach('screen',audioStream,0,false,true));
 await expect.poll(()=>page.evaluate(()=>rms('screen'))).toBeLessThan(.0001);
 await page.evaluate(()=>{playback.ducking.update(false,{ducking:true,duckingAmount:'65'});playback.attach('voice',audioStream,0,false);});
 await expect.poll(()=>page.evaluate(()=>rms('voice'))).toBeLessThan(.0001);
 await page.evaluate(()=>{playback.attach('voice',audioStream,1,false);playback.attach('screen',audioStream,1,false,true);});
 await expect.poll(()=>page.evaluate(()=>rms('screen'))).toBeGreaterThan(before.screen*.95);
 console.log('PASS WebAudio ducking:',{before,reduced,restored:true,disabled:true,mute:true,deafen:true});
 await page.evaluate(()=>playback.close());
}finally{await browser.close();await server.close();rmSync(dir,{recursive:true,force:true});}
