# Noise suppression components shipped with Roda

All runtime assets are served by Roda; no CDN or external inference service is used.

## RNNoise

- Upstream: https://github.com/xiph/rnnoise (BSD-3-Clause; LICENSE-RNNoise).
- Browser wrapper and WASM: @sapphi-red/web-noise-suppressor 0.4.1
  https://github.com/sapphi-red/web-noise-suppressor (MIT; LICENSE-wrapper).
- Vendored files: dist/index.js, rnnoise.wasm, rnnoise_simd.wasm,
  rnnoise/workletProcessor.js (renamed worklet.js).
- Roda modifies the worklet to report ready/initialization errors to the caller
  and to start its message port so dispose/destroy messages are received.

## DeepFilterNet3

- Upstream: https://github.com/Rikorose/DeepFilterNet (MIT or Apache-2.0;
  MIT license included in LICENSE-DeepFilterNet-MIT).
- Browser implementation, libDF WASM and ONNX model carrier:
  @workadventure/noise-suppression 0.2.0
  https://github.com/workadventure/noise-suppression (MIT; LICENSE-wrapper).
- Only the DeepFilterNet distribution entrypoint, processor, WASM and model
  are included. DTLN, LiteRT and background-noise detectors are not shipped.
- Roda disables the extra pause gate and post-gain. These are implementation
  choices, not claims that the model is equivalent to Krisp.

Checksums are in manifest.json. npm archive integrity is recorded there for
reproducible acquisition; source comments/maps are not required at runtime.
