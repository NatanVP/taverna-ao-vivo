// Medições do caminho de áudio para docs/funcionalidades/voz-craquelando.md. Não é um teste: imprime números.
// Uso: node test/measure-voice-path.mjs [envio|recepcao|detector|custo|opus|perda]
import { chromium } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';

const only = process.argv[2];
const dir = mkdtempSync(join(tmpdir(), 'tav-medida-')), server = await createRoda({ dataDir: dir, requireInvite: false }), origin = await server.listen(0);
const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
// Helpers that live in the page: a tone as a microphone, a recorder of every sample, a loopback call.
const helpers = () => {
  window.tone = async (context, amplitude, frequency = 1000) => { const o = context.createOscillator(), g = context.createGain(), out = context.createMediaStreamDestination(); o.frequency.value = frequency; g.gain.value = amplitude; o.connect(g).connect(out); o.start(); return { stream: out.stream, gain: g }; };
  window.record = (context, node) => { const chunks = [], tap = context.createScriptProcessor(1024, 1, 1), mute = context.createGain(); mute.gain.value = 0; tap.onaudioprocess = e => chunks.push({ at: e.playbackTime, data: e.inputBuffer.getChannelData(0).slice() }); node.connect(tap); tap.connect(mute).connect(context.destination); return chunks; };
  window.peaks = chunks => { let peak = 0, over = 0, total = 0; for (const c of chunks) for (const v of c.data) { const a = Math.abs(v); if (a > peak) peak = a; if (a > 1) over++; total++; } return { pico: +peak.toFixed(3), acimaDe0dBFS: +(100 * over / (total || 1)).toFixed(2) }; };
  window.loopback = async track => { const a = new RTCPeerConnection(), b = new RTCPeerConnection(); a.onicecandidate = e => e.candidate && b.addIceCandidate(e.candidate); b.onicecandidate = e => e.candidate && a.addIceCandidate(e.candidate); const remote = new Promise(r => b.ontrack = e => r(e.track)); const sender = a.addTrack(track, new MediaStream([track])); await a.setLocalDescription(); await b.setRemoteDescription(a.localDescription); await b.setLocalDescription(); await a.setRemoteDescription(b.localDescription); const received = await remote; const sink = new Audio(); sink.muted = true; sink.srcObject = new MediaStream([received]); await sink.play().catch(() => {}); return { a, b, sender, received, sink, close() { a.close(); b.close(); } }; };
  // Energy of the odd harmonics relative to the tone: clipping creates them.
  window.distortion = async (context, node) => { const analyser = context.createAnalyser(); analyser.fftSize = 8192; analyser.smoothingTimeConstant = 0; node.connect(analyser); const data = new Float32Array(analyser.frequencyBinCount), bin = f => Math.round(f / context.sampleRate * analyser.fftSize), at = f => Math.max(...[-2, -1, 0, 1, 2].map(d => data[bin(f) + d])); let fundamental = 0, harmonics = 0; for (let i = 0; i < 10; i++) { await new Promise(r => setTimeout(r, 200)); analyser.getFloatFrequencyData(data); fundamental += 10 ** (at(1000) / 10); harmonics += [3000, 5000, 7000].reduce((s, f) => s + 10 ** (at(f) / 10), 0); } return +(100 * Math.sqrt(harmonics / fundamental)).toFixed(2); };
};
async function run(name, fn) {
  if (only && only !== name) return;
  const page = await browser.newPage({ permissions: ['microphone'] }); page.on('pageerror', e => console.log(name, 'erro de página', e.message));
  await page.goto(origin); await page.evaluate(helpers);
  try { console.log(name, JSON.stringify(await fn(page), null, 1)); } catch (error) { console.log(name, 'FALHOU', error.message.split('\n')[0]); }
  await page.close();
}
try {
  await run('envio', page => page.evaluate(async () => {
    const { Microphone } = await import('/call-audio.js'), rows = [];
    for (const [amplitude, inputVolume, compressor] of [[.8, 100, false], [.8, 200, false], [.8, 200, true], [.45, 200, false]]) {
      const source = new AudioContext({ sampleRate: 48000 }), input = await tone(source, amplitude);
      const mic = new Microphone(input.stream, { noise: false, noiseEngine: 'standard', inputVolume, compressor, voiceActivity: false, sensitivity: -45 }, () => {}); await mic.start();
      const meter = new AudioContext({ sampleRate: 48000 }), sent = meter.createMediaStreamSource(mic.stream), chunks = record(meter, sent);
      const call = await loopback(mic.stream.getAudioTracks()[0]), heard = meter.createMediaStreamSource(new MediaStream([call.received])), received = record(meter, heard);
      await new Promise(r => setTimeout(r, 2500)); chunks.length = 0; received.length = 0; const thd = await distortion(meter, heard);
      rows.push({ amplitudeNoMicrofone: amplitude, volumeDoMicrofone: inputVolume, compressor, antesDeCodificar: peaks(chunks), recebido: peaks(received), distorcaoRecebidaPct: thd });
      call.close(); mic.close(); await meter.close(); await source.close();
    }
    return rows;
  }));
  await run('recepcao', page => page.evaluate(async () => {
    const { Playback } = await import('/call-audio.js'), rows = [];
    for (const [label, amplitude, volume, level] of [['volume 100%', .3, 1, true], ['volume 100% + amplificação do celular 175%', .3, 1.75, true], ['volume 400% + amplificação 300%', .3, 12, true], ['voz baixa nivelada e grito repentino', .02, 1.75, true], ['voz baixa nivelada e grito com volume 400% + 300%', .02, 12, true]]) {
      const playback = new Playback(); await playback.start(); const source = new AudioContext(), input = await tone(source, amplitude);
      playback.attach('p', input.stream, volume, level); const context = playback.context, chunks = record(context, playback.limiter);
      await new Promise(r => setTimeout(r, 3500)); let thd;
      if (label.startsWith('voz baixa')) { chunks.length = 0; input.gain.gain.value = .9; await new Promise(r => setTimeout(r, 600)); } else { chunks.length = 0; thd = await distortion(context, playback.limiter); }
      rows.push({ caso: label, saida: peaks(chunks), distorcaoPct: thd, taxaDaReproducao: context.sampleRate, latenciaBaseMs: +(context.baseLatency * 1000).toFixed(1) });
      playback.close(); await source.close();
    }
    return rows;
  }));
  await run('detector', page => page.evaluate(async () => {
    const { Microphone } = await import('/call-audio.js'), rows = [];
    for (const voiceActivity of [false, true]) {
      const source = new AudioContext({ sampleRate: 48000 }), input = await tone(source, 0);
      const mic = new Microphone(input.stream, { noise: false, noiseEngine: 'standard', inputVolume: 100, voiceActivity, sensitivity: -45 }, () => {}); await mic.start();
      const meter = new AudioContext({ sampleRate: 48000 }), chunks = record(meter, meter.createMediaStreamSource(mic.stream)), reference = record(meter, meter.createMediaStreamSource(input.stream));
      const delays = [];
      for (let i = 0; i < 8; i++) {
        await new Promise(r => setTimeout(r, 700 + i * 13)); chunks.length = 0; reference.length = 0; input.gain.gain.value = .3; await new Promise(r => setTimeout(r, 500)); input.gain.gain.value = 0;
        const first = (list, floor) => { for (const c of list) { const index = c.data.findIndex(v => Math.abs(v) > floor); if (index >= 0) return c.at + index / meter.sampleRate; } return null; };
        const began = first(reference, .05), half = first(chunks, .15); if (began !== null && half !== null) delays.push(Math.round((half - began) * 1000));
      }
      rows.push({ detectorDeVoz: voiceActivity, atrasoAteMetadeDoVolumeMs: delays });
      mic.close(); await meter.close(); await source.close();
    }
    return rows;
  }));
  await run('custo', page => page.evaluate(async () => {
    const seconds = 20, rows = [];
    const { createNoiseFilter } = await import('/noise-filter.js');
    for (const name of ['sem efeito', 'compressor', 'nivelador', 'rnnoise', 'deepfilter']) {
      const context = new OfflineAudioContext(1, 48000 * seconds, 48000), buffer = context.createBuffer(1, 48000 * seconds, 48000), data = buffer.getChannelData(0); let seed = 1;
      for (let i = 0; i < data.length; i++) { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; data[i] = Math.sin(2 * Math.PI * 220 * i / 48000) * .2 + (seed / 2147483648) * .05; }
      const source = context.createBufferSource(); source.buffer = buffer; let node = null;
      if (name === 'compressor') { await context.audioWorklet.addModule('/compressor-worklet.js'); node = new AudioWorkletNode(context, 'roda-voice-compressor', { processorOptions: { enabled: true } }); }
      if (name === 'nivelador') { await context.audioWorklet.addModule('/leveler-worklet.js'); node = new AudioWorkletNode(context, 'roda-voice-leveler', { processorOptions: { enabled: true } }); }
      if (name === 'rnnoise' || name === 'deepfilter') { const filter = await createNoiseFilter(context, name, () => {}); await filter.ready; node = filter.node; }
      if (node) source.connect(node).connect(context.destination); else source.connect(context.destination);
      source.start(); const began = performance.now(); await context.startRendering(); const ms = performance.now() - began;
      rows.push({ estagio: name, msPor20sDeAudio: Math.round(ms), usoDeUmNucleoPct: +(ms / (seconds * 10)).toFixed(2) });
    }
    return rows;
  }));
  await run('opus', page => page.evaluate(async () => {
    const { setSenderQuality } = await import('/stream-quality.js'), rows = [];
    const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
    for (const audioBitrate of ['64', '128', '384']) {
      const call = await loopback(mic.getAudioTracks()[0].clone()); await setSenderQuality(call.sender, 'mic', { audioBitrate });
      await new Promise(r => setTimeout(r, 3000));
      const read = async () => [...(await call.a.getStats()).values()].find(r => r.type === 'outbound-rtp'); const first = await read(); await new Promise(r => setTimeout(r, 4000)); const last = await read();
      const stats = [...(await call.a.getStats()).values()], codec = stats.find(r => r.id === last.codecId);
      rows.push({ configurado: audioBitrate + ' kbps', enviadoKbps: Math.round((last.bytesSent - first.bytesSent) * 8 / (last.timestamp - first.timestamp)), pacotesPorSegundo: Math.round((last.packetsSent - first.packetsSent) * 1000 / (last.timestamp - first.timestamp)), codec: codec?.mimeType, canais: codec?.channels, fmtp: codec?.sdpFmtpLine, alvo: last.targetBitrate });
      call.close();
    }
    return rows;
  }));
  await run('perda', async page => {
    const cdp = await page.context().newCDPSession(page); await cdp.send('Network.enable'); const rows = [];
    for (const packetLoss of [0, 5, 20]) {
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1, packetLoss });
      rows.push({ perdaPedidaPct: packetLoss, ...await page.evaluate(async () => {
        const mic = await navigator.mediaDevices.getUserMedia({ audio: true }), call = await loopback(mic.getAudioTracks()[0]); await new Promise(r => setTimeout(r, 6000));
        const r = [...(await call.b.getStats()).values()].find(r => r.type === 'inbound-rtp'); call.close(); mic.getTracks().forEach(t => t.stop());
        return { recebidos: r.packetsReceived, perdidos: r.packetsLost, amostrasRemendadasPct: +(100 * r.concealedSamples / r.totalSamplesReceived).toFixed(2), recuperadosPorFec: r.fecPacketsReceived, esperaNoBufferMs: Math.round(1000 * r.jitterBufferDelay / r.jitterBufferEmittedCount) };
      }) });
    }
    return rows;
  });
} finally { await browser.close(); await server.close?.(); rmSync(dir, { recursive: true, force: true }); }
