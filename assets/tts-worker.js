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

import './speech-text.js';

const FALLBACK_VERSION = '5.1.2';
const LOCAL_ENGINE_URL = new URL('./vendor/ninada/ninada.mjs', import.meta.url).href;
const ORT_URL = new URL('./vendor/ninada/ort/ort.wasm.min.mjs', import.meta.url).href;
const ORT_WASM_PATH = new URL('./vendor/ninada/ort/', import.meta.url).href;
const HF_BASE = 'https://huggingface.co/gnumanth/ninada/resolve/main/';
const MODEL_CACHE = 'on-ninada-models-v1';
const STUDIO_BYTES = 29280114;
const MOBILE_BYTES = 22727492;
const VOICE_LIMIT = 2;

// Sentence audio cache (IndexedDB). Playback is 16-bit-friendly mono 24 kHz
// PCM, so storing Int16 halves the space compared with Float32.
const AUDIO_DB = 'on-ninada-audio-v1';
const AUDIO_DB_VERSION = 1;
const AUDIO_KEY_VERSION = 'v1';
const AUDIO_MAX_BYTES = 24 * 1024 * 1024;
const AUDIO_MAX_ENTRIES = 600;

let engineMode = 'auto';
let enginePromise = null;
let ortPromise = null;
let activeJob = null;
let cancelled = new Set();
let voiceCache = new Map();
let voiceLoads = new Map();
let engineInfo = { version: FALLBACK_VERSION, source: 'local', error: '' };
let audioDbPromise = null;
let audioCacheInitPromise = null;
let audioCacheSizes = null;
let audioCacheStats = { bytes: 0, entries: 0 };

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

// ---------------------------------------------------------------------------
// Sentence audio cache (IndexedDB)
// ---------------------------------------------------------------------------
// A replayed story or studio link should not re-run ONNX inference for
// sentences already synthesised on this device. Records are keyed by
// language, voice, device tier, rate and sentence text. Klatt fallback audio
// is never cached so a real voice replaces it as soon as the model is present.

function int16FromPcm(pcm) {
  const out = new Int16Array(pcm.length);
  for (let i = 0; i < pcm.length; i += 1) {
    let sample = pcm[i];
    if (sample > 1) sample = 1;
    else if (sample < -1) sample = -1;
    out[i] = Math.round(sample < 0 ? sample * 32768 : sample * 32767);
  }
  return out;
}

function pcmFromInt16(pcm) {
  const out = new Float32Array(pcm.length);
  for (let i = 0; i < pcm.length; i += 1) out[i] = pcm[i] / 32768;
  return out;
}

function sentenceCacheKey(lang, gender, tier, rate, sentence) {
  const normalizedRate = Math.round(Number(rate) * 1000) / 1000;
  return `${AUDIO_KEY_VERSION}|${lang}|${gender}|${tier}|${normalizedRate}|${sentence}`;
}

function idbResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('idb-request'));
  });
}

function idbDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('idb-transaction'));
    transaction.onabort = () => reject(transaction.error || new Error('idb-abort'));
  });
}

function openAudioDb() {
  if (audioDbPromise) return audioDbPromise;
  if (typeof indexedDB === 'undefined') {
    audioDbPromise = Promise.resolve(null);
    return audioDbPromise;
  }
  audioDbPromise = new Promise((resolve) => {
    let request;
    try {
      request = indexedDB.open(AUDIO_DB, AUDIO_DB_VERSION);
    } catch {
      resolve(null);
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('audio')) db.createObjectStore('audio');
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  }).catch(() => null);
  return audioDbPromise;
}

async function ensureAudioCacheStats(db) {
  if (audioCacheSizes) return;
  if (!audioCacheInitPromise) {
    audioCacheInitPromise = (async () => {
      const sizes = new Map();
      let bytes = 0;
      try {
        const store = db.transaction('meta', 'readonly').objectStore('meta');
        await new Promise((resolve) => {
          const request = store.openCursor();
          request.onsuccess = () => {
            const cursor = request.result;
            if (!cursor) {
              resolve();
              return;
            }
            const size = Math.max(0, Number(cursor.value?.size) || 0);
            sizes.set(cursor.key, size);
            bytes += size;
            cursor.continue();
          };
          request.onerror = () => resolve();
        });
      } catch {
        /* ignore */
      }
      audioCacheSizes = sizes;
      audioCacheStats = { bytes, entries: sizes.size };
    })();
  }
  await audioCacheInitPromise;
}

function setAudioCacheStats(entries) {
  const sizes = new Map();
  let bytes = 0;
  for (const entry of entries) {
    const size = Math.max(0, Number(entry.size) || 0);
    sizes.set(entry.key, size);
    bytes += size;
  }
  audioCacheSizes = sizes;
  audioCacheStats = { bytes, entries: entries.length };
}

function touchAudioMeta(db, key) {
  try {
    const tx = db.transaction('meta', 'readwrite');
    tx.onerror = () => {};
    tx.onabort = () => {};
    const store = tx.objectStore('meta');
    const request = store.get(key);
    request.onerror = () => {};
    request.onsuccess = () => {
      const meta = request.result;
      if (!meta) return;
      meta.lastUsedAt = Date.now();
      try {
        store.put(meta, key);
      } catch {
        /* transaction may have ended */
      }
    };
  } catch {
    /* cache is optional */
  }
}

async function readCachedMetaMany(db, keys) {
  try {
    const store = db.transaction('meta', 'readonly').objectStore('meta');
    return await Promise.all(keys.map((key) => idbResult(store.get(key))));
  } catch {
    return keys.map(() => null);
  }
}

async function readCachedSentence(db, key) {
  try {
    const tx = db.transaction(['audio', 'meta'], 'readonly');
    const audioStore = tx.objectStore('audio');
    const metaStore = tx.objectStore('meta');
    const [record, meta] = await Promise.all([
      idbResult(audioStore.get(key)),
      idbResult(metaStore.get(key)),
    ]);
    if (!record || !meta) return null;
    let stored = record.pcm;
    if (!(stored instanceof Int16Array)) {
      if (!stored) return null;
      stored = new Int16Array(stored);
    }
    if (!stored.length) return null;
    touchAudioMeta(db, key);
    return {
      pcm: pcmFromInt16(stored),
      sampleRate: Number(record.sampleRate || meta.sampleRate) || 24000,
      tier: record.chunkTier || meta.chunkTier || 'neural_onnx',
      meta,
    };
  } catch {
    return null;
  }
}

async function pruneAudioCache(db) {
  const entries = [];
  try {
    const store = db.transaction('meta', 'readonly').objectStore('meta');
    await new Promise((resolve, reject) => {
      const request = store.openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) {
          resolve();
          return;
        }
        const meta = cursor.value || {};
        entries.push({
          key: cursor.key,
          size: Math.max(0, Number(meta.size) || 0),
          lastUsedAt: Number(meta.lastUsedAt) || 0,
        });
        cursor.continue();
      };
      request.onerror = () => reject(request.error || new Error('idb-cursor'));
    });
  } catch {
    return;
  }

  let bytes = entries.reduce((sum, entry) => sum + entry.size, 0);
  let count = entries.length;
  if (bytes <= AUDIO_MAX_BYTES && count <= AUDIO_MAX_ENTRIES) {
    setAudioCacheStats(entries);
    return;
  }

  entries.sort(
    (a, b) => a.lastUsedAt - b.lastUsedAt || String(a.key).localeCompare(String(b.key))
  );
  const remove = [];
  for (const entry of entries) {
    if (bytes <= AUDIO_MAX_BYTES && count <= AUDIO_MAX_ENTRIES) break;
    remove.push(entry.key);
    bytes -= entry.size;
    count -= 1;
  }
  if (!remove.length) {
    setAudioCacheStats(entries);
    return;
  }

  const removed = new Set(remove);
  try {
    const tx = db.transaction(['audio', 'meta'], 'readwrite');
    tx.onerror = () => {};
    tx.onabort = () => {};
    const audioStore = tx.objectStore('audio');
    const metaStore = tx.objectStore('meta');
    for (const key of remove) {
      audioStore.delete(key);
      metaStore.delete(key);
    }
    await idbDone(tx);
  } catch {
    /* ignore */
  }
  setAudioCacheStats(entries.filter((entry) => !removed.has(entry.key)));
}

async function saveCachedSentence(db, key, int16Pcm, sampleRate, chunkTier) {
  try {
    await ensureAudioCacheStats(db);
    const now = Date.now();
    const source = engineInfo.source || 'local';
    const meta = {
      size: int16Pcm.byteLength,
      sampleRate,
      chunkTier,
      version: engineInfo.version || FALLBACK_VERSION,
      source,
      engine: source === 'cdn' ? 'cdn' : 'local',
      createdAt: now,
      lastUsedAt: now,
    };
    const stored = await new Promise((resolve) => {
      let tx;
      try {
        tx = db.transaction(['audio', 'meta'], 'readwrite');
        tx.objectStore('audio').put({ pcm: int16Pcm, sampleRate, chunkTier }, key);
        tx.objectStore('meta').put(meta, key);
      } catch {
        resolve(false);
        return;
      }
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    });
    if (!stored) return;

    const previous = audioCacheSizes.get(key) || 0;
    if (!previous) audioCacheStats.entries += 1;
    audioCacheSizes.set(key, meta.size);
    audioCacheStats.bytes += meta.size - previous;
    if (
      audioCacheStats.bytes > AUDIO_MAX_BYTES ||
      audioCacheStats.entries > AUDIO_MAX_ENTRIES
    ) {
      await pruneAudioCache(db);
    }
  } catch {
    /* Storage may be full or blocked; playback still works. */
  }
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

async function createVoiceEntry(create, ort, lang, gender, tier, id, onProgress) {
  const key = `${lang}:${gender}:${tier}`;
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

  if (cancelled.has(id)) throw new Error('cancelled');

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
    engine: 'cdn',
    version: engineInfo.version,
    source: engineInfo.source,
  };
  return entry;
}

// One ONNX voice/session per language+voice+tier should ever be built at a
// time. Cancelling a job while it is loading the engine or compiling the
// session must not leave a second copy building in parallel when the user
// presses Play again; waiters share the in-flight creation instead.
function createVoice(create, ort, lang, gender, tier, id, onProgress) {
  const key = `${lang}:${gender}:${tier}`;
  const cached = voiceCache.get(key);
  if (cached) {
    onProgress(0, 0, true);
    return Promise.resolve(cached);
  }
  const pending = voiceLoads.get(key);
  if (pending) return pending;

  const load = createVoiceEntry(create, ort, lang, gender, tier, id, onProgress)
    .then((entry) => {
      voiceCache.set(key, entry);
      evictVoices();
      return entry;
    })
    .finally(() => {
      if (voiceLoads.get(key) === load) voiceLoads.delete(key);
    });
  voiceLoads.set(key, load);
  return load;
}

// The engine has its own sentence/clause splitter, but it treats dotted
// tokens such as "T.V.K", "U.S." and "p.m." as sentence ends (and can even
// insert spaces between the letters). We split text into sentences here with
// the same abbreviation-aware helper the reader and studio use, then hide
// every period from the engine with its own protected-dot marker. The engine
// restores those markers to "." after splitting, so each sentence reaches the
// model intact and as one clause.
const ENGINE_DOT_MARKER = '\uE000';

function splitSentences(text) {
  const clean = String(text || '').replace(/\s+/gu, ' ').trim();
  if (!clean) return [];
  const splitter = globalThis.ONSpeechText;
  if (splitter && typeof splitter.splitSentences === 'function') {
    const sentences = splitter.splitSentences(clean);
    if (sentences.length) return sentences;
  }
  return [clean];
}

function protectSentenceForEngine(sentence) {
  return String(sentence || '').replace(/\./g, ENGINE_DOT_MARKER);
}

// Keep a very short opening sentence ("From The Hindu.", "Big win.") with
// the sentence that follows it. Playback otherwise starts with a one-second
// clip and then waits for the headline to render before any real story audio
// arrives. Every sentence stays intact; only the buffering group grows.
const SHORT_SENTENCE_CHARS = 48;
const SPEECH_GROUP_MAX_CHARS = 220;

function groupSentencesForSpeech(sentences, source = '') {
  const offsets = [];
  let cursor = 0;
  for (const sentence of sentences) {
    let offset = source ? source.indexOf(sentence, cursor) : -1;
    if (offset < 0) offset = cursor;
    offsets.push(offset);
    cursor = offset + sentence.length;
  }
  const groups = [];
  for (let i = 0; i < sentences.length; i += 1) {
    const offset = offsets[i];
    let group = sentences[i];
    while (
      i + 1 < sentences.length &&
      group.length <= SHORT_SENTENCE_CHARS &&
      group.length + 1 + sentences[i + 1].length <= SPEECH_GROUP_MAX_CHARS
    ) {
      group = `${group} ${sentences[i + 1]}`;
      i += 1;
    }
    // `offset` is where this group begins in the normalized input text. The
    // player uses it (plus the text it asked us to speak from) to know exactly
    // which sentence is audible so pause/resume replays only that group.
    groups.push({ text: group, offset });
  }
  return groups;
}

function concatPcm(parts, totalLength) {
  const merged = new Float32Array(totalLength);
  let offset = 0;
  for (const part of parts) {
    merged.set(part, offset);
    offset += part.length;
  }
  return merged;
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
    const sourceText = String(message.text || '').replace(/\s+/gu, ' ').trim();
    const sentences = groupSentencesForSpeech(splitSentences(sourceText), sourceText);
    const db = await openAudioDb();
    const cacheKeys = sentences.map((sentence) =>
      sentenceCacheKey(lang, gender, tier, rate, sentence.text)
    );

    let cachedMeta = null;
    let allCached = false;
    if (db && sentences.length) {
      cachedMeta = await readCachedMetaMany(db, cacheKeys);
      allCached = cachedMeta.every(Boolean);
    }
    if (cancelled.has(id) || controller.signal.aborted) {
      post({ type: 'cancelled', id });
      return;
    }

    let entry = null;
    let readyPosted = false;

    const loadVoice = async () => {
      const [create, ort] = await Promise.all([loadEngine(), loadOrt()]);
      if (cancelled.has(id) || controller.signal.aborted) return null;
      if (!engineInfo.source) engineInfo.source = 'local';
      post({
        type: 'engine',
        id,
        version: engineInfo.version,
        source: engineInfo.source,
        tier,
      });
      // If a cancelled job owned the in-flight voice build, the shared
      // promise rejects with 'cancelled'; this job is still wanted, so retry
      // once it has cleared and reuse the cached model bytes.
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          return await createVoice(create, ort, lang, gender, tier, id, onProgress);
        } catch (error) {
          if (
            String(error?.message) === 'cancelled' &&
            !cancelled.has(id) &&
            !controller.signal.aborted
          ) {
            continue;
          }
          throw error;
        }
      }
      return null;
    };

    const announceReady = (info) => {
      readyPosted = true;
      post({
        type: 'ready',
        id,
        version: info.version,
        source: info.source,
        tier,
        fallback: Boolean(info.fallback),
        engine: info.engine,
      });
    };

    if (allCached) {
      // Every sentence is already on the device: skip the engine import, the
      // ONNX runtime and the model download/session creation entirely.
      const first = cachedMeta[0] || {};
      const source = first.source || engineInfo.source || 'local';
      const version = first.version || engineInfo.version;
      post({ type: 'engine', id, version, source, tier });
      announceReady({
        version,
        source,
        fallback: false,
        engine: first.engine || (source === 'cdn' ? 'cdn' : 'local'),
      });
    } else {
      entry = await loadVoice();
      if (!entry || cancelled.has(id) || controller.signal.aborted) {
        post({ type: 'cancelled', id });
        return;
      }
      announceReady(entry);
    }

    // Speak one complete sentence group at a time and only publish its audio
    // once the whole group is ready. A group is either one full sentence or a
    // tiny sentence joined to its successor, so the player can schedule long
    // buffers back to back instead of dropping to silence after a short
    // opener (which sounded like a gap right after "From The Hindu.") or
    // between every 0.5–0.8 s streaming window on slower machines.
    let index = 0;

    for (let sentenceIndex = 0; sentenceIndex < sentences.length; sentenceIndex += 1) {
      if (cancelled.has(id) || controller.signal.aborted) break;
      const sentence = sentences[sentenceIndex];
      const cacheKey = cacheKeys[sentenceIndex];

      if (db && cachedMeta && cachedMeta[sentenceIndex]) {
        const cached = await readCachedSentence(db, cacheKey);
        if (cancelled.has(id) || controller.signal.aborted) break;
        if (cached) {
          const pcm = cached.pcm;
          post(
            {
              type: 'chunk',
              id,
              pcm,
              sampleRate: cached.sampleRate,
              index: index++,
              clauseIndex: sentenceIndex,
              clauseCount: sentences.length,
              sentence: sentence.text,
              sentenceOffset: sentence.offset,
              tier: cached.tier,
            },
            [pcm.buffer]
          );
          continue;
        }
      }

      if (!entry) {
        entry = await loadVoice();
        if (!entry || cancelled.has(id) || controller.signal.aborted) {
          post({ type: 'cancelled', id });
          return;
        }
        if (!readyPosted || entry.fallback) announceReady(entry);
      }

      const parts = [];
      let totalSamples = 0;
      let sampleRate = 24000;
      let chunkTier = 'neural_onnx';

      const iterator = entry.voice.stream(protectSentenceForEngine(sentence.text), {
        lang,
        voice: gender,
        rate,
        signal: controller.signal,
        // The engine's low-memory streaming windows for the mobile tier, plus
        // its wider steady bucket for single-threaded WASM. This only changes
        // the vocoder window schedule, never which model tier was selected.
        mobileWasmStreaming: tier === 'mobile',
        singleThread: tier === 'mobile',
        // Keep an ordinary news sentence whole. Only a very long sentence is
        // allowed to fall back to the engine's clause/word safety split.
        maxClauseChars: Math.max(220, Math.min(480, sentence.text.length + 2)),
      });

      for await (const chunk of iterator) {
        if (cancelled.has(id) || controller.signal.aborted) break;
        const pcm =
          chunk?.pcm instanceof Float32Array
            ? chunk.pcm
            : new Float32Array(chunk?.pcm || []);
        if (!pcm.length) continue;
        // Copy: the engine may reuse its backing buffer for the next window.
        const copy = pcm.slice();
        parts.push(copy);
        totalSamples += copy.length;
        sampleRate = Number(chunk.sampleRate) || sampleRate;
        chunkTier = chunk.tier || chunkTier;
      }

      if (cancelled.has(id) || controller.signal.aborted) break;
      if (!totalSamples) continue;

      const pcm = concatPcm(parts, totalSamples);
      // Cache only real neural output. The 16-bit copy is made before the
      // Float32 buffer is transferred to the player (and detached).
      if (db && !entry.fallback && !/klatt/i.test(String(chunkTier || ''))) {
        const int16 = int16FromPcm(pcm);
        saveCachedSentence(db, cacheKey, int16, sampleRate, chunkTier).catch(() => {});
      }
      post(
        {
          type: 'chunk',
          id,
          pcm,
          sampleRate,
          index: index++,
          clauseIndex: sentenceIndex,
          clauseCount: sentences.length,
          sentence: sentence.text,
          sentenceOffset: sentence.offset,
          tier: chunkTier,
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
