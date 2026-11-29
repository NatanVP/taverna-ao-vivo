export class CallRecording {
  async start(videoStream, done) {
    if (!window.MediaRecorder) throw new Error('Gravação indisponível neste navegador.');
    if (!videoStream?.getVideoTracks()[0]) throw new Error('Ligue a câmera ou compartilhe uma tela antes de gravar.');
    this.context = new AudioContext(); await this.context.resume();
    this.destination = this.context.createMediaStreamDestination(); this.sources = new Map();
    this.stream = new MediaStream([videoStream.getVideoTracks()[0].clone(), ...this.destination.stream.getAudioTracks()]);
    const mimeType = ['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'].find(type => MediaRecorder.isTypeSupported(type));
    try {
      this.recorder = new MediaRecorder(this.stream, { ...(mimeType ? { mimeType } : {}), videoBitsPerSecond: 8000000 });
      this.chunks = []; this.bytes = 0; this.started = Date.now();
      this.recorder.ondataavailable = event => {
        if (event.data.size) { this.chunks.push(event.data); this.bytes += event.data.size; }
        if (this.bytes > 160 * 1024 * 1024) this.stop();
      };
      this.recorder.onstop = () => {
        const blob = new Blob(this.chunks, { type: this.recorder.mimeType }); this.cleanup();
        done(blob, Math.round((Date.now() - this.started) / 1000));
      };
      this.recorder.onerror = () => this.stop();
      this.recorder.start(1000);
      this.timer = setTimeout(() => this.stop(), 120000);
      videoStream.getVideoTracks()[0].addEventListener('ended', () => this.stop(), { once: true });
    } catch (error) { this.cleanup(); throw error; }
  }
  sync(streams) {
    if (!this.sources || this.context.state === 'closed') return;
    const wanted = new Set();
    for (const stream of streams) {
      if (!stream?.getAudioTracks().some(t => t.readyState === 'live')) continue;
      wanted.add(stream.id);
      if (!this.sources.has(stream.id)) {
        const source = this.context.createMediaStreamSource(stream); source.connect(this.destination); this.sources.set(stream.id, source);
      }
    }
    for (const [key, source] of this.sources) if (!wanted.has(key)) { source.disconnect(); this.sources.delete(key); }
  }
  stop() { if (this.recorder?.state !== 'inactive') this.recorder?.stop(); }
  cleanup() {
    clearTimeout(this.timer); this.stream?.getTracks().forEach(t => t.stop());
    for (const source of this.sources?.values() || []) source.disconnect();
    this.sources?.clear(); this.context?.close().catch(() => {});
  }
}
