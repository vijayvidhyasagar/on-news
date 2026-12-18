/* ==========================================================================
   ON — Ninada voice worker
   --------------------------------------------------------------------------
   Keeps synthesis and ONNX inference off the main thread so the studio's
   crossfades, ticker and 3D anchor keep animating while a story is read.

   Engine:
   - Prefers the newest published Ninada build from jsDelivr (auto-update).
   - Falls back to the copy vendored in assets/vendor/ninada/ so the voice
     never depends on a CDN being reachable.
   - Uses the ONNX runtime vendored alongside it. When no runtime or model is
     available, Ninada's own zero-dependency Klatt synthesiser keeps the
     channel audible.

   Models are downloaded per language and device tier from the official
   Hugging Face repository and cached in CacheStorage:
     desktop / threaded -> onnx/{lang}[_female].onnx       (~27.9 MB)
     phone / low memory -> onnx_mobile/{lang}[_female].onnx (~21.7 MB)
   ========================================================================== */

const FALLBACK_VERSION = '5.1.2';
const LOCAL_ENGINE_URL = new URL('./vendor/ninada/ninada.mjs', import.meta.url).href;
const ORT_URL = new URL('./vendor/ninada/ort/ort.wasm.min.mjs', import.meta.url).href;
const ORT_WASM_PATH = new URL('./vendor/ninada/ort/', import.meta.url).href;
const HF_BASE = 'https://huggingface.co/gnumanth/ninada/resolve/main/';
const MODEL_CACHE = 'on-ninada-models-v1';
const STUDIO_BYTES = 29280114;
const MOBILE_BYTES = 22727492;
const VOICE_LIMIT = 2;

let engineMode = 'auto';
let enginePromise = null;
let ortPromise = null;
let activeJob = null;
let cancelled = new Set();
let voiceCache = new Map();
let engineInfo = { version: FALLBACK_VERSION, source: 'local', error: '' };

function post(message, transfer) {
  self.postMessage(message, transfer || []);
}

function normalizeGender(value) {
  return String(value || '').toLowerCase() === 'male' ? 'male' : 'female';
}

function modelKey(lang, gender) {
  return normalizeGender(gender) === 'female' ? `${lang}_female` : lang;
}

function expectedBytes(tier) {
  return tier === 'mobile' ? MOBILE_BYTES : STUDIO_BYTES;
}

async function resolveLatestVersion() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const response = await fetch(
      'https://data.jsdelivr.com/v1/packages/npm/ninada/resolved?specifier=latest',
      { signal: controller.signal, cache: 'no-store' }
    );
    clearTimeout(timer);
    if (!response.ok) return '';
    const payload = await response.json();
    const version = String(payload?.version || '').trim();
    return /^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(version) ? version : '';
  } catch {
    return '';
  }
}

async function importEngine(url) {
  const module = await import(url);
  const create = module?.default || module?.ninada;
  if (typeof create !== 'function') throw new Error('ninada-engine-shape');
  return create;
}

function loadEngine() {
  if (enginePromise) return enginePromise;
  enginePromise = (async () => {
    if (engineMode !== 'local') {
      const version = await resolveLatestVersion();
      if (version) {
        try {
          const create = await importEngine(
            `https://cdn.jsdelivr.net/npm/ninada@${version}/+esm`
          );
          engineInfo = { version, source: 'cdn', error: '' };
          return create;
        } catch {
          /* Fall through to the vendored build. */
        }
      }
    }
    const create = await importEngine(LOCAL_ENGINE_URL);
    engineInfo = { version: FALLBACK_VERSION, source: 'local', error: '' };
    return create;
  })().catch((error) => {
    enginePromise = null;
    engineInfo = { ...engineInfo, error: String(error?.message || error) };
    throw error;
  });
  return enginePromise;
}

function loadOrt() {
  if (ortPromise) return ortPromise;
  ortPromise = (async () => {
    const ort = await import(ORT_URL);
    if (ort?.env?.wasm) {
      ort.env.wasm.wasmPaths = ORT_WASM_PATH;
      ort.env.wasm.proxy = false;
      const cores = Number(self.navigator?.hardwareConcurrency) || 4;
      // SharedArrayBuffer is only available in a cross-origin-isolated page.
      // Without it the runtime must stay single-threaded or it refuses to start.
      ort.env.wasm.numThreads =
        typeof crossOriginIsolated !== 'undefined' && crossOriginIsolated
          ? Math.min(4, Math.max(2, cores - 1))
          : 1;
    }
    return ort;
  })().catch(() => null);
  return ortPromise;
}

async function readCache(url) {
  if (typeof caches === 'undefined') return null;
  try {
    const cache = await caches.open(MODEL_CACHE);
    const hit = await cache.match(url);
    if (!hit) return null;
    const bytes = new Uint8Array(await hit.arrayBuffer());
    if (bytes.byteLength < 1000000) {
      await cache.delete(url).catch(() => {});
      return null;
    }
    return bytes;
  } catch {
    return null;
  }
}

async function writeCache(url, bytes) {
  if (typeof caches === 'undefined') return;
  try {
    const cache = await caches.open(MODEL_CACHE);
    await cache.put(
      url,
      new Response(bytes, {
        headers: {
          'Content-Type': 'application/octet-stream',
          'Content-Length': String(bytes.byteLength),
        },
      })
    );
  } catch {
    /* Private mode or a full quota: the voice still works for this visit. */
  }
}

async function downloadModel(url, tier, id, onProgress) {
  const cached = await readCache(url);
  if (cached) {
    onProgress(cached.byteLength, cached.byteLength, true);
    return cached;
  }

  const response = await fetch(url);
  if (!response.ok) throw new Error(`model-http-${response.status}`);
  const total = Number(response.headers.get('content-length')) || expectedBytes(tier);
  onProgress(0, total, false);

  if (!response.body || typeof response.body.getReader !== 'function') {
    const bytes = new Uint8Array(await response.arrayBuffer());
    onProgress(bytes.byteLength, total, false);
    await writeCache(url, bytes);
    return bytes;
  }

  const reader = response.body.getReader();
  const parts = [];
  let loaded = 0;
  let lastReport = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (cancelled.has(id)) {
      try {
        await reader.cancel();
      } catch {
        /* ignore */
      }
      throw new Error('cancelled');
    }
    parts.push(value);
    loaded += value.byteLength;
    const now = Date.now();
    if (now - lastReport > 180) {
      lastReport = now;
      onProgress(loaded, total, false);
    }
  }
  onProgress(loaded, total, false);

  const bytes = new Uint8Array(loaded);
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.byteLength;
  }
  await writeCache(url, bytes);
  return bytes;
}

function evictVoices() {
  while (voiceCache.size >= VOICE_LIMIT) {
    const [key, entry] = voiceCache.entries().next().value || [];
    if (!key) break;
    voiceCache.delete(key);
    try {
      entry?.voice?.dispose?.();
    } catch {
      /* ignore */
    }
  }
}

async function createVoice(create, ort, lang, gender, tier, id, onProgress) {
  const key = `${lang}:${gender}:${tier}`;
  const cached = voiceCache.get(key);
  if (cached) {
    onProgress(0, 0, true);
    return cached;
  }

  let engine = 'cdn';
  let fallback = false;
  let bytes = null;
  const wanted = modelKey(lang, gender);

  if (ort) {
    const file = tier === 'mobile' ? `onnx_mobile/${wanted}.onnx` : `onnx/${wanted}.onnx`;
    try {
      bytes = await downloadModel(HF_BASE + file, tier, id, onProgress);
    } catch (error) {
      if (String(error?.message) === 'cancelled') throw error;
      // Keep going with Klatt rather than leaving the channel silent.
      fallback = true;
    }
  } else {
    fallback = true;
  }

  const make = async (models, runtime) => create('gnumanth/ninada', {
    lang,
    voice: gender,
    ort: runtime,
    device: 'wasm',
    providers: ['wasm'],
    cache: false,
    models,
  });

  let voice;
  try {
    voice = await make(bytes ? { [wanted]: bytes } : undefined, ort);
  } catch (error) {
    if (!bytes) throw error;
    fallback = true;
    voice = await make(undefined, null);
  }

  const entry = {
    voice,
    lang,
    gender,
    tier,
    fallback,
    engine,
    version: engineInfo.version,
    source: engineInfo.source,
  };
  voiceCache.set(key, entry);
  evictVoices();
  return entry;
}

async function handleSpeak(message) {
  const id = message.id;
  const lang = String(message.lang || 'en').toLowerCase();
  const gender = normalizeGender(message.voice);
  const tier = message.tier === 'mobile' ? 'mobile' : 'studio';
  const rate = Math.max(0.45, Math.min(2.5, Number(message.rate) || 1));

  cancelled.delete(id);
  const controller = new AbortController();
  activeJob = { id, controller };

  const onProgress = (loaded, total, cachedModel) => {
    if (cancelled.has(id)) return;
    post({
      type: 'progress',
      id,
      loaded,
      total,
      cached: Boolean(cachedModel),
    });
  };

  try {
    const [create, ort] = await Promise.all([loadEngine(), loadOrt()]);
    if (!engineInfo.source) engineInfo.source = 'local';
    post({
      type: 'engine',
      id,
      version: engineInfo.version,
      source: engineInfo.source,
      tier,
    });

    const entry = await createVoice(create, ort, lang, gender, tier, id, onProgress);
    if (cancelled.has(id)) {
      post({ type: 'cancelled', id });
      return;
    }

    post({
      type: 'ready',
      id,
      version: entry.version,
      source: entry.source,
      tier,
      fallback: entry.fallback,
      engine: entry.engine,
    });

    let index = 0;
    for await (const chunk of entry.voice.stream(message.text, {
      lang,
      voice: gender,
      rate,
      signal: controller.signal,
    })) {
      if (cancelled.has(id) || controller.signal.aborted) break;
      const pcm =
        chunk?.pcm instanceof Float32Array
          ? chunk.pcm
          : new Float32Array(chunk?.pcm || []);
      if (!pcm.length) continue;
      post(
        {
          type: 'chunk',
          id,
          pcm,
          sampleRate: Number(chunk.sampleRate) || 24000,
          index: index++,
          clauseIndex: Number(chunk.clauseIndex) || 0,
          clauseCount: Number(chunk.clauseCount) || 0,
          tier: chunk.tier || 'neural_onnx',
        },
        [pcm.buffer]
      );
    }

    if (cancelled.has(id) || controller.signal.aborted) {
      post({ type: 'cancelled', id });
    } else {
      post({ type: 'done', id });
    }
  } catch (error) {
    if (cancelled.has(id) || String(error?.name) === 'AbortError') {
      post({ type: 'cancelled', id });
    } else {
      post({ type: 'error', id, message: String(error?.message || error) });
    }
  } finally {
    if (activeJob?.id === id) activeJob = null;
    cancelled.delete(id);
  }
}

self.addEventListener('message', (event) => {
  const message = event.data || {};
  if (message.type === 'init') {
    engineMode = message.engine === 'local' ? 'local' : 'auto';
    return;
  }
  if (message.type === 'cancel') {
    const id = message.id;
    if (id) cancelled.add(id);
    if (activeJob?.id === id) activeJob.controller.abort();
    return;
  }
  if (message.type === 'speak') {
    handleSpeak(message);
    return;
  }
  if (message.type === 'dispose') {
    for (const entry of voiceCache.values()) {
      try {
        entry?.voice?.dispose?.();
      } catch {
        /* ignore */
      }
    }
    voiceCache = new Map();
    return;
  }
});
