import { watchQuality, setSenderQuality, streamQualityControl } from './stream-quality.js';
import { noiseEngine, browserNoiseFallback } from './noise-filter.js';
import { openCallFullscreen, closeCallFullscreen, releaseCallControls, syncFullscreenButtons, isCallFullscreen } from './call-fullscreen.js';
import {CallSounds} from './call-sounds.js';
import { CallRecording } from './call-recording.js';
import { includeLinuxAudio } from './call-loopback.js';
import { cameraBackground } from './call-background.js';
import { Microphone, Playback, release } from './call-audio.js';
import { icon } from './call-controls.js';
const ICE_RESTART_DELAY = 4000;
const $ = (tag, text, cls) => {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};
export class Call {
  constructor({ send, toast, user, container, changed, self = () => ({ avatar: '🌿' }), paintAvatar = (node, profile) => { node.textContent = profile.avatar || '◌'; } }) {
    Object.assign(this, { send, toast, user, container, changed, self, paintAvatar });
    this.peers = new Map();
    this.sounds = new CallSounds();
    this.room = null;
    this.joining = false;
    this.selfId = null;
    this.deafened = false;
    this.generation = 0;
    this.pendingCapture = new Set();
    this.pendingMicrophones = new Set();
    // Screen shares go only to people who asked to watch (peerId → userId); watching = streams this client opened.
    this.viewers = new Map(); this.watching = new Set(); this.watchUser = null;
    this.playback = new Playback(); this.ducking=this.playback.ducking; this.preferences = {}; this.speaking = false; this.focus = null;
    try { this.preferences = JSON.parse(localStorage.getItem("roda-listening") || "{}"); } catch {}
    this.settings = {
      callSounds: true, height: "1080", background: "none", backgroundImage: "", allowClips: false,
      screenHeight: "1080", screenFps: "60", videoBitrate: "8", screenBitrate: "16", audioBitrate: "128",
      inputVolume: "100", outputVolume: "100", mobileVoiceBoost: "175", echo: true, autoGain: false, compressor: false, voiceLeveler: true, ducking: true, duckingAmount: "65", voiceActivity: false, sensitivity: "-45",
      screenAudio: true, contentHint: "detail", viewerDisplay: "eye", viewerSize: "28", viewerOpacity: "20", mirror: true, hideSelf: false, pttKey: "Space",
      fps: "30",
      noise: true, noiseEngine: "standard",
      ptt: false,
      micDevice: "", autoHeadset: !!globalThis.window?.rodaCall?.postMessage,
      cameraDevice: "", cameraFacing: "user",
      outputDevice: "",
    };
    try {
      Object.assign(
        this.settings,
        JSON.parse(localStorage.getItem("roda-media") || "{}"),
      );
    } catch {}
    window.addEventListener("keydown", (e) => {
      if (
        e.code === this.settings.pttKey &&
        !e.repeat &&
        this.settings.ptt &&
        this.room &&
        !["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(e.target.tagName) &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        this.setMicEnabled(true);
      }
    });
    window.addEventListener("keyup", (e) => {
      if (e.code === this.settings.pttKey && this.settings.ptt) this.setMicEnabled(false);
    });
    window.addEventListener("blur", () => {
      if (this.settings.ptt) this.setMicEnabled(false);
    });
  }
  async configure(data) {
    const previous = { ...this.settings };
    Object.assign(this.settings, data);
    this.settings.inputVolume = String(Math.min(200, Math.max(0, Number(this.settings.inputVolume) || 0)));
    this.settings.mobileVoiceBoost = String(Math.min(300, Math.max(100, Number(this.settings.mobileVoiceBoost) || 175)));
    this.settings.outputVolume = String(Math.min(400, Math.max(0, Number(this.settings.outputVolume) || 0)));
    localStorage.setItem('roda-media', JSON.stringify(this.settings));
    const errors = [];
    if (this.room) {
      try { await this.playback.start(this.settings.outputDevice); } catch (e) { errors.push('Saída de áudio: '+e.message); }
      if (this.mic && ['micDevice','noise','noiseEngine','noiseFallback','echo','autoGain'].some(k=>previous[k]!==this.settings[k])) {
        try { await this.capture('mic',()=>this.acquireMic(),true); } catch(e){this.settings.noiseEngine=previous.noiseEngine;this.settings.noise=previous.noise;localStorage.setItem('roda-media',JSON.stringify(this.settings));errors.push('Microfone: '+e.message);}
      }
      this.mic?.rodaMicrophone?.configure(this.settings);
      if (this.camera && (['cameraDevice','cameraFacing','background','backgroundImage'].some(k=>previous[k]!==this.settings[k]) || this.settings.background!=='none' && ['height','fps'].some(k=>previous[k]!==this.settings[k]))) {
        try { await this.capture('camera',()=>this.acquireCamera(),true); } catch(e){ errors.push('Câmera: '+e.message); }
      }
      for (const name of ['camera','screen']) {
        const track=this[name]?.getVideoTracks()[0];
        if (track) try { await track.applyConstraints(this.videoConstraints(name)); track.contentHint=name==='screen'?this.settings.contentHint:'motion'; } catch(e){errors.push('Qualidade: '+e.message);}
      }
      for(const p of this.peers.values())for(const sender of p.pc.getSenders()){
        const own=this.streams().find(s=>s.stream.getTracks().includes(sender.track));
        if(own)try{await this.setQuality(sender,own.label,p);}catch(e){errors.push('Transmissão: '+e.message);}
      }
    }
    if (this.settings.ptt) this.setMicEnabled(false);
    this.announce();
    if(errors.length)this.toast([...new Set(errors)].join(' · '));
    return errors;
  }
  videoConstraints(name) {
    const height=Number(name==='screen'?this.settings.screenHeight:this.settings.height);
    return {height:height?{ideal:height}:undefined,frameRate:{ideal:Number(name==='screen'?this.settings.screenFps:this.settings.fps)}};
  }
  async acquireMic() {
    const raw = await navigator.mediaDevices.getUserMedia({audio:{
      deviceId:this.settings.micDevice?{exact:this.settings.micDevice}:undefined,
      echoCancellation:browserNoiseFallback(this.settings)||this.settings.echo,noiseSuppression:noiseEngine(this.settings)==='standard'&&this.settings.noise,channelCount:1,autoGainControl:this.settings.autoGain
    },video:false});
    let processor;
    try {
      processor=new Microphone(raw,this.settings,active=>{if(this.mic===processor.stream&&this.room){this.speaking=active;this.announce();}},message=>this.toast(message));
      this.pendingMicrophones.add(processor);
      processor.stream.rodaMicrophone=processor;
      return await processor.start();
    } catch(e){ processor?.close(); release(raw); throw e; }
    finally {this.pendingMicrophones.delete(processor);}
  }
  async acquireCamera() {
    const raw=await navigator.mediaDevices.getUserMedia({video:{...this.videoConstraints('camera'),deviceId:this.settings.cameraDevice?{exact:this.settings.cameraDevice}:undefined,facingMode:this.settings.cameraDevice?undefined:(this.requireCameraFacing?{exact:this.settings.cameraFacing}:{ideal:this.settings.cameraFacing||'user'})},audio:false});
    return cameraBackground(raw,this.settings,e=>{if(this.camera?.rodaOriginal===raw)this.removeStream('camera');this.toast('Efeito de câmera: '+e.message);});
  }
  async acquireScreen() {
    if (!navigator.mediaDevices?.getDisplayMedia) throw new Error('O compartilhamento da tela deste aparelho ainda não está disponível no app Android. Você pode assistir à tela dos amigos.');
    const stream = await navigator.mediaDevices.getDisplayMedia({video:this.videoConstraints('screen'),audio:this.settings.screenAudio?{restrictOwnAudio:true,echoCancellation:false,noiseSuppression:false,autoGainControl:false}:false,systemAudio:'include',surfaceSwitching:'include',selfBrowserSurface:'exclude'});
    if(window.rodaMedia?.screenAudioMode==='exclude-roda'||(/Electron\//.test(navigator.userAgent||'')&&/Windows NT/.test(navigator.userAgent||''))){
      const audio=stream.getAudioTracks();
      for(const track of audio){
        const settings=track.getSettings();
        // The 0.3.1 native picker only grants loopbackWithoutChrome. Chromium can
        // omit or anonymize getSettings fields; their absence is not a failed capture.
        const nativeIsolated=window.rodaMedia?.screenAudioMode==='exclude-roda';
        if(!nativeIsolated&&settings.deviceId!=='loopbackWithoutChrome'&&settings.restrictOwnAudio!==true){
          stream.removeTrack(track);track.stop();
          this.toast('Áudio da transmissão desativado: não foi possível confirmar a exclusão do som do TAV.');
        }
      }
    }
    return this.settings.screenAudio ? includeLinuxAudio(stream,this.toast) : stream;
  }
  async join(room, config) {
    void this.sounds?.unlock();
    if (!navigator.mediaDevices)
      throw new Error("Microfone e câmera exigem HTTPS ou localhost.");
    if (this.room || this.joining) this.leave();
    if (!this.rejoining) this.manualVoice = null;
    const generation = ++this.generation;
    this.joining = true;
    this.pendingRoom = room;
    this.config = config;
    this.playback.start(this.settings.outputDevice).catch(e=>this.toast("Saída de áudio: "+e.message));
    this.changed();
    try {
      // Mic kept alive through a socket drop (see leave keepMic): reuse it, the OS may refuse a new capture in background.
      const kept = this.mic?.getAudioTracks()[0]?.readyState === 'live' ? this.mic : null;
      if (!kept) this.dropMic();
      const stream = kept || await this.acquireMic();
      if (this.generation !== generation) {
        release(stream);
        return;
      }
      this.mic = stream;
      if (this.settings.ptt || this.deafened)
        this.mic.getAudioTracks().forEach((t) => (t.enabled = false));
    } catch (e) {
      this.toast(
        "Entrando sem microfone. Você pode ativá-lo depois: " + e.message,
      );
    }
    if (this.generation !== generation) return;
    try {
      this.send({ type: "join", room });
    } catch (e) {
      this.leave(false);
      throw e;
    }
  }
  dropMic() { release(this.mic); this.mic = null; }
  // Voice options changed by hand during this call: the automatic headset adjustment leaves them alone.
  noteManual(keys) { if (this.room || this.joining || this.rejoining) for (const key of keys) (this.manualVoice ||= new Set()).add(key); }
  // Numbers about the call, for audio that drops with the screen off. Loaded only once a call starts.
  startDiagnostics() { const generation=this.generation;import('./call-diagnostics.js').then(m=>{if(this.generation===generation&&this.room&&!this.diagnostics)this.diagnostics=m.recordCall(this);}).catch(()=>{}); }
  leave(notify = true, { keepMic = false } = {}) {
    closeCallFullscreen(this.container);
    if(this.room)this.sounds?.play('leave',this.settings);
    if (notify && (this.room || this.joining)) {
      try {
        this.send({ type: "leave" });
      } catch {}
    }
    this.generation++;
    this.diagnostics?.stop(); this.diagnostics=null;
    for(const microphone of this.pendingMicrophones||[])microphone.close();
    this.pendingMicrophones?.clear();
    this.room = null;
    this.joining = false;
    this.pendingRoom = null;
    for (const p of this.peers.values()) this.closePeer(p);
    this.peers.clear();
    this.viewers.clear(); this.watching.clear();
    for (const name of keepMic && this.mic ? ["camera", "screen"] : ["mic", "camera", "screen"]) {
      release(this[name]);
      this[name] = null;
    }
    this.recording?.stop(); this.playback.close(); this.speaking=false; this.focus=null; this.stopSound();
    releaseCallControls(); this.container.replaceChildren();
    this.changed();
  }
  closePeer(p) { clearTimeout(p.iceRestartTimer); p.iceRestartTimer = null; p.pc.close(); }
  streams() {
    return ["mic", "camera", "screen"]
      .filter((k) => this[k])
      .map((label) => ({ label, stream: this[label] }));
  }
  state() {
    return {
      type: "media",
      mic: !!this.mic?.getAudioTracks()[0]?.enabled,
      camera: !!this.camera,
      screen: !!this.screen,
      speaking: !!this.speaking && !!this.mic?.getAudioTracks()[0]?.enabled, deafened: this.deafened, recording: !!this.recording, allowClips: !!this.settings.allowClips, viewers: this.screen ? this.viewers.size : 0,
    };
  }
  announce() {
    if (this.room) {
      try {
        this.send(this.state());
      } catch {}
    }
    this.changed();
    this.render();
  }
  async handle(d) {
    if (d.type === "joined") {
      if (!this.joining || this.pendingRoom !== d.room) return;
      this.room = d.room;
      this.sounds?.play('join',this.settings);
      this.joining = false;
      this.pendingRoom = null;
      for (const peer of d.peers)
        this.autoWatch(this.makePeer(peer.peerId, peer.userId, peer.media));
      this.announce();
      this.startDiagnostics?.();
    } else if (d.type === "peer-joined" && this.room) {
      if(!this.peers.has(d.peerId))this.sounds?.play('join',this.settings,this.deafened);
      this.makePeer(d.peerId, d.userId);
      this.announce();
    } else if (d.type === "peer-left") {
      if(this.peers.has(d.peerId))this.sounds?.play('leave',this.settings,this.deafened);
      const leaving = this.peers.get(d.peerId); if (leaving) this.closePeer(leaving);
      this.peers.delete(d.peerId);
      this.watching.delete(d.peerId);
      if (this.viewers.delete(d.peerId)) this.shareViewers();
      this.render();
    } else if (d.type === "media") {
      const p = this.peers.get(d.peerId);
      if (p) {
        p.media = d.media;
        if (!p.media.screen) { this.watching.delete(p.id); p.viewers = []; }
        this.autoWatch(p);
        this.render();
      }
    } else if (d.type === "signal" && this.room) {
      const p = this.peers.get(d.from) || this.makePeer(d.from, d.userId);
      p.queue = p.queue
        .then(() => this.signal(p, d.signal))
        .catch((e) =>
          this.toast("Falha na negociação da chamada: " + e.message),
        );
      await p.queue;
    }
  }
  makePeer(id, userId, media = {}) {
    if (this.peers.has(id)) return this.peers.get(id);
    const pc = new RTCPeerConnection({
      iceServers: this.config.iceServers,
      iceTransportPolicy: this.config.iceTransportPolicy,
    });
    const p = {
      pc,
      id,
      userId,
      media,
      polite: this.selfId.localeCompare(id) > 0,
      makingOffer: false,
      ignoreOffer: false,
      settingAnswer: false,
      streams: new Map(),
      labels: new Map(),
      candidates: [],
      iceRestartTimer: null, iceRestarted: false,
      queue: Promise.resolve(),
    };
    this.peers.set(id, p);
    pc.onicecandidate = ({ candidate }) => {
      if (candidate && this.room)
        this.send({
          type: "signal",
          to: id,
          signal: { candidate: candidate.toJSON() },
        });
    };
    // Elect one initial offerer so simultaneous joins do not discard freshly gathered ICE candidates during rollback.
    pc.onnegotiationneeded = async () => {
      if (p.polite && !pc.remoteDescription) return;
      try {
        p.makingOffer = true;
        await pc.setLocalDescription();
        this.sendDescription(p);
      } catch (e) {
        if (pc.connectionState !== "closed") this.toast(e.message);
      } finally {
        p.makingOffer = false;
      }
    };
    pc.ontrack = ({ streams, track }) => {
      for (const stream of streams) {
        p.streams.set(stream.id, stream);
        stream.onremovetrack = () => this.render();
        track.onmute = () => this.render();
        track.onunmute = () => this.render();
        track.onended = () => this.render();
      }
      this.render();
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "closed") { clearTimeout(p.iceRestartTimer); p.iceRestartTimer = null; }
      if (pc.connectionState === "failed")
        this.toast(
          `Não foi possível conectar com ${this.user(userId).name}. Confira a rede privada ou o servidor TURN.`,
        );
      this.render();
    };
    pc.oniceconnectionstatechange = () => {
      const state = pc.iceConnectionState;
      if (state !== "disconnected") { clearTimeout(p.iceRestartTimer); p.iceRestartTimer = null; }
      // A restart that renegotiated (checking) may fail again and deserves another try.
      if (state === "connected" || state === "completed" || state === "checking") p.iceRestarted = false;
      if (pc.connectionState === "closed" || state === "closed" || p.iceRestarted) return;
      if (state === "failed") { p.iceRestarted = true; pc.restartIce(); return; }
      if (state !== "disconnected" || p.iceRestartTimer !== null) return;
      p.iceRestartTimer = setTimeout(() => {
        p.iceRestartTimer = null;
        if (pc.iceConnectionState !== "disconnected" || pc.connectionState === "closed" || p.iceRestarted) return;
        p.iceRestarted = true; pc.restartIce();
      }, ICE_RESTART_DELAY);
    };
    let sending = 0;
    for (const { stream, label } of this.streams()) {
      if (label === "screen") continue;
      for (const track of stream.getTracks()) {
        const sender = pc.addTrack(track, stream);
        this.setQuality(sender, label, p).catch(() => {});
        sending++;
      }
    }
    // A receive-only participant must still initiate negotiation.
    if (!sending) {
      pc.addTransceiver("audio", { direction: "recvonly" });
      pc.addTransceiver("video", { direction: "recvonly" });
    }
    if (this.screen) queueMicrotask(() => this.shareViewers(p));
    this.render();
    return p;
  }
  // Watching: the viewer asks the streamer through the peer signal channel (the server relays it
  // without reading), and the streamer tells everyone who is watching.
  watch(peerId, on = true) {
    const p = this.peers.get(peerId); if (!p) return;
    if (on) this.watching.add(peerId); else this.watching.delete(peerId);
    this.send({ type: "signal", to: peerId, signal: { watch: on, ...(on&&p.receiveQuality?{watchQuality:p.receiveQuality}:{}) } });
    this.render();
  }
  setWatchQuality(peerId, quality) {
    const p=this.peers.get(peerId);if(!p)return;p.receiveQuality=watchQuality(quality);
    if(this.watching.has(peerId))this.watch(peerId);else this.render();
  }
  autoWatch(p) {
    if (this.watchUser && p.userId === this.watchUser && p.media?.screen) { this.watchUser = null; if (!this.watching.has(p.id)) this.watch(p.id); }
  }
  onWatch(p, on, quality) {
    p.watchQuality=watchQuality(quality);
    const tracks = this.screen?.getTracks() || [];
    if (on && this.screen) {
      if (!this.viewers.has(p.id)) {
        this.viewers.set(p.id, p.userId);
        for (const track of tracks) this.setQuality(p.pc.addTrack(track, this.screen), "screen", p).catch(() => {});
      }
      else for(const sender of p.pc.getSenders())if(tracks.includes(sender.track))this.setQuality(sender,"screen",p).catch(()=>{});
    } else if (this.viewers.delete(p.id)) {
      for (const sender of p.pc.getSenders()) if (tracks.includes(sender.track)) p.pc.removeTrack(sender);
    }
    this.shareViewers();
    this.announce();
  }
  shareViewers(only) {
    if (!this.room) return;
    const viewers = this.screen ? [...this.viewers.values()] : [];
    for (const p of only ? [only] : this.peers.values()) this.send({ type: "signal", to: p.id, signal: { viewers } });
  }
  sendDescription(p) {
    if (!this.room || p.pc.signalingState === "closed") return;
    this.send({
      type: "signal",
      to: p.id,
      signal: {
        description: p.pc.localDescription.toJSON(),
        streams: this.streams().map(({ label, stream }) => ({
          id: stream.id,
          label,
        })),
      },
    });
  }
  async signal(p, signal) {
    if (!signal || typeof signal !== "object") return;
    if (typeof signal.watch === "boolean") return this.onWatch(p, signal.watch, signal.watchQuality);
    if (Array.isArray(signal.viewers)) { p.viewers = signal.viewers.filter(id => typeof id === "string").slice(0, 5); return this.render(); }
    const pc = p.pc;
    if (signal.description) {
      const d = signal.description;
      if (!["offer", "answer"].includes(d.type) || typeof d.sdp !== "string")
        return;
      const ready =
        !p.makingOffer && (pc.signalingState === "stable" || p.settingAnswer);
      const collision = d.type === "offer" && !ready;
      p.ignoreOffer = !p.polite && collision;
      if (p.ignoreOffer) return;
      for (const s of signal.streams || [])
        if (["mic", "camera", "screen"].includes(s.label))
          p.labels.set(s.id, s.label);
      p.settingAnswer = d.type === "answer";
      try {
        await pc.setRemoteDescription(d);
      } finally {
        p.settingAnswer = false;
      }
      for (const candidate of p.candidates.splice(0))
        await pc.addIceCandidate(candidate);
      if (d.type === "offer") {
        await pc.setLocalDescription();
        this.sendDescription(p);
      }
      this.render();
      for (const sender of pc.getSenders()) {
        const own = this.streams().find(({ stream }) =>
          stream.getTracks().includes(sender.track),
        );
        if (own) await this.setQuality(sender, own.label, p).catch(() => {});
      }
    } else if (signal.candidate) {
      if (p.ignoreOffer) return;
      if (pc.remoteDescription) await pc.addIceCandidate(signal.candidate);
      else p.candidates.push(signal.candidate);
    }
  }
  setQuality(sender, label, peer) { return setSenderQuality(sender,label,this.settings,peer?.watchQuality); }
  addStream(name, stream) {
    this[name] = stream;
    for (const p of this.peers.values())
      if (name !== "screen" || this.viewers.has(p.id))
        for (const t of stream.getTracks()) this.setQuality(p.pc.addTrack(t, stream),name,p).catch(()=>{});
    if (name === "screen") this.shareViewers();
    this.announce();
  }
  // keepViewers: the source of a screen share changed; whoever watched keeps watching.
  removeStream(name, keepViewers = false) {
    const stream = this[name];
    this[name] = null;
    if(stream===this.recordingSource)this.recording?.stop();
    if (stream) {
      for (const p of this.peers.values())
        for (const sender of p.pc.getSenders())
          if (stream.getTracks().includes(sender.track))
            p.pc.removeTrack(sender);
      release(stream);
    }
    if (name === "screen" && !keepViewers) { this.viewers.clear(); this.shareViewers(); }
    // While swapping the source, announcing "no screen" would make watchers drop the stream.
    if (!keepViewers) this.announce();
  }
  setMicEnabled(enabled) {
    if (this.mic) {
      const before=this.mic.getAudioTracks().some(t=>t.enabled);
      if(before!==!!(enabled&&!this.deafened)&&!this.settings.ptt)this.sounds?.play(enabled&&!this.deafened?'unmute':'mute',this.settings);
      this.mic.getAudioTracks().forEach((t) => (t.enabled = enabled && !this.deafened));
      this.announce();
    }
  }
  async capture(name, acquire, replace = false) {
    if (this.pendingCapture.has(name)) return;
    const generation = this.generation;
    this.pendingCapture.add(name);
    try {
      const stream = await acquire();
      if (!this.room || this.generation !== generation) {
        release(stream);
        return;
      }
      if (name !== "mic")
        stream.getVideoTracks()[0].onended = () => {
          if (this[name] === stream) this.removeStream(name);
        };
      const old=this[name];
      if(name==='mic' && (this.settings.ptt || this.deafened || (replace && old && !old.getAudioTracks()[0]?.enabled)))stream.getAudioTracks().forEach(t=>t.enabled=false);
      if(replace && old)this.removeStream(name,true);
      if(name!=='mic')stream.getVideoTracks()[0].contentHint=name==='screen'?this.settings.contentHint:'motion';
      this.addStream(name, stream);
      if (name === "screen" && !stream.getAudioTracks().length)
        this.toast(
          "Tela compartilhada sem áudio do sistema: a fonte ou o sistema não disponibilizou áudio.",
        );
    } finally {
      this.pendingCapture.delete(name);
      if(name==='camera')this.changed();
    }
  }
  async toggleMic() {
    if (!this.room) return;
    if (!this.mic) await this.capture("mic", () => this.acquireMic());
    else this.setMicEnabled(!this.mic.getAudioTracks()[0].enabled);
  }
  async switchCamera() {
    if (!this.room || !this.camera || this.pendingCapture.has('camera')) return;
    const generation=this.generation,previous={cameraDevice:this.settings.cameraDevice,cameraFacing:this.settings.cameraFacing};
    const raw=this.camera.rodaOriginal||this.camera;
    const facing=raw.getVideoTracks()[0]?.getSettings().facingMode||this.settings.cameraFacing;
    this.settings.cameraDevice='';this.settings.cameraFacing=facing==='environment'?'user':'environment';
    this.requireCameraFacing=true;this.switchingCamera=true;
    try {
      await this.capture('camera',async()=>{this.removeStream('camera');return this.acquireCamera();});
      if(this.camera&&this.generation===generation)localStorage.setItem('roda-media',JSON.stringify(this.settings));
    } catch(error) {
      Object.assign(this.settings,previous);this.requireCameraFacing=false;
      if(this.room&&this.generation===generation)try{await this.capture('camera',()=>this.acquireCamera());}catch{}
      throw new Error('Não foi possível trocar a câmera: '+error.message);
    } finally {this.requireCameraFacing=this.switchingCamera=false;if(!this.camera&&this.room)this.render();}
  }
  async toggleCamera() {
    if(this.pendingCapture.has("camera"))return;
    if(!this.room)throw new Error('Entre na chamada primeiro.');
    if(this.camera)return this.removeStream('camera');
    await this.capture('camera',()=>this.acquireCamera());
  }
  async toggleScreen() {
    if(!this.room)throw new Error('Entre na chamada primeiro.');
    if(this.screen)return this.removeStream('screen');
    if(!navigator.mediaDevices.getDisplayMedia)throw new Error('Este navegador não oferece compartilhamento de tela.');
    await this.capture('screen',()=>this.acquireScreen());
  }
  async changeScreen() {
    if(!this.screen)return this.toggleScreen();
    await this.capture('screen',()=>this.acquireScreen(),true);
  }
  toggleDeafen() {
    this.deafened=!this.deafened;
    if(this.deafened){this.micBeforeDeafen=!!this.mic?.getAudioTracks()[0]?.enabled;this.setMicEnabled(false);}
    else if(this.micBeforeDeafen&&!this.settings.ptt)this.setMicEnabled(true);
    this.announce();
  }
  listening(userId) { return {volume:100,screenVolume:100,soundVolume:100,soundsMuted:false,muted:false,hideVideo:false,...this.preferences[userId]}; }
  setListening(userId,patch) {
    this.preferences[userId]={...this.listening(userId),...patch};
    localStorage.setItem('roda-listening',JSON.stringify(this.preferences));this.render();
  }
  async playSharedSound(soundId,userId) {
    if(!this.room)return;
    this.stopSound(userId);const generation=this.generation,token=this.soundTokens.get(userId);
    const response=await fetch('/api/sounds/'+encodeURIComponent(soundId)+'/audio');if(!response.ok)throw Error('Não foi possível carregar o som.');
    const bytes=await response.arrayBuffer();if(!this.room||generation!==this.generation||token!==this.soundTokens.get(userId))return;
    await this.playback.start(this.settings.outputDevice);const context=this.playback.context;
    const buffer=await context.decodeAudioData(bytes);if(!this.room||generation!==this.generation||token!==this.soundTokens.get(userId)||context!==this.playback.context)return;
    const source=context.createBufferSource(),gain=context.createGain();source.buffer=buffer;const attenuation=this.ducking.stage(context);source.connect(gain).connect(attenuation.gain).connect(context.destination);
    this.boardSounds.set(userId,{source,gain,attenuation,soundId});this.syncBoardSounds();source.onended=()=>{source.disconnect();gain.disconnect();attenuation.dispose();if(this.boardSounds.get(userId)?.source===source){this.boardSounds.delete(userId);this.boardChanged();}};source.start();this.boardChanged();
  }
  // The soundboard shows who is playing what and turns your own sound's button into "Parar".
  boardChanged(){globalThis.window?.dispatchEvent?.(new Event('roda-board-sounds'));}
  syncDucking(){
    const active=!!this.room&&!this.deafened&&Number(this.settings.outputVolume)>0&&[...this.peers.values()].some(p=>{
      const pref=this.listening(p.userId);
      return p.media?.speaking&&p.media.mic&&!p.media.deafened&&!pref.muted&&Number(pref.volume)>0&&[...p.streams].some(([id,stream])=>p.labels.get(id)!=='screen'&&stream.getAudioTracks().some(t=>t.readyState==='live'&&!t.muted&&t.enabled!==false));
    });
    this.ducking.update(active,this.settings);
  }
  syncBoardSounds(){for(const [id,item]of this.boardSounds||[]){const pref=this.listening(id);item.gain.gain.value=this.deafened||pref.muted||pref.soundsMuted?0:.65*(Number(this.settings.outputVolume)/100)*(Number(pref.soundVolume)/100);}}
  stopSound(userId){
    this.boardSounds ||=new Map();this.soundTokens ||=new Map();
    const ids=userId?[userId]:[...new Set([...this.boardSounds.keys(),...this.soundTokens.keys()])];
    for(const id of ids){this.soundTokens.set(id,(this.soundTokens.get(id)||0)+1);const item=this.boardSounds.get(id);try{item?.source.stop();}catch{}item?.source.disconnect();item?.gain.disconnect();item?.attenuation?.dispose();this.boardSounds.delete(id);}
    this.boardChanged();
  }
  async statistics() {
    const rows=[];
    for(const p of this.peers.values()){
      const reports=await p.pc.getStats();
      let rtt=null;
      for(const report of reports.values())if(report.type==='candidate-pair'&&report.state==='succeeded'&&report.nominated)rtt=Math.round((report.currentRoundTripTime||0)*1000);
      for(const report of reports.values())if(['inbound-rtp','outbound-rtp'].includes(report.type)){
        const codec=reports.get(report.codecId);
        rows.push({name:this.user(p.userId).name,direction:report.type==='inbound-rtp'?'Recebido':'Enviado',kind:report.kind,codec:codec?.mimeType||'',width:report.frameWidth,height:report.frameHeight,fps:report.framesPerSecond,lost:report.packetsLost,rtt,bytes:report.bytesSent??report.bytesReceived??0});
      }
    }
    return rows;
  }
  async toggleRecording() {
    if(this.recording){this.recording.stop();return;}
    if(!this.room)throw new Error('Entre na chamada primeiro.');
    const generation=this.generation, recording=new CallRecording();
    const source=this.screen||this.camera;
    await recording.start(source,(blob,seconds)=>{
      if(this.recording===recording){this.recording=null;this.recordingSource=null;this.announce();}
      if(blob.size){const link=document.createElement('a'),url=URL.createObjectURL(blob);link.href=url;link.download='TAV-'+new Date().toISOString().replace(/[:.]/g,'-')+'.webm';link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);this.toast(`Gravação de ${seconds}s salva neste computador.`);}else this.toast('Gravação muito curta: nenhum quadro foi gerado.');
    });
    if(!this.room||generation!==this.generation){recording.stop();return;}
    this.recording=recording;this.recordingSource=source;this.announce();
  }
  syncRecording() {
    if(!this.recording)return;
    const streams=[this.mic,this.recordingSource];
    if(!this.deafened)for(const p of this.peers.values())if(p.media.allowClips&&!this.listening(p.userId).muted)for(const [id,stream]of p.streams)if(p.labels.get(id)==='mic')streams.push(stream);
    this.recording.sync(streams);
  }
  // Who is watching a screen share: an eye with the count (names on hover) or, for the streamer
  // if chosen in the settings, the watchers' photos with their own size and transparency.
  paintViewers(tile,ids,local){
    const names=ids.map(id=>this.user(id).name),title=names.length?'Assistindo: '+names.join(', '):'Ninguém assistindo ainda';
    const faces=local&&this.settings.viewerDisplay==='faces';
    let eye=tile.querySelector('.viewer-eye'),row=tile.querySelector('.viewer-faces');
    if(faces){
      eye?.remove();if(!row){row=$('div',undefined,'viewer-faces');tile.append(row);}
      const size=Math.min(56,Math.max(20,Number(this.settings.viewerSize)||28)),fade=Math.min(80,Math.max(0,Number(this.settings.viewerOpacity)||0)),key=JSON.stringify([ids,size,fade]);
      if(row.dataset.key!==key){row.dataset.key=key;row.replaceChildren(...ids.map(id=>{const face=$('span',undefined,'avatar');this.paintAvatar(face,this.user(id));face.title=this.user(id).name;return face;}));row.style.setProperty('--face',size+'px');row.style.opacity=String(1-fade/100);}
      row.title=title;
    }else{
      row?.remove();if(!eye){eye=$('span',undefined,'viewer-eye');tile.append(eye);}
      eye.textContent='👁 '+ids.length;eye.title=title;
    }
  }
  render() {
    this.syncDucking();
    this.syncBoardSounds();
    this.syncRecording();
    const wanted=new Set();
    const mount=(key,name,profile,stream,label,local,peer)=>{
      wanted.add(key);
      let tile=[...this.container.children].find(n=>n.dataset.key===key);
      if(!tile){tile=$('div',undefined,'video-tile');tile.dataset.key=key;tile.append($('span','','tile-avatar'),$('span','','tile-caption'));this.container.append(tile);}
      tile.dataset.media=label;
      if(peer){tile.dataset.callUser=peer.userId;tile.tabIndex=0;}
      const preferences=peer?this.listening(peer.userId):{};
      const state=peer?.pc.connectionState;
      const audioState=local?this.state():peer?.media||{};
      tile.classList.toggle('speaking',!!audioState.speaking);
      tile.classList.toggle('focused',this.focus===key);
      const avatarNode=tile.querySelector('.tile-avatar');
      const avatarKey=JSON.stringify([profile?.avatarUrl,profile?.avatar]);
      if(avatarNode.dataset.profile!==avatarKey){this.paintAvatar(avatarNode,profile||{});avatarNode.dataset.profile=avatarKey;}
      tile.querySelector('.tile-caption').textContent=`${name}${label==='screen'||label==='live'?' · tela':''}${audioState.mic?'':' · mudo'}${audioState.deafened?' · áudio desligado':''}${audioState.recording?' · ● gravando':''}${state&&state!=='connected'?' · '+({new:'conectando',connecting:'conectando',disconnected:'reconectando',failed:'falhou'}[state]||state):''}`;
      tile.hidden=local&&this.settings.hideSelf;
      const visual=stream?.getVideoTracks().some(t=>t.readyState==='live');
      avatarNode.hidden=!!visual&&!preferences.hideVideo;
      const kind=visual?'video':'audio';let media=tile.querySelector('video,audio');
      const volume=local||this.deafened||preferences.muted?0:(Number(this.settings.outputVolume)/100)*(Number(label==='screen'?preferences.screenVolume:preferences.volume)/100)*(window.rodaCall?.postMessage&&label!=='screen'?Math.min(300,Math.max(100,Number(this.settings.mobileVoiceBoost)||175))/100:1);
      if(stream){
        if(!media||media.tagName.toLowerCase()!==kind){media?.remove();media=$(kind);media.autoplay=true;media.playsInline=true;tile.prepend(media);}
        if(media.srcObject!==stream)media.srcObject=stream;
        const routed=!local&&this.playback.attach(key,stream,volume,label!=='screen'&&this.settings.voiceLeveler!==false,label==='screen');
        media.muted=local||routed||volume===0;media.volume=Math.min(1,volume);
        media.classList.toggle('mirror',local&&label==='camera'&&this.settings.mirror&&((stream?.rodaOriginal||stream)?.getVideoTracks()[0]?.getSettings().facingMode||this.settings.cameraFacing)!=='environment');
        media.hidden=!!preferences.hideVideo;
        if(media.setSinkId&&!routed)media.setSinkId(this.settings.outputDevice).catch(()=>{});
        media.play().catch(()=>{});
      }else{media?.remove();this.playback.detach(key);}
      let controls=tile.querySelector('.tile-tools');
      if(!controls){controls=$('div',undefined,'tile-tools');tile.append(controls);}
      const mode=String(visual)+String(local)+label;
      if(controls.dataset.mode!==mode){
        controls.dataset.mode=mode;controls.replaceChildren();
        const action=(text,title,handler)=>{const b=$('button',text);b.type='button';b.title=title;b.setAttribute('aria-label',title);b.onclick=()=>Promise.resolve().then(handler).catch(e=>this.toast(e.message));controls.append(b);return b;};
        if(visual){
          action('⛶','Tela cheia',()=>{this.focus=key;this.render();return openCallFullscreen(this.container);}).dataset.fullscreen='';
          action('▣','Destacar vídeo',async()=>{if(isCallFullscreen(this.container))await openCallFullscreen(this.container);this.focus=this.focus===key?null:key;this.render();});
          if(document.pictureInPictureEnabled)action('↗','Janela flutuante',()=>{const video=tile.querySelector('video');if(document.pictureInPictureElement===video)return document.exitPictureInPicture();return video.requestPictureInPicture();});
        }
        if(peer&&label==='screen')action('✕','Parar de assistir',()=>{closeCallFullscreen(this.container);this.watch(peer.id,false);});
        if(peer)action('♫','Volume e controles de '+name,()=>this.onParticipant?.(peer.userId));
      }
      if(peer&&label==='screen')streamQualityControl(tile,peer,this);
      syncFullscreenButtons(this.container);
      // On phones the own camera tile carries the flip button, naming the camera it switches to.
      let flip=tile.querySelector('.tile-flip');
      if(local&&label==='camera'&&visual&&(window.rodaCall?.postMessage||/Android|iPhone|iPad/i.test(navigator.userAgent))){
        if(!flip){flip=$('button',undefined,'tile-flip');flip.type='button';flip.append(icon('cameraSwitch'),$('span','Trocar câmera'));flip.onclick=()=>this.switchCamera().catch(e=>this.toast(e.message)).finally(()=>this.render());tile.append(flip);}
        const back=((stream.rodaOriginal||stream).getVideoTracks()[0]?.getSettings().facingMode||this.settings.cameraFacing)==='environment',text='Trocar para a câmera '+(back?'frontal':'traseira');
        flip.setAttribute('aria-label',text);flip.title=text;
      }else flip?.remove();
      tile.classList.toggle('live-waiting',label==='live');
      if(label==='live'){
        let card=tile.querySelector('.live-card');if(!card){card=$('div',undefined,'live-card');tile.append(card);}
        const opening=this.watching.has(peer.id),cardKey=String(opening)+name;
        if(card.dataset.key!==cardKey){card.dataset.key=cardKey;card.replaceChildren($('strong','AO VIVO','live-badge'),$('span',opening?`Abrindo a transmissão de ${name}…`:`${name} está transmitindo`));if(!opening){const b=$('button','Assistir','primary');b.type='button';b.onclick=()=>this.watch(peer.id);card.append(b);}}
      }
      // A corner badge on the person's tile while their soundboard sound plays.
      const owner=local?this.self()?.id:peer?.userId,playing=label!=='screen'&&label!=='live'&&owner&&this.boardSounds?.get(owner);
      let soundBadge=tile.querySelector('.tile-sound');
      if(playing){if(!soundBadge){soundBadge=$('span',undefined,'tile-sound');tile.append(soundBadge);}const info=this.soundInfo?.(playing.soundId)||{name:'som',emoji:'🔊'},key=JSON.stringify(info);if(soundBadge.dataset.key!==key){soundBadge.dataset.key=key;if(info.icon){const img=$('img');img.src='/api/sound-icons/'+encodeURIComponent(info.icon);img.alt='';soundBadge.replaceChildren(img,document.createTextNode(' '+info.name));}else soundBadge.textContent=`${info.emoji} ${info.name}`;}}else soundBadge?.remove();
      if(label==='screen'||label==='live')this.paintViewers(tile,local?[...this.viewers.values()]:peer?.viewers||[],local);
    };
    if(this.room){
      const visual=this.streams().filter(s=>s.label!=='mic');
      // While the other camera opens, its tile stays (empty): fullscreen has nothing else to draw.
      if(this.switchingCamera&&!this.camera)visual.push({label:'camera',stream:null});
      if(!visual.length)mount('local','Você',this.self(),null,'camera',true);
      for(const {stream,label}of visual)mount('local-'+label,'Você',this.self(),stream,label,true);
    }
    for(const p of this.peers.values()){
      const u=this.user(p.userId);let shown=false;
      let watched=false;
      for(const [id,stream]of p.streams){
        const label=p.labels.get(id)||'camera';
        if(!stream.getTracks().some(t=>t.readyState==='live'))continue;
        if(label==='camera'&&!p.media.camera||label==='screen'&&(!p.media.screen||!this.watching.has(p.id)))continue;
        if(label==='screen')watched=true;
        mount(p.id+'-'+id,u.name,u,stream,label,false,p);
        if(label==='mic'&&(p.media.camera||p.media.screen)){
          const tile=[...this.container.children].find(n=>n.dataset.key===p.id+'-'+id);if(tile)tile.hidden=true;
        }
        shown=true;
      }
      if(!shown)mount(p.id+'-empty',u.name,u,null,'camera',false,p);
      if(p.media.screen&&!watched)mount(p.id+'-live',u.name,u,null,'live',false,p);
    }
    this.playback.prune(wanted);
    if(this.focus&&!wanted.has(this.focus)){
      // A watched live that is reopening (new source) keeps the focus on the same person.
      const peer=[...this.peers.values()].find(p=>this.focus.startsWith(p.id+'-')),live=t=>['screen','live'].includes(t.dataset.media);
      const tiles=[...this.container.children],lost=tiles.find(t=>t.dataset.key===this.focus);
      this.focus=(peer&&this.watching.has(peer.id)&&lost&&live(lost)&&tiles.find(t=>wanted.has(t.dataset.key)&&t.dataset.key.startsWith(peer.id+'-')&&live(t))?.dataset.key)||null;
    }
    const screenTile=[...this.container.children].find(t=>wanted.has(t.dataset.key)&&t.dataset.media==='screen'&&!t.hidden);
    this.container.classList.toggle('has-screen',!!screenTile);
    if(!this.focus&&screenTile&&this.autoScreenKey!==screenTile.dataset.key)this.focus=screenTile.dataset.key;
    this.autoScreenKey=screenTile?.dataset.key;
    for(const tile of this.container.children)tile.classList.toggle('focused',tile.dataset.key===this.focus);
    this.container.classList.toggle('has-focus',!!this.focus);
    // Fullscreen only draws the focused tile.
    if(!this.focus)closeCallFullscreen(this.container);
    for(const child of [...this.container.children])if(child.classList.contains('video-tile')&&!wanted.has(child.dataset.key)){const media=child.querySelector('video,audio');if(media)media.srcObject=null;child.remove();}
  }
}
