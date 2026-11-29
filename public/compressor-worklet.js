// Feed-forward voice compressor. No make-up gain: output gain never exceeds 1.
// A peak ceiling follows it, on or off: a microphone volume above 100% would otherwise clip the voice sent.
const CEILING=.98;
class VoiceCompressor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.enabled=!!options.processorOptions?.enabled;
    this.gainDb=0;this.limit=1;
    this.attack=Math.exp(-1/(sampleRate*.003));
    this.release=Math.exp(-1/(sampleRate*.15));
    this.port.onmessage=event=>{this.enabled=!!event.data.enabled;};
  }
  process(inputs,outputs) {
    const input=inputs[0],output=outputs[0];
    if(!input?.length)return true;
    if(!this.enabled)this.gainDb=0;
    for(let i=0;i<output[0].length;i++){
      let peak=0;for(let c=0;c<input.length;c++)peak=Math.max(peak,Math.abs(input[c][i]));
      let gain=1;
      if(this.enabled){
        const db=20*Math.log10(Math.max(peak,1e-9)),over=db+18;
        // 12 dB soft knee around -18 dBFS, 4:1 above the knee.
        const target=over<=-6?0:over>=6?-.75*over:-.75*(over+6)*(over+6)/24;
        const smoothing=target<this.gainDb?this.attack:this.release;
        this.gainDb=smoothing*this.gainDb+(1-smoothing)*target;
        gain=Math.pow(10,this.gainDb/20);
      }
      // Instant when the sample would pass the ceiling, then released; below it nothing changes.
      this.limit=Math.min(1-(1-this.limit)*this.release,peak*gain>CEILING?CEILING/(peak*gain):1);
      for(let c=0;c<output.length;c++)output[c][i]=input[Math.min(c,input.length-1)][i]*gain*this.limit;
    }
    return true;
  }
}
registerProcessor('roda-voice-compressor',VoiceCompressor);
