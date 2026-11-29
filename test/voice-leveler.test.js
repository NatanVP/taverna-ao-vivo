import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {voiceFixture,voiceMeasurement} from './voice-leveler-fixtures.js';

function processor(rate=48000,enabled=true){
 const path=new URL('../public/leveler-worklet.js',import.meta.url);assert.ok(existsSync(path),'nivelador implementado');
 let Processor;runInNewContext(readFileSync(path,'utf8'),{sampleRate:rate,AudioWorkletProcessor:class{constructor(){this.port={};}},registerProcessor:(name,value)=>{assert.equal(name,'roda-voice-leveler');Processor=value;}});
 return new Processor({processorOptions:{enabled}});
}
function render(node,channels){
 const output=channels.map(channel=>new Float32Array(channel.length));
 for(let start=0;start<channels[0].length;start+=128){const inputs=channels.map(channel=>channel.subarray(start,start+128)),outputs=output.map(channel=>channel.subarray(start,start+128));assert.equal(node.process([inputs],[outputs]),true);}
 return output;
}
for(const kind of ['quiet','noise','loud','disabled'])test(`Voice leveler: ${kind} meets the received audio level criterion`,()=>{
 const input=voiceFixture(kind),output=render(processor(48000,kind!=='disabled'),[input])[0],result=voiceMeasurement(kind,input,output);
 if(kind==='quiet')assert.ok(result.outputDb>=-24&&result.outputDb<=-16,JSON.stringify(result));
 if(kind==='noise')assert.ok(result.gainDb<=3,JSON.stringify(result));
 if(kind==='loud')assert.ok(Math.abs(result.gainDb)<=1,JSON.stringify(result));
 if(kind==='disabled')assert.equal(result.error,0);
 assert.ok(result.peak<=1);
});
// Index of the first sample where b differs from a*scale; -1 if none. Avoids deepEqual diffs of huge arrays.
function mismatch(a,b,scale=1){for(let i=0;i<a.length;i++)if(Math.abs(a[i]*scale-b[i])>1e-6)return i;return -1;}
test('Voice leveler shares stereo gain and resets adaptation when disabled',()=>{
 const node=processor(),input=voiceFixture('quiet'),half=input.map(v=>v*.5);render(node,[input]);
 node.port.onmessage({data:{enabled:false}});const disabled=render(node,[input,half]);assert.equal(mismatch(input,disabled[0]),-1);assert.equal(mismatch(half,disabled[1]),-1);
 node.port.onmessage({data:{enabled:true}});const same=render(node,[input,input]),fresh=render(processor(),[input])[0];
 assert.equal(mismatch(fresh,same[0]),-1,'reativado começa do zero, como um nó novo');assert.equal(mismatch(same[0],same[1]),-1);
 const linked=render(processor(),[input,half]);assert.equal(mismatch(linked[0],linked[1],.5),-1,'mesmo ganho nos dois canais');
});
