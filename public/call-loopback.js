export async function includeLinuxAudio(stream, toast) {
  if (!window.rodaMedia?.linuxAudio || stream.getAudioTracks().length) return stream;
  let context, unsubscribe, captureId, closed = false;
  const release = () => {
    if (closed) return;
    closed = true; unsubscribe?.(); context?.close().catch(() => {});
    window.rodaMedia.stopSystemAudio(captureId).catch(() => {});
    stream.getTracks().forEach(t => t.stop());
  };
  try {
    context = new AudioContext({ sampleRate: 48000 });
    await context.audioWorklet.addModule('/loopback-worklet.js');
    const node = new AudioWorkletNode(context, 'roda-loopback', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] });
    const destination = context.createMediaStreamDestination(); node.connect(destination);
    unsubscribe = window.rodaMedia.onSystemAudio((id, bytes) => { if (id === captureId) node.port.postMessage(bytes); }, id => {
      if (id !== captureId) return;
      destination.stream.getTracks().forEach(t => t.stop());
      toast('A captura de áudio do sistema foi encerrada.');
    });
    await context.resume();
    const result = await window.rodaMedia.startSystemAudio();
    captureId = result.id;
    if (!result.enabled) { unsubscribe(); await context.close(); return stream; }
    destination.stream.getAudioTracks().forEach(t => stream.addTrack(t));
    stream.rodaRelease = release;
    return stream;
  } catch (error) {
    unsubscribe?.(); await context?.close().catch(() => {});
    window.rodaMedia.stopSystemAudio(captureId).catch(() => {});
    toast('Tela sem áudio do sistema: ' + error.message); return stream;
  }
}
