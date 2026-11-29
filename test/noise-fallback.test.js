import {test} from 'node:test';import assert from 'node:assert/strict';import {noiseEngine,noiseChanged,rememberNoiseFailure} from '../public/noise-filter.js';
const state=(noiseEngine,blocked=[])=>({noise:true,noiseEngine,noiseFallback:{blocked}});
test('DeepFilterNet pesado desce a RNNoise e RNNoise falho desce ao navegador',()=>{
 assert.equal(noiseEngine(state('deepfilter',['deepfilter'])),'rnnoise');
 assert.equal(noiseEngine(state('deepfilter',['deepfilter','rnnoise'])),'standard');
 assert.equal(noiseEngine(state('rnnoise',['rnnoise'])),'standard');
});
test('decisão só desce, não afeta Padrão/desligado e ignora bloqueios inválidos',()=>{
 assert.equal(noiseEngine(state('standard',['deepfilter','rnnoise'])),'standard');
 assert.equal(noiseEngine({...state('deepfilter',['deepfilter']),noise:false}),'standard');
 assert.equal(noiseEngine(state('deepfilter',['standard','desconhecido'])),'deepfilter');
 assert.equal(noiseEngine(state('rnnoise',['deepfilter'])),'rnnoise');
});
test('só a queda gravada leva a decisão no aviso; troca de estado não sobrescreve com cópia antiga',()=>{
 const events=[],store=new Map([['roda-media',JSON.stringify({outputVolume:'90',noiseFallback:{blocked:['deepfilter']}})]]);
 globalThis.window={dispatchEvent:e=>events.push(e.detail)};globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
 const settings={noise:true,noiseEngine:'deepfilter',noiseFallback:{blocked:[]}};
 noiseChanged();assert.deepEqual(events,[null]);
 rememberNoiseFailure(settings,'rnnoise');
 assert.deepEqual(events.at(-1),{blocked:['deepfilter','rnnoise']});assert.deepEqual(settings.noiseFallback,events.at(-1));
 assert.deepEqual(JSON.parse(store.get('roda-media')),{outputVolume:'90',noiseFallback:{blocked:['deepfilter','rnnoise']}});
 delete globalThis.window;delete globalThis.localStorage;
});
