import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VOICE_DEFAULTS, profilePatch, headsetDetail, autoPatch, profileMessage } from '../public/voice-profiles.js';
import { Call } from '../public/call.js';

const settings = patch => ({ ...VOICE_DEFAULTS, speakerphone: false, ...patch });

test('perfis: sem fone cancela eco, com fone não; viva-voz só no app Android', () => {
  const speaker = profilePatch('speaker'), headset = profilePatch('headset');
  assert.equal(speaker.echo, true); assert.equal(headset.echo, false);
  for (const p of [speaker, headset]) {
    assert.deepEqual([p.noise, p.noiseEngine, p.autoGain, p.voiceActivity, p.compressor, p.inputVolume, p.outputVolume], [true, 'rnnoise', false, false, false, '100', '100']);
    assert.equal('speakerphone' in p, false);
  }
  assert.deepEqual([speaker.mobileVoiceBoost, headset.mobileVoiceBoost], ['175', '100']);
  assert.equal(profilePatch('speaker', { android: true }).speakerphone, true); assert.equal(profilePatch('headset', { android: true }).speakerphone, false);
});

test('voltar ao padrão repõe exatamente os valores iniciais do app', () => {
  globalThis.window = { addEventListener() {} }; globalThis.localStorage = { getItem: () => null };
  const fresh = new Call({ send() {}, toast() {}, user() {}, container: {}, changed() {} }).settings;
  delete globalThis.window; delete globalThis.localStorage;
  for (const [key, value] of Object.entries(VOICE_DEFAULTS)) assert.equal(fresh[key], value, key);
  for (const key of Object.keys(profilePatch('headset'))) assert.ok(key in VOICE_DEFAULTS, key);
  assert.equal(fresh.autoHeadset, false, 'fora do app Android a opção nasce desligada');
});

test('o evento nativo só vale no formato combinado', () => {
  assert.deepEqual(headsetDetail({ headset: true, kind: 'usb', extra: 1 }), { headset: true, kind: 'usb' });
  assert.deepEqual(headsetDetail({ headset: false, kind: 'none' }), { headset: false, kind: 'none' });
  for (const bad of [null, undefined, 'usb', {}, { headset: true }, { headset: 'true', kind: 'usb' }, { headset: true, kind: 'none' }, { headset: false, kind: 'wired' }, { headset: true, kind: 'hdmi' }]) assert.equal(headsetDetail(bad), null, JSON.stringify(bad));
});

test('ajuste automático: só quando o fone muda, ligado, no app Android', () => {
  const base = { settings: settings(), android: true, detail: { headset: true, kind: 'wired' }, previous: false };
  const patch = autoPatch(base);
  assert.deepEqual([patch.echo, patch.noiseEngine, patch.mobileVoiceBoost], [false, 'rnnoise', '100']);
  assert.equal('inputVolume' in patch, false, 'só o que muda');
  assert.equal(autoPatch({ ...base, android: false }), null);
  assert.equal(autoPatch({ ...base, settings: settings({ autoHeadset: false }) }), null);
  assert.equal(autoPatch({ ...base, previous: true }), null, 'trocar de um fone para outro não mexe');
  // First state ever seen: a connected headset is applied; its absence changes nothing.
  assert.ok(autoPatch({ ...base, previous: undefined }));
  assert.equal(autoPatch({ ...base, previous: undefined, detail: { headset: false, kind: 'none' } }), null);
  const unplug = autoPatch({ ...base, settings: settings({ echo: false, noiseEngine: 'rnnoise', mobileVoiceBoost: '100' }), previous: true, detail: { headset: false, kind: 'none' } });
  assert.deepEqual(unplug, { echo: true, mobileVoiceBoost: '175', speakerphone: true });
});

test('o que a pessoa mudou à mão na chamada não é sobrescrito', () => {
  const patch = autoPatch({ settings: settings(), android: true, previous: false, detail: { headset: true, kind: 'bluetooth' }, manual: new Set(['echo', 'noiseEngine']) });
  assert.equal('echo' in patch, false); assert.equal('noiseEngine' in patch, false); assert.equal(patch.mobileVoiceBoost, '100');
  assert.equal(autoPatch({ settings: settings(), android: true, previous: false, detail: { headset: true, kind: 'usb' }, manual: new Set(Object.keys(profilePatch('headset', { android: true }))) }), null);
});

test('o aviso diz o que mudou e respeita o filtro que funciona no aparelho', () => {
  assert.equal(profileMessage(true, { speakerphone: false, echo: false }, settings()), 'Fone conectado: viva-voz desligado, cancelamento de eco desligado.');
  assert.equal(profileMessage(false, { echo: true, speakerphone: true, mobileVoiceBoost: '175' }, settings()), 'Sem fone: cancelamento de eco ligado, viva-voz ligado, amplificação no celular em 175%.');
  const blocked = settings({ noise: true, noiseEngine: 'rnnoise', noiseFallback: { blocked: ['rnnoise'] } });
  assert.equal(profileMessage(true, { noiseEngine: 'rnnoise' }, blocked), 'Fone conectado: filtro de ruído Padrão do navegador.');
});
