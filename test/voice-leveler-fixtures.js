// Shared deterministic inputs for the real worklet in Node and OfflineAudioContext.
export function voiceFixture(kind,rate=48000){
 const seconds=kind==='quiet'?6:3,length=seconds*rate,input=new Float32Array(length);
 const db=kind==='noise'?-65:kind==='loud'?-10:-40,amplitude=10**(db/20);
 let seed=12345;
 for(let i=0;i<length;i++){
  if(kind==='noise'){seed=(1664525*seed+1013904223)>>>0;input[i]=(seed/2**32*2-1)*Math.sqrt(3)*amplitude;continue;}
  if(kind==='quiet'&&i%Math.round(rate*.6)>=rate*.4)continue;
  input[i]=Math.SQRT2*amplitude*Math.sin(2*Math.PI*300*i/rate);
 }
 return input;
}
export function voiceMeasurement(kind,input,output,rate=48000){
 let a=0,b=0,count=0,peak=0,error=0;
 for(let i=0;i<output.length;i++){
  peak=Math.max(peak,Math.abs(output[i]));error=Math.max(error,Math.abs(output[i]-input[i]));
  if(kind==='quiet'&&(i<rate*4||i%Math.round(rate*.6)>=rate*.4))continue;
  a+=input[i]**2;b+=output[i]**2;count++;
 }
 const inputDb=10*Math.log10(a/count),outputDb=10*Math.log10(b/count);
 return {inputDb,outputDb,gainDb:outputDb-inputDb,peak,error};
}
