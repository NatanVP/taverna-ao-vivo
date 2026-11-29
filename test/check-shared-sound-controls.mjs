import {chromium,expect} from '@playwright/test';
import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createRoda} from '../server/index.js';
const dir=mkdtempSync(join(tmpdir(),'roda-resize-')),server=await createRoda({dataDir:dir,requireInvite:false}),origin=await server.listen(0),browser=await chromium.launch({headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
try{
 const context=await browser.newContext({viewport:{width:1440,height:900}});await context.request.post(origin+'/api/register',{headers:{Origin:origin,'X-Roda-Request':'1'},data:{username:'resize',name:'Resize',password:'testing123'}});const p=await context.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(origin);await expect(p.locator('#app')).toBeVisible();

 const wav=Buffer.alloc(44+40*96000);wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(48000,24);wav.writeUInt32LE(96000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);
 await p.evaluate(async()=>{const {openSoundboard}=await import('/soundboard.js');const api=async(path,method='GET')=>{const r=await fetch('/api'+path,{method,headers:{'X-Roda-Request':'1'}});if(!r.ok)throw Error('API '+r.status);return r.json();};openSoundboard({api,me:await api('/me'),call:{stopSound(){}},toast:console.log,modal:()=>{const d=document.querySelector('#modal');d.showModal();return document.querySelector('#modal-content');}});});
 await p.getByLabel('Adicionar arquivo de som').setInputFiles({name:'audio-longo.wav',mimeType:'audio/wav',buffer:wav});await expect(p.getByLabel('Início do trecho')).toBeVisible();await p.getByLabel('Início do trecho').fill('17');await p.getByLabel('Nome do som',{exact:true}).fill('Trecho do grupo');await p.getByRole('button',{name:'Salvar para todos'}).click();await expect(p.locator('.sound-library')).toContainText('Trecho do grupo');
 const bctx=await browser.newContext();await bctx.request.post(origin+'/api/register',{headers:{Origin:origin,'X-Roda-Request':'1'},data:{username:'amigo',name:'Amigo',password:'testing123'}});const sounds=await(await bctx.request.get(origin+'/api/sounds')).json();expect(sounds).toHaveLength(1);expect(sounds[0].duration).toBe(5);const audio=await bctx.request.get(origin+'/api/sounds/'+sounds[0].id+'/audio');expect(audio.status()).toBe(200);expect((await audio.body()).length).toBe(480044);
 expect((await bctx.request.delete(origin+'/api/sounds/'+sounds[0].id,{headers:{Origin:origin,'X-Roda-Request':'1'}})).status()).toBe(403);
 expect((await context.request.post(origin+'/api/sounds',{headers:{Origin:origin,'X-Roda-Request':'1','Content-Type':'audio/wav','X-Sound-Name':'longo'},data:wav})).status()).toBe(201);
 await p.reload();expect((await(await context.request.get(origin+'/api/sounds')).json()).some(s=>s.name==='Trecho do grupo')).toBe(true);

 await context.grantPermissions(['microphone','camera']);await bctx.grantPermissions(['microphone','camera']);const bp=await bctx.newPage();await bp.goto(origin);
 for(const page of [p,bp]){await page.evaluate(async()=>{const {Call}=await import('/call.js');const play=Call.prototype.playSharedSound;Call.prototype.playSharedSound=function(...args){window.lastSoundCall=this;return play.apply(this,args);};});await page.locator('#voices button').first().click();await expect(page.locator('#call-controls')).toBeVisible();}
 const channels=await(await context.request.get(origin+'/api/channels')).json(),room=channels.find(c=>c.kind==='voice').id;
 const author=await(await context.request.get(origin+'/api/me')).json();
 expect((await context.request.post(origin+'/api/sounds/'+sounds[0].id+'/play',{headers:{Origin:origin,'X-Roda-Request':'1'},data:{room}})).status()).toBe(200);
 for(const page of [p,bp])await expect.poll(()=>page.evaluate(()=>window.lastSoundCall?.boardSounds?.size)).toBe(1);
 expect(await p.evaluate(id=>lastSoundCall.boardSounds.get(id).gain.gain.value,author.id)).toBeCloseTo(.65);
 await bp.evaluate(id=>lastSoundCall.setListening(id,{soundVolume:25}),author.id);expect(await bp.evaluate(id=>lastSoundCall.boardSounds.get(id).gain.gain.value,author.id)).toBeCloseTo(.1625);
 await bp.evaluate(id=>lastSoundCall.setListening(id,{soundsMuted:true}),author.id);expect(await bp.evaluate(id=>lastSoundCall.boardSounds.get(id).gain.gain.value,author.id)).toBe(0);expect(await bp.evaluate(id=>lastSoundCall.listening(id).volume,author.id)).toBe(100);
 await context.request.post(origin+'/api/sounds/stop',{headers:{Origin:origin,'X-Roda-Request':'1'},data:{room}});for(const page of [p,bp])await expect.poll(()=>page.evaluate(()=>lastSoundCall.boardSounds.size)).toBe(0);
 console.log('PASS: emitter and receiver hear separate sound, per-person 25% volume and mute preserve voice, stop reaches both.');
 expect(errors).toEqual([]);console.log('PASS: 40-second source trimmed at 17s to selected duration; shared authenticated library; author removal permissions; longer audio accepted.');
}finally{await browser.close();await server.close();rmSync(dir,{recursive:true,force:true});}
