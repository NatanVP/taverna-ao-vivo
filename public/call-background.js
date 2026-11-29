export async function cameraBackground(raw, settings, failed) {
  if (!settings.background || settings.background === 'none') return raw;
  const worker = new Worker('/background-worker.js');
  const video = document.createElement('video');
  video.muted = true; video.playsInline = true; video.srcObject = raw;
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  const mask = document.createElement('canvas'), maskContext = mask.getContext('2d');
  const person = document.createElement('canvas'), personContext = person.getContext('2d');
  let output, image, timer, closed = false, busy = false, haveMask = false, lastInference = 0;
  const close = () => {
    if (closed) return;
    closed = true; clearInterval(timer); worker.terminate(); video.pause(); video.srcObject = null;
    raw.getTracks().forEach(t => t.stop()); output?.getTracks().forEach(t => t.stop());
  };
  try {
    await video.play();
    const dimensions = raw.getVideoTracks()[0].getSettings();
    canvas.width = person.width = dimensions.width || 1280;
    canvas.height = person.height = dimensions.height || 720;
    if (settings.background === 'image' && settings.backgroundImage) {
      image = new Image(); image.src = settings.backgroundImage; await image.decode();
    }
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Não foi possível iniciar o efeito de fundo.')), 20000);
      worker.onerror = () => { clearTimeout(timeout); reject(new Error('Falha no processador de fundo.')); };
      worker.onmessage = ({ data }) => {
        if (data.type === 'ready') { clearTimeout(timeout); resolve(); }
        else if (data.type === 'error') { clearTimeout(timeout); reject(new Error(data.error)); }
      };
      worker.postMessage({ type: 'init' });
    });
    worker.onmessage = ({ data }) => {
      busy = false;
      if (data.type === 'error') { close(); failed(new Error(data.error)); return; }
      if (data.type !== 'mask' || closed) return;
      mask.width = data.width; mask.height = data.height;
      const rgba = new Uint8ClampedArray(data.width * data.height * 4);
      for (let i = 0; i < data.values.length; i++) {
        rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = 255;
        rgba[i * 4 + 3] = Math.max(0, Math.min(1, (data.values[i] - 0.25) / 0.5)) * 255;
      }
      maskContext.putImageData(new ImageData(rgba, mask.width, mask.height), 0, 0); haveMask = true;
    };
    const draw = async () => {
      if (closed || video.readyState < 2) return;
      const now = performance.now();
      if (!busy && now - lastInference > 90) {
        busy = true; lastInference = now;
        try { const frame = await createImageBitmap(video); if (closed) frame.close(); else worker.postMessage({ type: 'frame', frame, time: now }, [frame]); }
        catch (error) { busy = false; close(); failed(error); }
      }
      if (closed) return;
      ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none';
      ctx.fillStyle = '#263f40'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      if (haveMask) {
        if (settings.background === 'blur') {
          ctx.filter = 'blur(18px)'; ctx.drawImage(video, -30, -30, canvas.width + 60, canvas.height + 60); ctx.filter = 'none';
        } else if (image) ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        personContext.globalCompositeOperation = 'copy'; personContext.drawImage(video, 0, 0, person.width, person.height);
        personContext.globalCompositeOperation = 'destination-in'; personContext.drawImage(mask, 0, 0, person.width, person.height);
        ctx.drawImage(person, 0, 0);
      }
    };
    await draw();
    const fps = Math.min(30, Number(settings.fps) || 30);
    timer = setInterval(draw, 1000 / fps);
    output = canvas.captureStream(fps); output.rodaRelease = close;
    output.rodaOriginal = raw;
    raw.getVideoTracks()[0].onended = () => { close(); failed(new Error('A câmera foi desconectada.')); };
    return output;
  } catch (error) { close(); throw error; }
}
