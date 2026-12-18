# Vendored: Ninada + onnxruntime-web

These files are copied verbatim from published packages so the studio can run the
neural voice without loading its engine code from a CDN.

| File | Source | Version | License |
| --- | --- | --- | --- |
| `ninada.mjs` | npm `ninada` → `dist/index.mjs` | 5.1.2 | MIT © Hemanth.HM |
| `ort/ort.wasm.min.mjs` | npm `onnxruntime-web` → `dist/` | 1.31.1 | MIT © Microsoft |
| `ort/ort-wasm-simd-threaded.mjs` | npm `onnxruntime-web` → `dist/` | 1.31.1 | MIT © Microsoft |
| `ort/ort-wasm-simd-threaded.wasm` | npm `onnxruntime-web` → `dist/` | 1.31.1 | MIT © Microsoft |

`assets/neural-tts.js` prefers the newest published Ninada build from jsDelivr,
resolved at runtime. These local files are the fallback that keeps the voice
working when the CDN is unreachable, and the only source for the ONNX runtime.

Model weights are **not** vendored. They download per language and device tier
from <https://huggingface.co/gnumanth/ninada> on first use and stay in
CacheStorage.

Updating:

1. `npm pack ninada@<version>` and replace `ninada.mjs`.
2. `npm pack onnxruntime-web@<version>` and replace the three `ort/` files.
3. Update the table above and `NINADA_FALLBACK_VERSION` in `assets/neural-tts.js`.
4. Run the studio + reader checks.
