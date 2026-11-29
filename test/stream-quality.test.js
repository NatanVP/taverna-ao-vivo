import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Call} from '../public/call.js';
const settings={screenBitrate:'16',screenFps:'60',videoBitrate:'8',fps:'30',audioBitrate:'128',contentHint:'detail'};
function sender(track){let parameters={encodings:[{}]};return {track,getParameters:()=>structuredClone(parameters),async setParameters(p){parameters=p;}};}
function fixture(){
 const video={kind:'video',stop(){},applyConstraints(){throw Error('Não alterar track compartilhado');}},audio={kind:'audio',stop(){}},stream={getTracks:()=>[video,audio]};
 const call=Object.assign(Object.create(Call.prototype),{settings:{...settings},screen:stream,room:'sala',peers:new Map(),viewers:new Map(),watching:new Set(),send(){},render(){},announce(){},streams(){return this.screen?[{label:'screen',stream:this.screen}]:[];}});
 for(let i=0;i<5;i++){const senders=[];call.peers.set('p'+i,{id:'p'+i,userId:'u'+i,pc:{addTrack(t){const s=sender(t);senders.push(s);return s;},getSenders:()=>senders,removeTrack(s){s.track=null;}}});}
 return call;
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));
test('Watch envia preferência opcional e não muda sinal antigo sem escolha',()=>{
 const call=fixture(),sent=[];call.send=m=>sent.push(m.signal);
 call.watch('p0');assert.deepEqual(sent.pop(),{watch:true});
 call.setWatchQuality('p0','economic');assert.deepEqual(sent.pop(),{watch:true,watchQuality:'economic'});
 call.setWatchQuality('p0','standard');assert.deepEqual(sent.pop(),{watch:true,watchQuality:'standard'});
});
test('Seis participantes: cada sender conserva seu teto, fonte nova e cliente antigo',async()=>{
 const call=fixture();
 for(const p of call.peers.values())await call.signal(p,{watch:true,...(p.id==='p0'?{watchQuality:'economic'}:p.id==='p1'?{watchQuality:'standard'}:{})});
 await settle();
 const check=()=>{for(const p of call.peers.values())for(const s of p.pc.getSenders()){if(!s.track)continue;const e=s.getParameters().encodings[0];assert.equal(e.maxBitrate,s.track.kind==='audio'?128000:p.id==='p0'?2000000:16000000,p.id);if(s.track.kind==='video')assert.equal(e.maxFramerate,p.id==='p0'?15:60);}};
 check();
 const next={kind:'video',stop(){}};call.removeStream('screen',true);call.addStream('screen',{getTracks:()=>[next]});await settle();check();
 await call.signal(call.peers.get('p0'),{watch:true,watchQuality:'standard'});await settle();assert.equal(call.peers.get('p0').pc.getSenders().find(s=>s.track).getParameters().encodings[0].maxFramerate,60);
 await call.signal(call.peers.get('p0'),{watch:true,watchQuality:'invalid'});await settle();assert.equal(call.peers.get('p0').pc.getSenders().find(s=>s.track).getParameters().encodings[0].maxFramerate,60);
});
test('Perfil econômico nunca aumenta teto menor do anfitrião nem altera câmera/voz',async()=>{
 const call=fixture(),p=call.peers.get('p0');p.watchQuality='economic';call.settings.screenBitrate='1';call.settings.screenFps='10';
 const v=sender({kind:'video'});await call.setQuality(v,'screen',p);assert.deepEqual(v.getParameters().encodings[0],{maxBitrate:1000000,maxFramerate:10});
 await call.setQuality(v,'camera',p);assert.equal(v.getParameters().encodings[0].maxBitrate,8000000);
});
