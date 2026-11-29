// Local UI tones; never connected to the microphone or outgoing media stream.
export class CallSounds {
  async unlock(){try{this.context ||= new AudioContext();await this.context.resume();}catch{}}
  tone(frequency,start,settings,peak=.075){const ctx=this.context,osc=ctx.createOscillator(),gain=ctx.createGain();osc.type='sine';osc.frequency.value=frequency;gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(peak*Math.min(1,Number(settings.outputVolume??100)/100),start+.012);gain.gain.exponentialRampToValueAtTime(.0001,start+.13);osc.connect(gain).connect(ctx.destination);osc.start(start);osc.stop(start+.14);osc.onended=()=>{osc.disconnect();gain.disconnect();};}
  sink(settings){const ctx=this.context;if(ctx.setSinkId&&this.sinkId!==settings.outputDevice){this.sinkId=settings.outputDevice;ctx.setSinkId(this.sinkId||'').catch(()=>{});}}
  play(kind,settings={},deafened=false){
    if(settings.callSounds===false||deafened)return;
    const ctx=this.context;if(!ctx||ctx.state!=='running')return;
    const tones={join:[523,784],leave:[659,392],mute:[440,294],unmute:[392,587]}[kind];if(!tones)return;
    if(performance.now()-(this.last??-Infinity)<100)return;this.last=performance.now();
    this.sink(settings);tones.forEach((frequency,i)=>this.tone(frequency,ctx.currentTime+i*.105,settings));
  }
  // Incoming DM call: two short double-chimes every two seconds until stopped.
  startRing(settings={}){
    this.stopRing();
    const ring=()=>{const ctx=this.context;if(!ctx||ctx.state!=='running')return;this.sink(settings);for(const [at,frequency] of [[0,660],[.16,880],[.55,660],[.71,880]])this.tone(frequency,ctx.currentTime+at,settings,.12);};
    ring();this.ringTimer=setInterval(ring,2000);
  }
  stopRing(){clearInterval(this.ringTimer);this.ringTimer=null;}
}
