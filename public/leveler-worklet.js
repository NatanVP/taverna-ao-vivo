// Receive-side speech gain: linked channels, held during silence. It only attenuates to keep a sample that its own
// gain would push past the ceiling (a shout right after a quiet voice was levelled).
const CEILING=.98, CEILING_RELEASE_SECONDS=.15;
const BLOCK_SECONDS=.01, SPEECH_THRESHOLD_DB=-50, NOISE_MARGIN_DB=10, INITIAL_NOISE_DB=-70;
const NOISE_RISE_DB_PER_SECOND=1, SPEECH_SECONDS=.5, TARGET_DB=-20, MAX_GAIN_DB=24;
const GAIN_RISE_DB_PER_SECOND=12, GAIN_FALL_DB_PER_SECOND=24, DB_PER_DECADE=20, MIN_RMS=1e-9;
class VoiceLeveler extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.enabled=!!options.processorOptions?.enabled;
    this.blockSize=Math.round(sampleRate*BLOCK_SECONDS);
    this.blockSeconds=this.blockSize/sampleRate;
    this.smoothing=Math.exp(-this.blockSeconds/SPEECH_SECONDS);
    this.release=Math.exp(-1/(sampleRate*CEILING_RELEASE_SECONDS));
    this.reset();
    this.port.onmessage=event=>{this.enabled=!!event.data.enabled;if(!this.enabled)this.reset();};
  }
  reset() {
    this.count=0;this.energy=0;this.noiseDb=INITIAL_NOISE_DB;this.speechDb=null;
    this.gainDb=0;this.targetDb=0;this.stepDb=0;this.limit=1;
  }
  measure() {
    const db=DB_PER_DECADE*Math.log10(Math.max(Math.sqrt(this.energy/this.blockSize),MIN_RMS));
    const speech=db>SPEECH_THRESHOLD_DB&&db>this.noiseDb+NOISE_MARGIN_DB;
    this.noiseDb=db<this.noiseDb?db:Math.min(db,this.noiseDb+NOISE_RISE_DB_PER_SECOND*this.blockSeconds);
    this.count=0;this.energy=0;this.stepDb=0;this.targetDb=this.gainDb;
    if(!speech)return;
    this.speechDb=this.speechDb===null?db:this.smoothing*this.speechDb+(1-this.smoothing)*db;
    const desired=Math.min(MAX_GAIN_DB,Math.max(0,TARGET_DB-this.speechDb));
    const rate=desired>this.gainDb?GAIN_RISE_DB_PER_SECOND:GAIN_FALL_DB_PER_SECOND;
    this.targetDb=this.gainDb+Math.max(-rate*this.blockSeconds,Math.min(rate*this.blockSeconds,desired-this.gainDb));
    this.stepDb=(this.targetDb-this.gainDb)/this.blockSize;
  }
  process(inputs,outputs) {
    const input=inputs[0],output=outputs[0];
    if(!input?.length)return true;
    if(!this.enabled){this.reset();for(let c=0;c<output.length;c++)output[c].set(input[Math.min(c,input.length-1)]);return true;}
    for(let i=0;i<output[0].length;i++){
      let energy=0,peak=0;for(let c=0;c<input.length;c++){energy+=input[c][i]*input[c][i];peak=Math.max(peak,Math.abs(input[c][i]));}
      this.energy+=energy/input.length;
      this.gainDb=this.stepDb>=0?Math.min(this.targetDb,this.gainDb+this.stepDb):Math.max(this.targetDb,this.gainDb+this.stepDb);
      const gain=Math.pow(10,this.gainDb/DB_PER_DECADE);
      this.limit=Math.min(1-(1-this.limit)*this.release,peak*gain>CEILING?CEILING/(peak*gain):1);
      for(let c=0;c<output.length;c++)output[c][i]=input[Math.min(c,input.length-1)][i]*gain*this.limit;
      // The measured block controls a ramp over the next block, without buffering audio.
      if(++this.count===this.blockSize)this.measure();
    }
    return true;
  }
}
registerProcessor('roda-voice-leveler',VoiceLeveler);
