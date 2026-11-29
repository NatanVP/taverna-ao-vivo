import { icon } from './call-controls.js';
/** A narrow, origin-restricted native channel, injected only by the Android app. */
export function createAndroidCallBridge({ stop, report, toggleMute, toggleDeafen, devices }) {
  let previous = '', currentCall, currentRoom;
  const speaker = document.createElement('button');
  speaker.type = 'button'; speaker.className = 'call-control';
  speaker.append(icon('speakerphone')); speaker.hidden = !window.rodaCall?.postMessage;
  speaker.setAttribute('aria-label', 'Viva-voz'); speaker.dataset.label = 'Viva-voz';
  // Sits with the other audio controls, after mic and deafen.
  document.querySelector('#deafen-toggle')?.after(speaker);
  speaker.onclick = () => {
    if (!currentCall) return;
    currentCall.noteManual?.(['speakerphone']);
    currentCall.settings.speakerphone = !currentCall.settings.speakerphone;
    localStorage.setItem('roda-media', JSON.stringify(currentCall.settings));
    previous = ''; bridge.update(currentCall, currentRoom);
    void recoverAudio();
  };
  const recoverAudio = async () => {
    if (!currentCall?.room) return;
    try {
      await currentCall.playback.start(currentCall.settings.outputDevice);
      currentCall.render();
      for (const media of document.querySelectorAll('#videos video, #videos audio')) await media.play().catch(() => {});
    } catch { report('Toque novamente no viva-voz para retomar o áudio.'); }
  };
  window.addEventListener('roda-native-audio-route', recoverAudio);
  // Which headset is connected, from the app (newer APKs only).
  window.addEventListener('roda-native-audio-devices', event => devices?.(event.detail));
  window.addEventListener('roda-native-hangup', stop);
  window.addEventListener('roda-native-mute', toggleMute);
  window.addEventListener('roda-native-deafen', toggleDeafen);
  window.addEventListener('roda-native-call-error', event => report(event.detail || 'Não foi possível manter a chamada em segundo plano.'));
  const bridge = { update(call, room) {
    currentCall = call; currentRoom = room;
    const on = !!call.settings?.speakerphone;
    speaker.setAttribute("aria-pressed", String(on)); speaker.classList.toggle('enabled', on);
    speaker.dataset.label = on ? 'Viva-voz ligado' : 'Viva-voz desligado';
    if (!window.rodaCall?.postMessage) return;
    const value = JSON.stringify({ active: !!(call.room || call.joining || call.rejoining), microphone: !!(call.mic || call.rejoining), camera: !!call.camera, muted: !call.mic?.getAudioTracks()[0]?.enabled, deafened: !!call.deafened, speakerphone: !!call.settings?.speakerphone, room: String(room || 'Chamada da galera').slice(0, 80) });
    if (previous === value) return;
    try { window.rodaCall.postMessage(value); previous = value; } catch { report('Não foi possível ativar a chamada em segundo plano.'); }
  } };
  return bridge;
}
