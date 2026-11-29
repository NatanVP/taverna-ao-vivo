import {chromium,expect} from '@playwright/test';
import {createRoda} from '../server/index.js';
import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
const dir=mkdtempSync(join(tmpdir(),'tav-duck-call-')),server=await createRoda({dataDir:dir,requireInvite:false}),origin=await server.listen(0);
const browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']});
try{
 const pages=[],contexts=[],errors=[],headers={Origin:origin,'X-Roda-Request':'1'};
 for(const [username,name]of [['ana','Ana'],['bia','Bia']]){
  const ctx=await browser.newContext({permissions:['microphone','camera'],viewport:{width:1280,height:900}});contexts.push(ctx);
  await ctx.request.post(origin+'/api/register',{headers,data:{username,name,password:'senha-longa-teste'}});
  const page=await ctx.newPage();pages.push(page);page.on('pageerror',e=>errors.push(e.message));await page.goto(origin);await expect(page.locator('#connection')).toHaveText('● Conectado');
  await page.evaluate(async()=>{const {Call}=await import('/call.js'),render=Call.prototype.render;Call.prototype.render=function(...args){window.lastCall=this;return render.apply(this,args);};});
  await page.locator('#voices button').first().click();await expect(page.locator('#call-controls')).toBeVisible();
 }
 const [a,b]=pages;
 await expect.poll(()=>b.evaluate(()=>[...lastCall.peers.values()].some(p=>[...p.streams.values()].some(s=>s.getAudioTracks().length)))).toBe(true);
 // Silence automatic fake-device activity; deliberate announcements still travel via the real relay.
 for(const p of pages)await p.evaluate(()=>{lastCall.mic.rodaMicrophone.activity=()=>{};lastCall.speaking=false;lastCall.announce();});
 const setSpeaking=active=>a.evaluate(active=>{lastCall.speaking=active;lastCall.announce();},active);
 const channels=await(await contexts[0].request.get(origin+'/api/channels')).json(),room=channels.find(c=>c.kind==='voice').id;
 const rate=48000,wav=Buffer.alloc(44+rate*12*2);wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);for(let i=0;i<rate*12;i++)wav.writeInt16LE(Math.round(3000*Math.sin(2*Math.PI*440*i/rate)),44+i*2);
 const sound=await(await contexts[0].request.post(origin+'/api/sounds',{headers:{...headers,'Content-Type':'audio/wav','X-Sound-Name':'Tom de teste'},data:wav})).json();
 await contexts[0].request.post(origin+'/api/sounds/'+sound.id+'/play',{headers,data:{room}});
 const file=await(await contexts[0].request.post(origin+'/api/channels/'+room+'/files',{headers:{...headers,'Content-Type':'application/octet-stream','X-File-Name':'musica.wav'},data:wav})).json();
 await contexts[0].request.post(origin+'/api/channels/'+room+'/music',{headers,data:{action:'play',fileId:file.id}});
 await b.getByRole('button',{name:'Ouvir música',exact:true}).click();
 await expect.poll(()=>b.evaluate(()=>lastCall.ducking.stages.size)).toBe(2);
 await setSpeaking(true);await expect.poll(()=>b.evaluate(()=>lastCall.ducking.target)).toBe(.35);
 await expect.poll(()=>b.evaluate(()=>Math.max(...[...lastCall.ducking.stages.keys()].map(n=>n.gain.value)))).toBeLessThan(.36);
 expect(await b.evaluate(()=>[...lastCall.boardSounds.values()][0].gain.gain.value)).toBeCloseTo(.65);
 expect(await b.locator('.music-panel audio').evaluate(n=>n.volume)).toBe(.6);
 expect(await b.evaluate(()=>[...lastCall.playback.nodes.values()].every(n=>!n.attenuation))).toBe(true);
 await b.evaluate(()=>{const t=[...lastCall.peers.values()][0].streams.values().next().value.getAudioTracks()[0];window.interruptedVoice=t;Object.defineProperty(t,'muted',{configurable:true,value:true});t.dispatchEvent(new Event('mute'));});
 await expect.poll(()=>b.evaluate(()=>lastCall.ducking.target)).toBe(1);
 await b.evaluate(()=>{delete interruptedVoice.muted;interruptedVoice.dispatchEvent(new Event('unmute'));});await expect.poll(()=>b.evaluate(()=>lastCall.ducking.target)).toBe(.35);

 await b.evaluate(()=>{const p=[...lastCall.peers.values()][0];lastCall.setListening(p.userId,{muted:true});});await expect.poll(()=>b.evaluate(()=>lastCall.ducking.target)).toBe(1);
 await b.evaluate(()=>{const p=[...lastCall.peers.values()][0];lastCall.setListening(p.userId,{muted:false});});await expect.poll(()=>b.evaluate(()=>lastCall.ducking.target)).toBe(.35);
 await b.locator('#deafen-toggle').click();await expect.poll(()=>b.evaluate(()=>lastCall.ducking.target)).toBe(1);expect(await b.evaluate(()=>[...lastCall.boardSounds.values()][0].gain.gain.value)).toBe(0);expect(await b.locator('.music-panel audio').evaluate(n=>n.muted)).toBe(true);
 await b.locator('#deafen-toggle').click();await setSpeaking(false);await expect.poll(()=>b.evaluate(()=>lastCall.ducking.target)).toBe(1);
 await b.evaluate(()=>{window.youtubeVolumes=[];window.YT={Player:class{constructor(slot,o){queueMicrotask(()=>o.events.onReady());}destroy(){}setVolume(v){window.youtubeVolumes.push(v);}mute(){}unMute(){}getCurrentTime(){return 0;}seekTo(){}playVideo(){}pauseVideo(){}}};});
 await contexts[0].request.post(origin+'/api/channels/'+room+'/music',{headers,data:{action:'stop'}});
 await contexts[0].request.post(origin+'/api/channels/'+room+'/music',{headers,data:{action:'play',url:'https://youtu.be/abcdefghijk'}});
 await expect.poll(()=>b.evaluate(()=>youtubeVolumes.at(-1))).toBeGreaterThan(55);
 await setSpeaking(true);await expect.poll(()=>b.evaluate(()=>youtubeVolumes.at(-1))).toBeLessThan(24);
 await setSpeaking(false);await expect.poll(()=>b.evaluate(()=>youtubeVolumes.at(-1))).toBeGreaterThan(55);
 await b.locator('#settings-button').click();const option=b.locator('[name=ducking]');await expect(option).toBeChecked();await expect(b.locator('[name=duckingAmount]')).toHaveValue('65');
 await b.locator('[name=duckingAmount]').fill('50');await option.uncheck();await setSpeaking(true);await expect.poll(()=>b.evaluate(()=>lastCall.ducking.target)).toBe(1);
 await b.screenshot({path:'artifacts/recursos-chamada/atenuacao-desktop.png'});await b.setViewportSize({width:390,height:844});await b.screenshot({path:'artifacts/recursos-chamada/atenuacao-390.png'});
 await b.reload();await b.locator('#settings-button').click();await expect(b.locator('[name=ducking]')).not.toBeChecked();await expect(b.locator('[name=duckingAmount]')).toHaveValue('50');
 expect(errors).toEqual([]);console.log('PASS ducking chamada: sinal de fala remoto, soundboard/música, ganho base intacto, voz intacta, mute/deafen, configuração e persistência desktop/390×844.');
}finally{await browser.close();await server.close();rmSync(dir,{recursive:true,force:true});}
