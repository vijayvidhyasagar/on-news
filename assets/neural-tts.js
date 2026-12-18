/* ==========================================================================
   ON — Ninada neural voice (main-thread player)
   --------------------------------------------------------------------------
   Streams 24 kHz PCM from assets/tts-worker.js and schedules it on a single
   AudioContext. The worker owns the model and inference; this module only
   plays audio, reports progress and exposes a small stop() for pause/stop.

   Public API:
     isSupported()
     voiceTier()
     speak(text, options) -> Promise<{cancelled, fallback, tier, version, source}>
     stop()
     getEngine()
   ========================================================================== */

const WORKER_PATH = 'assets/tts-worker.js';
const MAX_LOOKAHEAD_SEC = 8;
const FALLBACK_VERSION = '5.1.2';

let worker = null;
let workerReady = false;
let workerMode = 'auto';
let audioCtx = null;
let jobSeq = 0;
let activeJob = null;
let nextStart = 0;
let pendingChunks = [];
let flushTimer = null;
let engine = { version: FALLBACK_VERSION, source: 'local', tier: '' };
let lastFallback = false;

function AudioContextClass() {
  return window.AudioContext || window.webkitAudioContext || null;
}

export function isSupported() {
  return Boolean(
    typeof Worker !== 'undefined' &&
      typeof WebAssembly === 'object' &&
      typeof WebAssembly.instantiate === 'function' &&
      typeof fetch === 'function' &&
      AudioContextClass() &&
      location.protocol !== 'file:'
  );
}

export function voiceTier() {
  const requested = String(
    new URLSearchParams(location.search).get('voiceTier') || ''
  ).toLowerCase();
  if (requested === 'mobile' || requested === 'studio') return requested;

  const ua = navigator.userAgent || '';
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const memory = Number(navigator.deviceMemory) || 0;
  const cores = Number(navigator.hardwareConcurrency) || 4;
  if (mobile || (memory && memory <= 4) || cores <= 4) return 'mobile';
  return 'studio';
}

export function getEngine() {
  return { ...engine };
}

function ensureWorker() {
  if (worker) return worker;
  worker = new Worker(new URL(WORKER_PATH, document.baseURI).href, { type: 'module' });
  worker.addEventListener('message', onWorkerMessage);
  worker.addEventListener('error', (event) => {
    if (activeJob) {
      failJob(activeJob, new Error(event.message || 'tts-worker-error'));
    }
  });
  worker.postMessage({ type: 'init', engine: workerMode });
  return worker;
}

export function useLocalEngine(local) {
  workerMode = local ? 'local' : 'auto';
  if (worker) worker.postMessage({ type: 'init', engine: workerMode });
}

function ensureAudio() {
  if (!audioCtx) {
    const Ctor = AudioContextClass();
    if (!Ctor) throw new Error('audio-unsupported');
    audioCtx = new Ctor({ latencyHint: 'playback' });
  }
  return audioCtx;
}

// Some environments never resolve `resume()` (headless browsers with no audio
// device, or a page that never received a gesture). Bound the wait so a
// blocked context becomes a normal `not-allowed` error the caller can handle
// instead of hanging the player.
async function resumeAudio(ctx, timeoutMs = 1500) {
  if (ctx.state === 'running') return true;
  let timer = null;
  try {
    await Promise.race([
      ctx.resume(),
      new Promise((resolve) => {
        timer = setTimeout(resolve, timeoutMs);
      }),
    ]);
  } catch {
    /* fall through to the state check */
  } finally {
    if (timer) clearTimeout(timer);
  }
  return ctx.state === 'running';
}

function clearFlushTimer() {
  if (flushTimer) {
    clearInterval(flushTimer);
    flushTimer = null;
  }
}

function scheduleChunk(job, pcm, sampleRate) {
  const ctx = ensureAudio();
  if (!pcm?.length) return;
  const buffer = ctx.createBuffer(1, pcm.length, sampleRate || 24000);
  buffer.copyToChannel(pcm, 0);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(ctx.destination);
  const when = Math.max(ctx.currentTime + 0.04, nextStart);
  source.start(when);
  nextStart = when + buffer.duration + 0.01;
  job.sources.add(source);
  source.onended = () => {
    job.sources.delete(source);
    if (job.workerDone && job.sources.size === 0) finishJob(job);
  };
  if (!job.started) {
    job.started = true;
    try {
      job.onStart?.(engine);
    } catch {
      /* UI callbacks must never break audio */
    }
  }
}

function pump(job) {
  if (activeJob !== job) return;
  const ctx = ensureAudio();
  while (pendingChunks.length && nextStart - ctx.currentTime < MAX_LOOKAHEAD_SEC) {
    const next = pendingChunks.shift();
    scheduleChunk(job, next.pcm, next.sampleRate);
    try {
      job.onClause?.({ index: next.clauseIndex, count: next.clauseCount });
    } catch {
      /* UI callbacks must never break audio */
    }
  }
  if (!pendingChunks.length) clearFlushTimer();
}

function armFlush(job) {
  if (flushTimer) return;
  flushTimer = setInterval(() => {
    if (activeJob !== job) {
      clearFlushTimer();
      return;
    }
    pump(job);
  }, 240);
}

function finishJob(job) {
  if (activeJob === job) {
    activeJob = null;
    pendingChunks = [];
    clearFlushTimer();
  }
  job.resolve({
    cancelled: false,
    fallback: job.fallback,
    tier: engine.tier,
    version: engine.version,
    source: engine.source,
  });
}

function failJob(job, error) {
  if (activeJob === job) {
    activeJob = null;
    pendingChunks = [];
    clearFlushTimer();
  }
  for (const source of job.sources) {
    try {
      source.stop();
    } catch {
      /* ignore */
    }
  }
  job.sources.clear();
  job.reject(error);
}

function onWorkerMessage(event) {
  const message = event.data || {};
  const job = activeJob;
  if (!job || message.id !== job.id) return;

  if (message.type === 'engine') {
    engine = {
      version: message.version || engine.version,
      source: message.source || engine.source,
      tier: message.tier || engine.tier,
    };
    return;
  }

  if (message.type === 'progress') {
    if (!message.total) return;
    try {
      job.onProgress?.({
        loaded: message.loaded || 0,
        total: message.total,
        cached: Boolean(message.cached),
      });
    } catch {
      /* ignore */
    }
    return;
  }

  if (message.type === 'ready') {
    engine = {
      version: message.version || engine.version,
      source: message.source || engine.source,
      tier: message.tier || engine.tier,
    };
    job.fallback = Boolean(message.fallback);
    lastFallback = job.fallback;
    try {
      job.onReady?.({ ...engine, fallback: job.fallback });
    } catch {
      /* ignore */
    }
    return;
  }

  if (message.type === 'chunk') {
    const pcm = message.pcm instanceof Float32Array
      ? message.pcm
      : new Float32Array(message.pcm || []);
    pendingChunks.push({
      pcm,
      sampleRate: Number(message.sampleRate) || 24000,
      clauseIndex: Number(message.clauseIndex) || 0,
      clauseCount: Number(message.clauseCount) || 0,
    });
    pump(job);
    return;
  }

  if (message.type === 'done') {
    job.workerDone = true;
    pump(job);
    if (!job.sources.size) finishJob(job);
    return;
  }

  if (message.type === 'cancelled') {
    if (activeJob === job) {
      activeJob = null;
      pendingChunks = [];
      clearFlushTimer();
    }
    job.resolve({
      cancelled: true,
      fallback: job.fallback,
      tier: engine.tier,
      version: engine.version,
      source: engine.source,
    });
    return;
  }

  if (message.type === 'error') {
    failJob(job, new Error(message.message || 'tts-failed'));
  }
}

export async function speak(text, options = {}) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) throw new Error('empty-text');
  if (!isSupported()) throw new Error('tts-unsupported');

  stop();

  const ctx = ensureAudio();
  if (!(await resumeAudio(ctx))) {
    throw new Error('not-allowed');
  }

  const id = ++jobSeq;
  nextStart = ctx.currentTime + 0.05;
  pendingChunks = [];

  const job = {
    id,
    started: false,
    workerDone: false,
    clauses: 0,
    sources: new Set(),
    fallback: false,
    onStart: options.onStart,
    onProgress: options.onProgress,
    onReady: options.onReady,
    onClause: options.onClause,
    resolve: null,
    reject: null,
  };

  const promise = new Promise((resolve, reject) => {
    job.resolve = resolve;
    job.reject = reject;
  });
  activeJob = job;
  armFlush(job);

  ensureWorker().postMessage({
    type: 'speak',
    id,
    text: clean,
    lang: String(options.lang || 'en').toLowerCase(),
    voice: options.voice === 'male' ? 'male' : 'female',
    rate: Number(options.rate) || 1,
    tier: options.tier === 'studio' ? 'studio' : voiceTier(),
  });

  return promise;
}

export function stop() {
  pendingChunks = [];
  clearFlushTimer();
  const job = activeJob;
  if (!job) return;
  activeJob = null;
  worker?.postMessage({ type: 'cancel', id: job.id });
  for (const source of job.sources) {
    try {
      source.stop();
    } catch {
      /* ignore */
    }
  }
  job.sources.clear();
  job.resolve({
    cancelled: true,
    fallback: job.fallback,
    tier: engine.tier,
    version: engine.version,
    source: engine.source,
  });
}

export function dispose() {
  stop();
  if (worker) {
    worker.postMessage({ type: 'dispose' });
    worker.terminate();
    worker = null;
  }
  if (audioCtx) {
    audioCtx.close().catch(() => {});
    audioCtx = null;
  }
}
