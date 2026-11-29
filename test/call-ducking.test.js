import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Call} from '../public/call.js';
function fixture(){const track={readyState:'live',muted:false,enabled:true},stream={getAudioTracks:()=>[track]};return Object.assign(Object.create(Call.prototype),{room:'sala',settings:{ducking:true,duckingAmount:'65',outputVolume:'100'},deafened:false,preferences:{},peers:new Map([['a',{userId:'ana',media:{speaking:true,mic:true},streams:new Map([['mic',stream]]),labels:new Map([['mic','mic']])}],['b',{userId:'bia',media:{speaking:true,mic:true},streams:new Map([['mic',stream]]),labels:new Map([['mic','mic']])}]]),ducking:{update(active,settings){this.active=active;this.settings=settings;}}});}
test('Atenuação considera apenas voz remota audível e fala simultânea',()=>{
 const c=fixture();c.syncDucking();assert.equal(c.ducking.active,true);
 c.peers.get('a').media.speaking=false;c.syncDucking();assert.equal(c.ducking.active,true);
 c.preferences.bia={muted:true};c.syncDucking();assert.equal(c.ducking.active,false);
 c.preferences.bia={volume:0};c.syncDucking();assert.equal(c.ducking.active,false);
 c.preferences.bia={};c.deafened=true;c.syncDucking();assert.equal(c.ducking.active,false);
 c.deafened=false;c.settings.outputVolume='0';c.syncDucking();assert.equal(c.ducking.active,false);
 c.settings.outputVolume='100';c.room=null;c.syncDucking();assert.equal(c.ducking.active,false);
});

import {LocalDucking} from '../public/call-ducking.js';
test('Ganhos separados: ataque/retorno suaves, limite, desligar e liberar nós',()=>{
 let now=0;const d=new LocalDucking(()=>now),calls=[],node={gain:{value:1,setTargetAtTime(...args){calls.push(args);}},disconnect(){this.closed=true;}},context={currentTime:2,createGain:()=>node};
 const stage=d.stage(context);d.update(true,{duckingAmount:'65'});assert.equal(d.factor,1);assert.deepEqual(calls.at(-1),[.35,2,.06]);
 now=60;assert.ok(d.factor>.58&&d.factor<.6);const started=d.started;d.update(true,{duckingAmount:'65'});assert.equal(d.started,started);
 now=600;assert.ok(d.factor>.35&&d.factor<.351);d.update(false,{duckingAmount:'65'});assert.deepEqual(calls.at(-1),[1,2,.3]);
 now=900;assert.ok(d.factor>.75&&d.factor<.77);d.update(true,{ducking:false});assert.equal(d.target,1);
 d.update(true,{duckingAmount:'200'});assert.equal(d.target,0);d.update(true,{duckingAmount:'NaN'});assert.equal(d.target,.35);d.update(true,{duckingAmount:'-50'});assert.equal(d.target,1);
 stage.dispose();assert.equal(d.stages.size,0);assert.equal(node.closed,true);
});

test('Voz interrompida ou desabilitada deixa de acionar atenuação',()=>{
 const c=fixture(),track=c.peers.get('a').streams.get('mic').getAudioTracks()[0];
 track.muted=true;c.syncDucking();assert.equal(c.ducking.active,false);
 track.muted=false;track.enabled=false;c.syncDucking();assert.equal(c.ducking.active,false);
 track.enabled=true;c.syncDucking();assert.equal(c.ducking.active,true);
});
