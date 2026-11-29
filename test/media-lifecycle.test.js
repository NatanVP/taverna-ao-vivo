import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Call } from '../public/call.js';

test('Sair antes de conceder permissão encerra a captura tardia e não entra na sala',async()=>{
  globalThis.window={addEventListener(){}};globalThis.localStorage={getItem(){return null;}};
  Object.defineProperty(globalThis,'navigator',{value:{mediaDevices:{}},configurable:true});
  const sent=[];const call=new Call({send:d=>sent.push(d),toast(){},user(){},container:{replaceChildren(){}},changed(){}});
  let resolve;call.acquireMic=()=>new Promise(r=>resolve=r);let stopped=false;
  const track={stop(){stopped=true;}};const stream={getTracks:()=>[track],getAudioTracks:()=>[track]};
  const joining=call.join('sala',{iceServers:[]});call.leave();resolve(stream);await joining;
  assert.equal(stopped,true);assert.equal(call.mic,null);assert.equal(call.room,null);assert.equal(sent.some(d=>d.type==='join'),false);
});

test('Câmera pendente da chamada anterior não é adicionada a uma nova chamada',async()=>{
  const call=new Call({send(){},toast(){},user(){},container:{replaceChildren(){}},changed(){}});call.room='antiga';
  let resolve;let stopped=false;const pending=call.capture('camera',()=>new Promise(r=>resolve=r));call.leave(false);call.room='nova';
  resolve({getTracks:()=>[{stop(){stopped=true;}}]});await pending;
  assert.equal(stopped,true);assert.equal(call.camera,null);
});

test('Troca de câmera: o bloco fica durante a troca e é redesenhado se nenhuma câmera abrir',async()=>{
  const draws=[];const call=new Call({send(){},toast(){},user(){},container:{replaceChildren(){}},changed(){}});
  call.room='sala';call.camera={getTracks:()=>[],getVideoTracks:()=>[{getSettings:()=>({})}]};
  call.removeStream=()=>{call.camera=null;draws.push(call.switchingCamera);};call.render=()=>draws.push(call.switchingCamera);
  call.acquireCamera=async()=>{throw new Error('sem câmera');};
  await assert.rejects(call.switchCamera(),/Não foi possível trocar a câmera/);
  assert.equal(draws[0],true);assert.equal(draws.at(-1),false);
});
