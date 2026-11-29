import {chromium,expect} from '@playwright/test';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRoda} from '../server/index.js';
import {validAvatarGif} from '../server/image-format.js';
const dir=mkdtempSync(join(tmpdir(),'roda-updates-')),server=await createRoda({dataDir:dir,requireInvite:false}),origin=await server.listen(0);
const browser=await chromium.launch({headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--auto-select-desktop-capture-source=Entire screen','--enable-usermedia-screen-capturing']});
try{
const ctx=await browser.newContext({permissions:['microphone','camera'],viewport:{width:1280,height:900}}),headers={Origin:origin,'X-Roda-Request':'1'};
expect((await ctx.request.post(origin+'/api/register',{headers,data:{username:'tester',name:'Tester',password:'testing123'}})).status()).toBe(201);
const gif=Buffer.from('47494638396101000100800000000000ffffff21f904000a0000002c00000000010001000002024401002c00000000010001000002024c01003b','hex');expect(validAvatarGif(gif)).toBe(true);expect(validAvatarGif(gif.subarray(0,-1))).toBe(false);
expect((await ctx.request.put(origin+'/api/profile/photo',{headers:{...headers,'Content-Type':'image/gif'},data:gif})).status()).toBe(200);
const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(origin);await expect(p.locator('#app')).toBeVisible();
await p.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=20;c.toBlob(b=>{const d=new DataTransfer();d.items.add(new File([b],'print.png',{type:'image/png'}));document.querySelector('#message-input').dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true}));});});
await expect(p.locator('#attachment-preview')).toContainText('print.png');await p.locator('#composer button[type=submit]').click();await expect(p.locator('.chat-image')).toBeVisible();await expect.poll(()=>p.locator('.chat-image').evaluate(i=>i.naturalWidth)).toBe(20);
await p.locator('#voices button').first().click();await expect(p.locator('#call-controls')).toBeVisible();
await expect(p.locator('.tile-avatar img').first()).toBeVisible();const size=await p.locator('.video-tile').first().evaluate(t=>({tile:t.clientWidth,avatar:t.querySelector('.tile-avatar').clientWidth}));expect(size.avatar).toBeGreaterThan(size.tile*.9);
const channels=await(await ctx.request.get(origin+'/api/channels')).json(),room=channels.find(c=>c.kind==='voice').id;
const command=(data)=>ctx.request.post(origin+'/api/channels/'+room+'/music',{headers,data});
expect((await command({action:'play',url:'https://evil.example/watch?v=abcdefghijk'})).status()).toBe(400);
expect((await command({action:'play',url:'https://youtu.be/abcdefghijk'})).status()).toBe(200);await expect(p.locator('.music-panel')).toBeVisible();
await p.evaluate(()=>{window.youtubePlayCount=0;window.YT={Player:class{constructor(slot,options){queueMicrotask(()=>{options.events.onReady();options.events.onError({data:150});});}destroy(){}setVolume(){}mute(){}unMute(){}getCurrentTime(){return 0;}seekTo(){}playVideo(){window.youtubePlayCount++;}pauseVideo(){}}};});
await p.getByRole('button',{name:'Ouvir música',exact:true}).click();await expect(p.locator('.music-panel [role=status]')).toContainText('bloqueou a reprodução');const plays=await p.evaluate(()=>youtubePlayCount);await command({action:'resume'});expect(await p.evaluate(()=>youtubePlayCount)).toBe(plays);

await command({action:'play',url:'https://youtu.be/ABCDEFGHIJK'});const state=await(await command({action:'pause'})).json();expect(state.playing).toBe(false);expect(state.queue.length).toBe(1);
const resumed=await(await command({action:'resume'})).json(),again=await(await command({action:'resume'})).json();expect(again.updatedAt).toBe(resumed.updatedAt);
const advanced=await(await command({action:'ended',trackId:state.current.id})).json();expect(advanced.current.videoId).toBe('ABCDEFGHIJK');expect((await(await command({action:'ended',trackId:state.current.id})).json()).current.id).toBe(advanced.current.id);
await command({action:'stop'});await expect(p.locator('.music-panel')).not.toBeVisible();
const wav=Buffer.alloc(16044);wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(16000,40);
const upload=await(await ctx.request.post(origin+'/api/channels/'+room+'/files',{headers:{...headers,'Content-Type':'application/octet-stream','X-File-Name':'tone.wav'},data:wav})).json();
const range=await ctx.request.get(origin+'/api/files/'+upload.id+'/audio',{headers:{Range:'bytes=0-43'}});expect(range.status()).toBe(206);expect(range.headers()['content-type']).toContain('audio/wav');
expect((await command({action:'play',fileId:upload.id})).status()).toBe(200);await p.getByRole('button',{name:'Ouvir música',exact:true}).click();await expect.poll(()=>p.locator('.music-panel audio').evaluate(a=>a.duration)).toBe(1);await command({action:'stop'});
await p.evaluate(()=>{const original=navigator.mediaDevices.getDisplayMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getDisplayMedia=options=>{window.captureOptions=options;return original(options);};});
await p.locator('#camera-toggle').click();await p.locator('#screen-toggle').click();expect(await p.evaluate(()=>captureOptions.audio)).toMatchObject({restrictOwnAudio:true,autoGainControl:false,noiseSuppression:false,echoCancellation:false});await expect(p.locator('.videos.has-screen')).toBeVisible();await expect(p.locator('.video-tile[data-media=camera]:visible')).toHaveCount(1);await expect(p.locator('.video-tile.focused[data-media=screen]')).toHaveCount(1);
await p.screenshot({path:'artifacts/call-updates-desktop.png'});await p.setViewportSize({width:390,height:844});await expect.poll(()=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await p.screenshot({path:'artifacts/call-updates-mobile.png'});
await p.locator('#leave-call').click();expect((await command({action:'stop'})).status()).toBe(403);expect(errors).toEqual([]);console.log('PASS GIF preserved, truncated GIF rejected, clipboard image upload/preview, full avatar, music membership/queue/idempotent end/resume, camera + screen, mobile width.');
}finally{await browser.close();await server.close();rmSync(dir,{recursive:true,force:true});}
