class LoopbackProcessor extends AudioWorkletProcessor {
  constructor() {
    super(); this.capacity = 48000 * 2; this.buffer = new Float32Array(this.capacity * 2); this.read = 0; this.count = 0;
    this.port.onmessage = ({ data }) => {
      const bytes = new DataView(data.buffer, data.byteOffset, data.byteLength);
      const frames = Math.floor(data.byteLength / 4);
      for (let i = 0; i < frames; i++) {
        if (this.count === this.capacity) { this.read = (this.read + 1) % this.capacity; this.count--; }
        const write = (this.read + this.count) % this.capacity;
        this.buffer[write * 2] = bytes.getInt16(i * 4, true) / 32768;
        this.buffer[write * 2 + 1] = bytes.getInt16(i * 4 + 2, true) / 32768;
        this.count++;
      }
    };
  }
  process(inputs, outputs) {
    const channels = outputs[0];
    for (let i = 0; i < channels[0].length; i++) {
      if (!this.count) break;
      for (let ch = 0; ch < channels.length; ch++) channels[ch][i] = this.buffer[this.read * 2 + Math.min(ch, 1)];
      this.read = (this.read + 1) % this.capacity; this.count--;
    }
    return true;
  }
}
registerProcessor('roda-loopback', LoopbackProcessor);
