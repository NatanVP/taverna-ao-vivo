import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Playback} from '../public/call-audio.js';
import {Call} from '../public/call.js';

function stubGlobal(t,key,value){
 if(globalThis[key]===value)return;
 const previous=Object.getOwnPropertyDescriptor(globalThis,key);
 Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});
 t.after(()=>{if(previous)Object.defineProperty(globalThis,key,previous);else delete globalThis[key];});
}
class AudioNode {
 constructor(kind){this.kind=kind;this.connections=[];this.gain={value:1,setTargetAtTime:value=>{this.gain.value=value;}};}
 connect(node){this.connections.push(node);return node;}
 disconnect(){this.connections=[];this.disconnected=true;}
}
class AudioContext {
 constructor(){this.destination=new AudioNode('destination');this.created=[];this.currentTime=0;this.modules=[];this.audioWorklet={addModule:async path=>{this.modules.push(path);}};}
 createGain(){const node=new AudioNode('gain');this.created.push(node);return node;}
 createDynamicsCompressor(){const node=new AudioNode('limiter');for(const key of ['threshold','knee','ratio','attack','release'])node[key]={value:0};this.created.push(node);return node;}
 createMediaStreamSource(){const node=new AudioNode('source');this.created.push(node);return node;}
 async resume(){}
 async setSinkId(id){this.sinkId=id;}
 async close(){this.closed=true;}
}
class AudioWorkletNode extends AudioNode {
 constructor(context,name,options){super('leveler');this.name=name;this.options=options;this.messages=[];this.port={postMessage:message=>this.messages.push(message)};context.created.push(this);}
}
const stream=()=>({getAudioTracks:()=>[{}]});
test('Playback mixes participants through one limiter and reuses it on route changes',async t=>{
 stubGlobal(t,'AudioContext',AudioContext);stubGlobal(t,'AudioWorkletNode',AudioWorkletNode);
 const playback=new Playback();await playback.start();
 playback.attach('a',stream(),3.5);playback.attach('b',stream(),1);
 const context=playback.context,a=playback.nodes.get('a'),b=playback.nodes.get('b');
 assert.equal(a.source.connections[0],a.leveler);assert.equal(a.leveler.name,'roda-voice-leveler');assert.deepEqual(a.leveler.options.processorOptions,{enabled:true});assert.deepEqual(a.leveler.connections,[a.gain]);assert.equal(a.gain.gain.value,3.5);
 const bus=a.gain.connections[0];assert.notEqual(bus,context.destination);assert.equal(b.gain.connections[0],bus);
 const limiter=bus.connections[0];assert.equal(limiter.kind,'limiter');assert.deepEqual(limiter.connections,[context.destination]);
 assert.ok(Math.abs(bus.gain.value-.8213)<.001);assert.equal(limiter.knee.value,0);assert.equal(limiter.ratio.value,20);
 assert.ok(limiter.threshold.value>=-4&&limiter.threshold.value<=-3);
 assert.ok(limiter.attack.value>=.002&&limiter.attack.value<=.003);
 assert.ok(limiter.release.value>=.1&&limiter.release.value<=.25);
 const count=context.created.length;await playback.start('speaker');assert.equal(context.created.length,count);assert.equal(context.sinkId,'speaker');assert.deepEqual(context.modules,['/leveler-worklet.js']);
 playback.close();assert.ok(context.closed);assert.ok(a.leveler.disconnected&&b.leveler.disconnected);assert.ok(bus.disconnected&&limiter.disconnected);assert.equal(playback.context,null);
 assert.ok(!Object.values(playback).includes(bus)&&!Object.values(playback).includes(limiter));assert.equal(playback.nodes.size,0);
 await playback.start();assert.notEqual(playback.context,context);playback.close();
});
test('Playback rejects missing audio and disconnects replaced, detached and pruned streams',async t=>{
 stubGlobal(t,'AudioContext',AudioContext);stubGlobal(t,'AudioWorkletNode',AudioWorkletNode);
 const playback=new Playback();assert.equal(playback.attach('a',stream(),1),false);await playback.start();
 assert.equal(playback.attach('silent',{getAudioTracks:()=>[]},1),false);assert.equal(playback.nodes.size,0);
 const first=stream();playback.attach('a',first,1);const old=playback.nodes.get('a');
 playback.attach('a',first,2,false);assert.equal(playback.nodes.get('a'),old);assert.equal(old.gain.gain.value,2);assert.deepEqual(old.leveler.messages,[{enabled:false}]);
 playback.attach('a',first,2,false);assert.equal(old.leveler.messages.length,1);
 playback.attach('a',first,2,true);assert.deepEqual(old.leveler.messages.at(-1),{enabled:true});
 playback.attach('a',stream(),1);assert.ok(old.source.disconnected&&old.leveler.disconnected&&old.gain.disconnected);
 playback.attach('b',stream(),1);const a=playback.nodes.get('a'),b=playback.nodes.get('b');
 playback.prune(new Set(['b']));assert.ok(a.source.disconnected&&a.leveler.disconnected&&a.gain.disconnected);assert.equal(playback.nodes.size,1);
 playback.detach('b');assert.ok(b.source.disconnected&&b.leveler.disconnected&&b.gain.disconnected);playback.close();playback.close();
});

test('Playback bypasses unavailable or rejected worklets and attempts loading once per context',async t=>{
 stubGlobal(t,'AudioWorkletNode',AudioWorkletNode);
 for(const available of [false,true]){
  let attempts=0;
  stubGlobal(t,'AudioContext',class extends AudioContext {constructor(){super();this.audioWorklet=available?{addModule:async()=>{attempts++;throw new Error('indisponível');}}:undefined;}});
  const playback=new Playback();await playback.start();await playback.start();
  assert.equal(attempts,available?1:0);playback.attach('a',stream(),1);
  const item=playback.nodes.get('a');assert.deepEqual(item.source.connections,[item.gain]);assert.deepEqual(item.gain.connections,[playback.master]);playback.close();
 }
});

class PeerConnection {
 constructor(){this.iceConnectionState='new';this.connectionState='new';this.restarts=0;}
 restartIce(){this.restarts++;}
 addTransceiver(){}
 close(){this.iceConnectionState=this.connectionState='closed';}
}
function peer(t){
 stubGlobal(t,'RTCPeerConnection',PeerConnection);
 const call={closePeer:Call.prototype.closePeer,config:{},selfId:'a',peers:new Map(),streams:()=>[],render(){},room:'room',settings:{},viewers:new Map(),watching:new Set(),announce(){},stopSound(){},playback:{close(){}},container:{replaceChildren(){}},changed(){}};
 const p=Call.prototype.makePeer.call(call,'b','user',{});
 const state=value=>{p.pc.iceConnectionState=value;p.pc.oniceconnectionstatechange();};
 return {call,p,state};
}
test('ICE restarts once after four continuous seconds disconnected',t=>{
 t.mock.timers.enable({apis:['setTimeout']});const {p,state}=peer(t);
 state('disconnected');t.mock.timers.tick(3000);state('disconnected');t.mock.timers.tick(999);assert.equal(p.pc.restarts,0);
 t.mock.timers.tick(1);assert.equal(p.pc.restarts,1);state('disconnected');t.mock.timers.tick(8000);assert.equal(p.pc.restarts,1);
});
test('ICE cancels recovery on connected/completed and allows a new outage',t=>{
 t.mock.timers.enable({apis:['setTimeout']});const {p,state}=peer(t);
 for(const recovered of ['connected','completed']){state('disconnected');t.mock.timers.tick(3999);state(recovered);assert.equal(p.iceRestartTimer,null);t.mock.timers.tick(4000);assert.equal(p.pc.restarts,0);}
 state('disconnected');t.mock.timers.tick(4000);assert.equal(p.pc.restarts,1);
 state('connected');state('disconnected');t.mock.timers.tick(4000);assert.equal(p.pc.restarts,2);
});
test('ICE failed restarts immediately without duplicating pending or completed recovery',t=>{
 t.mock.timers.enable({apis:['setTimeout']});const {p,state}=peer(t);
 state('disconnected');t.mock.timers.tick(2000);state('failed');assert.equal(p.pc.restarts,1);
 t.mock.timers.tick(4000);state('failed');assert.equal(p.pc.restarts,1);
 state('connected');state('failed');assert.equal(p.pc.restarts,2);
 state('connected');state('disconnected');t.mock.timers.tick(4000);state('failed');assert.equal(p.pc.restarts,3);
});
test('ICE retries after a restart renegotiated (checking) and failed again',t=>{
 t.mock.timers.enable({apis:['setTimeout']});const {p,state}=peer(t);
 state('failed');state('checking');state('failed');assert.equal(p.pc.restarts,2);
 state('checking');state('disconnected');t.mock.timers.tick(4000);assert.equal(p.pc.restarts,3);
});
test('ICE recovery is canceled when closed, a participant leaves or the call ends',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 for(const action of ['closed','peer-left','leave']){
  const {call,p,state}=peer(t);state('disconnected');t.mock.timers.tick(2000);
  if(action==='closed'){p.pc.close();state('closed');}
  if(action==='peer-left')await Call.prototype.handle.call(call,{type:'peer-left',peerId:'b'});
  if(action==='leave')Call.prototype.leave.call(call,false);
  assert.equal(p.iceRestartTimer,null,action);t.mock.timers.tick(8000);assert.equal(p.pc.restarts,0,action);
 }
});
