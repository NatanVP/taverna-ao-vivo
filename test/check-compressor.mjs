import {chromium,expect} from '@playwright/test';import {createRoda} from '../server/index.js';import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';import{tmpdir}from'node:os';import{join}from'node:path';
const dir=mkdtempSync(join(tmpdir(),'roda-comp-')),server=await createRoda({dataDir:dir,requireInvite:false}),origin=await server.listen(0),browser=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
try{
 const page=await browser.newPage();await page.goto(origin);await page.click('body');
 const result=await page.evaluate(async()=>{
  const {Microphone}=await import('/call-audio.js');const ctx=new AudioContext({sampleRate:48000});await ctx.resume();
  const osc=ctx.createOscillator(),level=ctx.createGain(),dest=ctx.createMediaStreamDestination();osc.frequency.value=220;osc.connect(level).connect(dest);osc.start();
  const settings={inputVolume:100,noise:false,compressor:true,voiceActivity:false,sensitivity:-45};const mic=new Microphone(dest.stream,settings,()=>{});await mic.start();
  const input=mic.context.createAnalyser();mic.source.connect(input);const output=mic.context.createAnalyser();mic.context.createMediaStreamSource(mic.stream).connect(output);
  async function measure(amplitude,compressor){level.gain.value=amplitude;mic.configure({...settings,compressor});await new Promise(r=>setTimeout(r,600));const x=new Float32Array(2048),y=new Float32Array(2048);input.getFloatTimeDomainData(x);output.getFloatTimeDomainData(y);const rms=a=>Math.sqrt(a.reduce((s,v)=>s+v*v,0)/a.length);return {input:rms(x),output:rms(y)};}
  const quiet=await measure(.03,true),loud=await measure(.9,true),bypass=await measure(.9,false);mic.close();await ctx.close();return {quiet,loud,bypass,ended:mic.stream.getTracks().every(t=>t.readyState==='ended')};
 });expect(result.quiet.output/result.quiet.input).toBeGreaterThan(.85);expect(result.quiet.output/result.quiet.input).toBeLessThan(1.15);expect(result.loud.output/result.loud.input).toBeLessThan(.5);expect(result.bypass.output/result.bypass.input).toBeGreaterThan(.85);expect(result.ended).toBe(true);writeFileSync('artifacts/compressor-report.json',JSON.stringify(result,null,2));console.log(result);
}finally{await browser.close();await server.close();rmSync(dir,{recursive:true,force:true});}
