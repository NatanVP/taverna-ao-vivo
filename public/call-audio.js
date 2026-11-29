import { LocalDucking } from './call-ducking.js';
import { createNoiseFilter, noiseEngine, blockedNoise, browserNoiseFallback, rememberNoiseFailure, noiseChanged, noiseNames } from './noise-filter.js';
// Processamento local: nenhuma amostra é enviada ao servidor HTTP.
export class Microphone {
  constructor(raw, settings, activity, failed = () => {}) {
    this.failed = failed;
    this.initializationCanceled=new Promise(resolve=>{this.cancelInitialization=resolve;});
    this.raw = raw;
    this.noiseFailures = new Set();
    this.noiseGeneration = 0;
    this.settings = settings;
    this.context = new AudioContext({sampleRate:48000});
    this.source = this.context.createMediaStreamSource(raw);
    this.gain = this.context.createGain();
    this.analyser = this.context.createAnalyser();
    this.analyser.fftSize = 1024;
    this.gate = this.context.createGain();
    this.destination = this.context.createMediaStreamDestination();
    this.source.connect(this.gain).connect(this.analyser).connect(this.gate).connect(this.destination);
    this.stream = this.destination.stream;
    this.stream.rodaRelease = () => this.close();
    this.samples = new Float32Array(this.analyser.fftSize);
    this.lastVoice = 0;
    this.active = false;
    this.activity = activity;
    this.configure(settings);
    this.timer = setInterval(() => this.measure(), 80);
  }
  async start() {
    await this.context.resume();
    await this.context.audioWorklet.addModule('/compressor-worklet.js');
    if(this.closed)throw new Error('Microfone encerrado.');
    this.compressor=new AudioWorkletNode(this.context,'roda-voice-compressor',{processorOptions:{enabled:!!this.settings.compressor}});
    this.gain.disconnect();this.gain.connect(this.compressor).connect(this.analyser);
    this.compressor.addEventListener('processorerror',()=>{
      if(this.closed||!this.compressor)return;
      this.gain.disconnect();this.compressor.disconnect();this.compressor=null;this.gain.connect(this.analyser);
      this.failed('O compressor falhou e foi desligado. O microfone continua funcionando.');
    });
    await this.switchNoise(noiseEngine(this.settings));
    if(this.closed)throw new Error('Microfone encerrado.');
    return this.stream;
  }
  detachNoise() {
    this.source.disconnect();this.filter?.dispose();this.filter=null;this.source.connect(this.gain);
  }
  async enableBrowserNoise(generation) {
    const track=this.raw.getAudioTracks()[0];
    try { await track.applyConstraints({noiseSuppression:true,echoCancellation:true});const state=track.getSettings();if(state.noiseSuppression!==true||state.echoCancellation!==true)throw new Error('Supressão não confirmada'); }
    catch {
      // Only the source changes: the destination track (mute/PTT/peer senders) stays put.
      const raw=await navigator.mediaDevices.getUserMedia({audio:{deviceId:this.settings.micDevice?{exact:this.settings.micDevice}:undefined,noiseSuppression:true,echoCancellation:true,autoGainControl:this.settings.autoGain,channelCount:1},video:false});
      if(this.closed||generation!==this.noiseGeneration){release(raw);return;}
      const state=raw.getAudioTracks()[0]?.getSettings();if(state?.noiseSuppression!==true||state?.echoCancellation!==true){release(raw);throw new Error('Supressão não confirmada');}
      const source=this.context.createMediaStreamSource(raw),old=this.raw;
      this.source.disconnect();this.source=source;this.raw=raw;source.connect(this.gain);release(old);
    }
  }
  async switchNoise(engine) {
    while(!this.closed) {
      const generation=++this.noiseGeneration;let initializing=true,rejectFailure;
      this.effectiveEngine=null;noiseChanged();
      if(engine==='standard') {
        this.detachNoise();
        let available=true;
        if(browserNoiseFallback(this.settings)||this.noiseFailures.size) {
          try { await this.enableBrowserNoise(generation); }
          catch { available=false;if(!this.closed)this.failed('Não foi possível ativar a supressão do navegador. O microfone continua ligado; tente novamente nas configurações.'); }
        }
        if(this.closed||generation!==this.noiseGeneration)return;
        this.effectiveEngine=available?'standard':'unavailable';noiseChanged();return;
      }
      const failed=new Promise((_,reject)=>{rejectFailure=reject;});
      // Mark as handled even when a factory fails before returning its readiness promise.
      failed.catch(()=>{});
      let reason='error';
      const fail=type=>{if(this.closed||generation!==this.noiseGeneration)return;reason=type==='overload'?'overload':'error';rejectFailure(new Error('Filtro indisponível'));if(!initializing)void this.fallbackNoise(engine,reason);};
      try {
        const filter=await createNoiseFilter(this.context,engine,fail).catch(error=>{reason='load';throw error;});
        if(this.closed||generation!==this.noiseGeneration){filter.dispose();return;}
        this.filter=filter;filter.node.addEventListener('processorerror',fail);
        await Promise.race([filter.ready,failed,this.initializationCanceled.then(()=>{throw new Error('Microfone encerrado.');})]);
        if(this.closed||generation!==this.noiseGeneration){filter.dispose();return;}
        this.source.disconnect();this.source.connect(filter.node).connect(this.gain);
        initializing=false;this.effectiveEngine=engine;noiseChanged();return;
      } catch {
        if(this.closed||generation!==this.noiseGeneration)return;
        this.detachNoise();engine=this.nextNoise(engine,reason);
      }
    }
  }
  nextNoise(engine,reason) {
    this.noiseFailures.add(engine);
    // A filter that could not be loaded says nothing about the device: skip it now, try again next time.
    if(reason!=='load')rememberNoiseFailure(this.settings,engine);
    const next=engine==='deepfilter'&&!blockedNoise(this.settings).includes('rnnoise')?'rnnoise':'standard',name=noiseNames[engine],to=noiseNames[next];
    this.failed(reason==='load'?`Não foi possível carregar ${name}; usando ${to} por enquanto.`:`${name} ${reason==='overload'?'estava pesado':'falhou'} neste aparelho; trocamos para ${to}.`);
    return next;
  }
  fallbackNoise(engine,reason) {
    if(this.closed||this.noiseFailures.has(engine)||this.effectiveEngine!==engine)return this.noiseTask;
    this.effectiveEngine=null;this.detachNoise();
    const next=this.nextNoise(engine,reason);
    this.noiseTask=this.switchNoise(next);return this.noiseTask;
  }
  configure(settings) {
    this.settings = settings;
    this.gain.gain.value = Number(settings.inputVolume) / 100;
    this.compressor?.port.postMessage({enabled:!!settings.compressor});
    if (!settings.voiceActivity || settings.ptt) this.gate.gain.value = 1;
  }
  measure() {
    this.analyser.getFloatTimeDomainData(this.samples);
    const rms = Math.sqrt(this.samples.reduce((sum, value) => sum + value * value, 0) / this.samples.length);
    this.level = Math.max(-100, 20 * Math.log10(rms || 0.00001));
    if (this.level > Number(this.settings.sensitivity)) this.lastVoice = performance.now();
    const voice = performance.now() - this.lastVoice < 220;
    const gate = !this.settings.voiceActivity || this.settings.ptt || voice;
    this.gate.gain.setTargetAtTime(gate ? 1 : 0, this.context.currentTime, 0.015);
    const active = voice && this.stream.getAudioTracks()[0]?.enabled;
    if (active !== this.active) { this.active = active; this.activity(active); }
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    this.noiseGeneration++;
    this.cancelInitialization();
    clearInterval(this.timer);
    this.filter?.dispose();this.filter=null;
    this.raw.getTracks().forEach(track => track.stop());
    this.stream.getTracks().forEach(track => track.stop());
    this.context.close().catch(() => {});
  }
}

const COMPRESSOR_MAKEUP_EXPONENT = 0.6, DECIBELS_PER_AMPLITUDE_DECADE = 20;
const PLAYBACK_LIMITER = {threshold:-3,knee:0,ratio:20,attack:0.003,release:0.15};
export class Playback {
  constructor() { this.nodes = new Map(); this.ducking=new LocalDucking(); }
  async start(outputDevice = '') {
    if (!this.context) {
      this.context = new AudioContext();
      const context=this.context;
      this.levelerReady=(async()=>{
        try{await context.audioWorklet.addModule('/leveler-worklet.js');return true;}catch{return false;}
      })();
      this.master = this.context.createGain(); this.limiter = this.context.createDynamicsCompressor();
      for (const [key, value] of Object.entries(PLAYBACK_LIMITER)) this.limiter[key].value = value;
      // Cancel Chromium's automatic makeup gain below the hard knee.
      const makeupDb = -PLAYBACK_LIMITER.threshold * (1 - 1 / PLAYBACK_LIMITER.ratio) * COMPRESSOR_MAKEUP_EXPONENT;
      this.master.gain.value = 10 ** (-makeupDb / DECIBELS_PER_AMPLITUDE_DECADE);
      this.master.connect(this.limiter).connect(this.context.destination);
    }
    this.hasLeveler=await this.levelerReady;
    await this.context.resume();
    if (this.context.setSinkId) await this.context.setSinkId(outputDevice);
  }
  attach(key, stream, volume, level = true, media = false) {
    if (!this.context || !stream.getAudioTracks().length) return false;
    let item = this.nodes.get(key);
    if (item && (item.stream !== stream || item.media !== media)) { this.detach(key); item = null; }
    if (!item) {
      const source = this.context.createMediaStreamSource(stream), gain = this.context.createGain();
      const leveler=this.hasLeveler?new AudioWorkletNode(this.context,'roda-voice-leveler',{processorOptions:{enabled:level}}):null;
      if(leveler)source.connect(leveler).connect(gain);else source.connect(gain);
      const attenuation=media?this.ducking.stage(this.context):null;
      if(attenuation)gain.connect(attenuation.gain).connect(this.master);else gain.connect(this.master);
      item = { source, leveler, gain, stream, level, media, attenuation }; this.nodes.set(key, item);
    }
    if(item.level!==level){item.leveler?.port.postMessage({enabled:level});item.level=level;}
    item.gain.gain.setTargetAtTime(volume, this.context.currentTime, 0.015);
    return true;
  }
  detach(key) {
    const item = this.nodes.get(key);
    if (item) { item.source.disconnect(); item.leveler?.disconnect(); item.gain.disconnect(); item.attenuation?.dispose(); this.nodes.delete(key); }
  }
  prune(keys) { for (const key of this.nodes.keys()) if (!keys.has(key)) this.detach(key); }
  close() {
    for (const key of this.nodes.keys()) this.detach(key);
    this.master?.disconnect(); this.limiter?.disconnect(); this.master = this.limiter = null;
    this.ducking.update(false,{});
    this.context?.close().catch(() => {}); this.context = null; this.levelerReady = null; this.hasLeveler = false;
  }
}

export function release(stream) {
  stream?.rodaRelease?.();
  stream?.getTracks().forEach(track => track.stop());
}
