import {test} from 'node:test';
import assert from 'node:assert/strict';
import policy from '../desktop/capture-audio.cjs';
import {Call} from '../public/call.js';
test('Windows: áudio exige consentimento e build com isolamento; nunca retorna loopback comum',()=>{
 for(const release of ['10.0.19041','10.0.19045','10.0.26100'])assert.equal(policy.windowsCaptureAudio({requested:true,release,include:true}),'loopbackWithoutChrome');
 for(const data of [{requested:false,release:'10.0.26100',include:true},{requested:true,release:'10.0.26100',include:false},{requested:true,release:'10.0.18363',include:true},{requested:true,release:'desconhecido',include:true}])assert.equal(policy.windowsCaptureAudio(data),undefined);
});
test('Captura nativa rejeita trilha sem isolamento confirmado e preserva a imagem',async()=>{
 const oldWindow=globalThis.window,oldNavigator=Object.getOwnPropertyDescriptor(globalThis,'navigator');
 try{
  globalThis.window={rodaMedia:{}};
  let stopped=false,removed=false;
  const track={getSettings:()=>({deviceId:'loopback'}),stop:()=>{stopped=true;}};
  const stream={getAudioTracks:()=>[track],removeTrack:t=>{assert.equal(t,track);removed=true;}};
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{userAgent:'Windows NT Electron/44.7.0',mediaDevices:{getDisplayMedia:async()=>stream}}});
  const call={settings:{screenAudio:true},videoConstraints:()=>({}),toast:()=>{}};
  assert.equal(await Call.prototype.acquireScreen.call(call),stream);assert.ok(stopped&&removed);
  stopped=removed=false;track.getSettings=()=>({deviceId:'loopbackWithoutChrome'});
  await Call.prototype.acquireScreen.call(call);assert.ok(!stopped&&!removed);
  // Native picker guarantees isolation even when Chromium omits device metadata.
  globalThis.window.rodaMedia.screenAudioMode='exclude-roda';track.getSettings=()=>({});
  await Call.prototype.acquireScreen.call(call);assert.ok(!stopped&&!removed);
 }finally{globalThis.window=oldWindow;if(oldNavigator)Object.defineProperty(globalThis,'navigator',oldNavigator);else delete globalThis.navigator;}
});
