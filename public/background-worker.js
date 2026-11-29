let segmenter;
self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'init') {
      const { FilesetResolver, ImageSegmenter } = await import('./vendor/mediapipe/vision_bundle.mjs');
      const files = await FilesetResolver.forVisionTasks('/vendor/mediapipe/wasm');
      segmenter = await ImageSegmenter.createFromOptions(files, {
        baseOptions: { modelAssetPath: '/vendor/mediapipe/selfie_segmenter.tflite', delegate: 'CPU' },
        runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: false,
      });
      self.postMessage({ type: 'ready' });
    } else if (data.type === 'frame') {
      try {
        segmenter.segmentForVideo(data.frame, data.time, result => {
          const mask = result.confidenceMasks[0];
          const values = mask.getAsFloat32Array().slice();
          self.postMessage({ type: 'mask', width: mask.width, height: mask.height, values }, [values.buffer]);
        });
      } finally { data.frame.close(); }
    }
  } catch (error) { self.postMessage({ type: 'error', error: error.message }); }
};
