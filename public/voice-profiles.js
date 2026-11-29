// Recommended voice settings with and without headphones, and the automatic adjustment in the Android app.
// The reasons are in docs/funcionalidades/voz-craquelando.md. Loaded on demand.
import { noiseEngine, noiseNames } from './noise-filter.js';

// The app's initial values for the voice options (the same ones as in call.js).
export const VOICE_DEFAULTS = { inputVolume: '100', outputVolume: '100', mobileVoiceBoost: '175', echo: true, noise: true, noiseEngine: 'standard', autoGain: false, compressor: false, voiceLeveler: true, voiceActivity: false, sensitivity: '-45', ducking: true, duckingAmount: '65', audioBitrate: '128' };
const COMMON = { noise: true, noiseEngine: 'rnnoise', autoGain: false, inputVolume: '100', outputVolume: '100', voiceActivity: false, compressor: false };
const PROFILES = { speaker: { echo: true, ...COMMON, mobileVoiceBoost: '175' }, headset: { echo: false, ...COMMON, mobileVoiceBoost: '100' } };
export const profileNames = { speaker: 'Sem fone (alto-falante)', headset: 'Com fone' };
// The speaker button only exists in the Android app.
export function profilePatch(kind, { android = false } = {}) { return { ...(android ? { speakerphone: kind === 'speaker' } : {}), ...PROFILES[kind] }; }

const KINDS = ['wired', 'usb', 'bluetooth', 'none'];
export function headsetDetail(detail) {
  const { headset, kind } = detail || {};
  return typeof headset === 'boolean' && KINDS.includes(kind) && headset === (kind !== 'none') ? { headset, kind } : null;
}

// What to change when a headset is connected or removed; null when nothing should change. `manual` holds the
// options changed by hand during the current call.
export function autoPatch({ settings, detail, previous, manual, android }) {
  const state = headsetDetail(detail);
  if (!state || !android || settings.autoHeadset === false || previous === state.headset || previous === undefined && !state.headset) return null;
  const changes = Object.entries(profilePatch(state.headset ? 'headset' : 'speaker', { android })).filter(([key, value]) => !manual?.has(key) && settings[key] !== value);
  return changes.length ? Object.fromEntries(changes) : null;
}

const on = value => value ? 'ligado' : 'desligado';
const LABELS = {
  speakerphone: v => 'viva-voz ' + on(v), echo: v => 'cancelamento de eco ' + on(v), noise: v => 'supressão de ruído ' + (v ? 'ligada' : 'desligada'),
  noiseEngine: (v, settings) => 'filtro de ruído ' + noiseNames[noiseEngine({ ...settings, noise: true, noiseEngine: v })],
  autoGain: v => 'ajuste automático do ganho ' + on(v), compressor: v => 'compressor ' + on(v), voiceActivity: v => 'detecção de voz ' + (v ? 'ligada' : 'desligada'),
  inputVolume: v => `volume do microfone em ${v}%`, outputVolume: v => `volume recebido em ${v}%`, mobileVoiceBoost: v => `amplificação no celular em ${v}%`,
};
export function profileMessage(headset, patch, settings) {
  return `${headset ? 'Fone conectado' : 'Sem fone'}: ${Object.entries(patch).map(([key, value]) => LABELS[key](value, settings)).join(', ')}.`;
}

// The native event, one at a time. The last state is remembered so that opening the app does not change anything
// that was already adjusted for it.
let queue = Promise.resolve();
export function headsetChanged({ call, detail, apply, notify, android = !!window.rodaCall?.postMessage, storage = localStorage }) {
  return queue = queue.then(async () => {
    const state = headsetDetail(detail); if (!android || !state) return;
    let previous; try { const saved = storage.getItem('tav-headset'); if (saved !== null) previous = saved === '1'; } catch {}
    try { storage.setItem('tav-headset', state.headset ? '1' : '0'); } catch {}
    const manual = call.room || call.joining || call.rejoining ? call.manualVoice : undefined;
    const patch = autoPatch({ settings: call.settings, detail: state, previous, manual, android }); if (!patch) return;
    const message = profileMessage(state.headset, patch, call.settings);
    await apply(patch); window.dispatchEvent(new Event('roda-voice-applied')); notify(message);
  }).catch(() => {});
}
