// The voice never leaves a worklet above full scale, however much gain was added before it.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const RATE=48000,CEILING=.98;
function processor(file,enabled){
 let Processor;runInNewContext(readFileSync(new URL('../public/'+file,import.meta.url),'utf8'),{sampleRate:RATE,AudioWorkletProcessor:class{constructor(){this.port={};}},registerProcessor:(_,value)=>{Processor=value;}});
 return new Processor({processorOptions:{enabled}});
}
function render(node,channels){
 const output=channels.map(c=>new Float32Array(c.length));
 for(let start=0;start+128<=channels[0].length;start+=128)node.process([channels.map(c=>c.subarray(start,start+128))],[output.map(c=>c.subarray(start,start+128))]);
 return output;
}
const sine=(amplitude,seconds,frequency=1000)=>Float32Array.from({length:Math.round(RATE*seconds/128)*128},(_,i)=>amplitude*Math.sin(2*Math.PI*frequency*i/RATE));
const peak=data=>data.reduce((m,v)=>Math.max(m,Math.abs(v)),0);
// Share of the 3rd harmonic relative to the tone, over whole cycles: hard clipping creates it.
function third(data){const at=f=>{let re=0,im=0;for(let i=0;i<data.length;i++){const a=2*Math.PI*f*i/RATE;re+=data[i]*Math.cos(a);im+=data[i]*Math.sin(a);}return Math.hypot(re,im);};return at(3000)/at(1000);}

for(const enabled of [false,true])test(`voz enviada com ganho alto não passa do teto nem distorce (compressor ${enabled?'ligado':'desligado'})`,()=>{
 const output=render(processor('compressor-worklet.js',enabled),[sine(1.6,1)])[0];
 assert.ok(peak(output)<=CEILING+1e-6,'pico '+peak(output));
 assert.ok(third(output.subarray(RATE/2))<.02,'3º harmônico '+third(output.subarray(RATE/2)));
 if(!enabled)assert.ok(peak(output.subarray(RATE/2))>.9,'continua alto');
});
test('abaixo do teto o limitador não altera o som, inclusive depois de um trecho alto',()=>{
 const node=processor('compressor-worklet.js',false),quiet=sine(.5,1);
 assert.deepEqual([...render(node,[quiet])[0]],[...quiet]);
 render(node,[sine(1.6,.2)]);const after=render(node,[sine(.5,2)])[0];
 assert.ok(after.subarray(RATE).every((v,i)=>Math.abs(v-quiet[i%quiet.length])<1e-3));
});
test('os dois canais recebem o mesmo ganho',()=>{
 const loud=sine(1.6,.5),half=loud.map(v=>v/2),[a,b]=render(processor('compressor-worklet.js',false),[loud,half]);
 assert.ok(a.every((v,i)=>Math.abs(v/2-b[i])<1e-6));
});
test('grito logo depois de voz baixa nivelada não estoura na recepção',()=>{
 const node=processor('leveler-worklet.js',true);render(node,[sine(.03,4,220)]);
 const shout=render(node,[sine(.9,.5,220)])[0];
 assert.ok(peak(shout)<=CEILING+1e-6,'pico '+peak(shout));
});
