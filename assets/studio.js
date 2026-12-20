/* ==========================================================================
   ON Studio — full-screen broadcast controller
   --------------------------------------------------------------------------
   Reads the same news snapshots as the main site, presents each story in a
   lower-third, speaks it through the browser's speech engine, and keeps the
   3D anchor alive with studio actions.

   Everything is static-hostable. Query parameters:
     ?lang=ta        language channel (ta, en, hi, te, ml, kn, bn, mr)
     ?shot=wide      wide | medium | close
     ?scene=newsroom newsroom | amber | teal | midnight | crimson | graphite
     ?green=1        chroma-key green background for OBS
     ?autoplay=1     start without a click (use with an audio-friendly browser)
     ?controls=0     never auto-show the operator panel
     ?actions=0      disable automatic studio actions
     ?advance=0      stop after the last story instead of looping
     ?images=0       replace the wall-screen photo with the branded fallback
     ?rate=1.0       pace multiplier (0.6 – 1.6); language baseline applies
     ?music=0        disable the studio background music
     ?musicVolume=0.3 background-music level (0 – 1)
     ?speechVolume=1 spoken-news level (0 – 1)
   ========================================================================== */

const FALLBACK_LANGS = {
  ta: { nativeLabel: 'ON தமிழ்', speechLang: 'ta-IN', voicePrefix: 'ta', charsPerSecond: 10.5, locale: 'ta-IN' },
  en: { nativeLabel: 'ON English', speechLang: 'en-IN', voicePrefix: 'en', charsPerSecond: 14.7, locale: 'en-IN' },
  hi: { nativeLabel: 'ON हिन्दी', speechLang: 'hi-IN', voicePrefix: 'hi', charsPerSecond: 10.2, locale: 'hi-IN' },
  te: { nativeLabel: 'ON తెలుగు', speechLang: 'te-IN', voicePrefix: 'te', charsPerSecond: 9.8, locale: 'te-IN' },
  ml: { nativeLabel: 'ON മലയാളം', speechLang: 'ml-IN', voicePrefix: 'ml', charsPerSecond: 9.6, locale: 'ml-IN' },
  kn: { nativeLabel: 'ON ಕನ್ನಡ', speechLang: 'kn-IN', voicePrefix: 'kn', charsPerSecond: 9.8, locale: 'kn-IN' },
  bn: { nativeLabel: 'ON বাংলা', speechLang: 'bn-IN', voicePrefix: 'bn', charsPerSecond: 10.4, locale: 'bn-IN' },
  mr: { nativeLabel: 'ON मराठी', speechLang: 'mr-IN', voicePrefix: 'mr', charsPerSecond: 10.1, locale: 'mr-IN' },
};

const LANGS = window.ON_LANGUAGES || FALLBACK_LANGS;
const ORDER = (window.ON_LANGUAGE_ORDER || ['ta', 'en', 'hi', 'te', 'ml', 'kn', 'bn', 'mr'])
  .filter((code) => LANGS[code]);

// Studio backdrops. The names map to `body[data-scene]` rules in studio.css,
// so adding a scene only needs one option here and one CSS block.
const SCENES = ['newsroom', 'amber', 'teal', 'midnight', 'crimson', 'graphite'];
const SCENE_LABELS = {
  newsroom: 'Newsroom',
  amber: 'Amber desk',
  teal: 'Teal studio',
  midnight: 'Midnight',
  crimson: 'Crimson',
  graphite: 'Graphite',
};

const UI = {
  ta: {
    tag: 'முக்கிய செய்தி',
    breaking: 'அவசரச் செய்தி',
    next: 'அடுத்து',
    loading: 'செய்திகள் ஏற்றப்படுகின்றன…',
    empty: 'இப்போது செய்திகள் இல்லை.',
    silent: 'இந்த மொழிக்கு குரல் இல்லை — செய்திகள் அமைதியாக ஓடுகின்றன.',
    blocked: 'ஒலி தடைபட்டது — ஒலிக்கு ஒருமுறை கிளிக் செய்யுங்கள்.',
    nextIn: 'அடுத்த செய்தி விரைவில்…',
    complete: 'செய்தி முடிந்தது',
    refreshing: 'புதிய செய்திகள் ஏற்றப்படுகின்றன…',
  },
  en: {
    tag: 'Top story',
    breaking: 'Breaking news',
    next: 'Next',
    loading: 'Loading the newsroom…',
    empty: 'No stories available right now.',
    silent: 'No voice installed for this language — running silently.',
    blocked: 'Audio was blocked — click once to enable sound.',
    nextIn: 'Next story coming up…',
    complete: 'Story complete',
    refreshing: 'Refreshing the latest headlines…',
  },
  hi: {
    tag: 'मुख्य खबर',
    breaking: 'ब्रेकिंग न्यूज़',
    next: 'अगला',
    loading: 'समाचार लोड हो रहे हैं…',
    empty: 'अभी कोई खबर नहीं है।',
    silent: 'इस भाषा के लिए आवाज़ नहीं है — खबरें शांत रूप से चल रही हैं।',
    blocked: 'आवाज़ रुकी हुई है — आवाज़ के लिए एक बार क्लिक करें।',
    nextIn: 'अगली खबर जल्द…',
    complete: 'खबर पूरी हुई',
    refreshing: 'नई खबरें लोड हो रही हैं…',
  },
  te: {
    tag: 'ప్రధాన వార్త',
    breaking: 'బ్రేకింగ్ న్యూస్',
    next: 'తదుపరి',
    loading: 'వార్తలు లోడ్ అవుతున్నాయి…',
    empty: 'ఇప్పుడు వార్తలు లేవు.',
    silent: 'ఈ భాషకు వాయిస్ లేదు — వార్తలు నిశ్శబ్దంగా నడుస్తున్నాయి.',
    blocked: 'ఆడియో నిరోధించబడింది — ఒకసారి క్లిక్ చేయండి.',
    nextIn: 'తదుపరి వార్త…',
    complete: 'వార్త పూర్తయింది',
    refreshing: 'కొత్త వార్తలు లోడ్ అవుతున్నాయి…',
  },
  ml: {
    tag: 'പ്രധാന വാർത്ത',
    breaking: 'ബ്രേക്കിംഗ് ന്യൂസ്',
    next: 'അടുത്തത്',
    loading: 'വാർത്തകൾ ലോഡ് ചെയ്യുന്നു…',
    empty: 'ഇപ്പോൾ വാർത്തകളില്ല.',
    silent: 'ഈ ഭാഷയ്ക്ക് ശബ്ദം ഇല്ല — വാർത്തകൾ നിശ്ശബ്ദമായി പോകുന്നു.',
    blocked: 'ഓഡിയോ തടഞ്ഞു — ഒരിക്കൽ ക്ലിക്ക് ചെയ്യുക.',
    nextIn: 'അടുത്ത വാർത്ത…',
    complete: 'വാർത്ത പൂർത്തിയായി',
    refreshing: 'പുതിയ വാർത്തകൾ ലോഡ് ചെയ്യുന്നു…',
  },
  kn: {
    tag: 'ಮುಖ್ಯ ಸುದ್ದಿ',
    breaking: 'ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್',
    next: 'ಮುಂದೆ',
    loading: 'ಸುದ್ದಿ ಲೋಡ್ ಆಗುತ್ತಿದೆ…',
    empty: 'ಸದ್ಯಕ್ಕೆ ಸುದ್ದಿ ಇಲ್ಲ.',
    silent: 'ಈ ಭಾಷೆಗೆ ಧ್ವನಿ ಇಲ್ಲ — ಸುದ್ದಿ ಮೌನವಾಗಿ ನಡೆಯುತ್ತಿದೆ.',
    blocked: 'ಆಡಿಯೋ ತಡೆಯಾಗಿದೆ — ಒಮ್ಮೆ ಕ್ಲಿಕ್ ಮಾಡಿ.',
    nextIn: 'ಮುಂದಿನ ಸುದ್ದಿ…',
    complete: 'ಸುದ್ದಿ ಮುಗಿಯಿತು',
    refreshing: 'ಹೊಸ ಸುದ್ದಿ ಲೋಡ್ ಆಗುತ್ತಿದೆ…',
  },
  bn: {
    tag: 'প্রধান খবর',
    breaking: 'ব্রেকিং নিউজ',
    next: 'পরবর্তী',
    loading: 'খবর লোড হচ্ছে…',
    empty: 'এখন কোনো খবর নেই।',
    silent: 'এই ভাষার জন্য ভয়েস নেই — খবর চুপচাপ চলছে।',
    blocked: 'অডিও ব্লক হয়েছে — একবার ক্লিক করুন।',
    nextIn: 'পরের খবর আসছে…',
    complete: 'খবর শেষ',
    refreshing: 'নতুন খবর লোড হচ্ছে…',
  },
  mr: {
    tag: 'मुख्य बातमी',
    breaking: 'ब्रेकिंग न्यूज',
    next: 'पुढील',
    loading: 'बातम्या लोड होत आहेत…',
    empty: 'सध्या बातम्या नाहीत.',
    silent: 'या भाषेसाठी आवाज नाही — बातम्या शांतपणे सुरू आहेत.',
    blocked: 'ऑडिओ थांबला — एकदा क्लिक करा.',
    nextIn: 'पुढील बातमी…',
    complete: 'बातमी पूर्ण',
    refreshing: 'नवीन बातम्या लोड होत आहेत…',
  },
};

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

/* --------------------------------------------------------------------------
   Speech profiles
   --------------------------------------------------------------------------
   Indic system voices often sound rushed at 1.0x. A slightly slower baseline,
   shorter chunks, and a short gap between chunks make Tamil (and the other
   Indic channels) noticeably clearer without changing the English pace. The
   `rate` parameter and the operator pace control multiply this baseline.
   -------------------------------------------------------------------------- */

const SPEECH_PROFILES = {
  ta: {
    baseline: 0.9,
    pitch: 1,
    pause: 180,
    maxChunk: 110,
    test: 'வணக்கம். இது ON ஸ்டுடியோ குரல் சோதனை. தமிழ் குரல் தெளிவாகக் கேட்கிறதா?',
  },
  en: {
    baseline: 1,
    pitch: 1,
    pause: 90,
    maxChunk: 150,
    test: 'This is a voice check for ON Studio.',
  },
  hi: {
    baseline: 0.92,
    pitch: 1,
    pause: 160,
    maxChunk: 120,
    test: 'नमस्ते। यह ON स्टूडियो की आवाज़ जाँच है।',
  },
  te: {
    baseline: 0.9,
    pitch: 1,
    pause: 170,
    maxChunk: 115,
    test: 'నమస్తే. ఇది ON స్టూడియో వాయిస్ పరీక్ష.',
  },
  ml: {
    baseline: 0.88,
    pitch: 1,
    pause: 180,
    maxChunk: 105,
    test: 'നമസ്കാരം. ഇത് ON സ്റ്റുഡിയോ വോയിസ് പരിശോധനയാണ്.',
  },
  kn: {
    baseline: 0.9,
    pitch: 1,
    pause: 170,
    maxChunk: 115,
    test: 'ನಮಸ್ಕಾರ. ಇದು ON ಸ್ಟುಡಿಯೋ ಧ್ವನಿ ಪರೀಕ್ಷೆ.',
  },
  bn: {
    baseline: 0.9,
    pitch: 1,
    pause: 170,
    maxChunk: 115,
    test: 'নমস্কার। এটি ON স্টুডিওর ভয়েস পরীক্ষা।',
  },
  mr: {
    baseline: 0.9,
    pitch: 1,
    pause: 170,
    maxChunk: 115,
    test: 'नमस्कार. ही ON स्टुडिओची आवाज चाचणी आहे.',
  },
};

const SPEECH_PROFILE_FALLBACK = {
  baseline: 1,
  pitch: 1,
  pause: 120,
  maxChunk: 130,
  test: 'This is a voice check for ON Studio.',
};

const PACE_OPTIONS = [0.8, 0.9, 1, 1.1, 1.2, 1.3];
const VOICE_STORAGE_KEY = 'on-studio-voices';
const NEURAL_VOICE_KEY = 'on-studio-neural-voice';
const NEURAL_MODULE_PATH = 'assets/neural-tts.js';
const NEURAL_BYTES = { studio: 28, mobile: 22 };
const MAX_VOICE_OPTIONS = 16;
const DEFAULT_MUSIC_VOLUME = 0.3;
const DEFAULT_DUCK_VOLUME = 0.18;
const DEFAULT_TICKER_SPEED = 90;
const DEFAULT_QR_TEXT = '@ONNews';
const DEFAULT_QR_NOTE = 'Scan for the latest headlines';
const DEFAULT_SPONSOR_TEXT = 'Your brand here';
const DEFAULT_OFFLINE_TITLE = 'We are experiencing technical difficulties';
const DEFAULT_OFFLINE_TEXT = 'We will be right back with the latest headlines.';

// Every optional studio feature is a URL-backed flag. They all default to off,
// so an existing studio link keeps the original broadcast exactly.
const FEATURE_KEYS = [
  'stream', 'override', 'duck', 'brand', 'rundown', 'templates',
  'photo', 'qr', 'sponsor', 'offline', 'substyle', 'looks',
];
const FEATURE_PARAMS = {
  stream: 'stream',
  override: 'override',
  duck: 'duck',
  brand: 'brand',
  rundown: 'rundown',
  templates: 'templates',
  photo: 'photo',
  qr: 'qr',
  sponsor: 'sponsor',
  offline: 'offline',
  substyle: 'substyle',
  looks: 'looks',
};

// Read a 0–1 URL volume, keeping an explicit 0 instead of falling back to the
// default the way `parseFloat(x) || fallback` would.
function volumeParam(name, fallback) {
  const raw = params.get(name);
  if (raw === null || raw === '') return fallback;
  const value = parseFloat(raw);
  return Number.isFinite(value) ? clamp(value, 0, 1) : fallback;
}

// Read a clamped numeric placement value. Keeps an explicit 0 and ignores
// malformed or out-of-range input instead of letting it break the layout.
function numberParam(name, fallback, min, max) {
  const raw = params.get(name);
  if (raw === null || raw === '') return fallback;
  const value = parseFloat(raw);
  return Number.isFinite(value) ? clamp(value, min, max) : fallback;
}

// Read a short text URL parameter, trimming whitespace and capping the length
// so a malformed link cannot inject an enormous string into the broadcast.
function textParam(name, fallback = '', max = 220) {
  const raw = params.get(name);
  if (raw === null) return fallback;
  return String(raw).replace(/\s+/g, ' ').trim().slice(0, max) || fallback;
}

function hexParam(name, fallback = '') {
  const raw = textParam(name, '', 7).toLowerCase();
  return /^#[0-9a-f]{6}$/.test(raw) ? raw : fallback;
}

/* --------------------------------------------------------------------------
   Override topic desk
   --------------------------------------------------------------------------
   The desk is an extension of the Manual override feature. Text and remote
   media URLs are stored in localStorage; uploaded blobs live in IndexedDB so
   a reload keeps the same show without putting megabytes in the URL.
   -------------------------------------------------------------------------- */

const TOPIC_STORE_KEY = 'on-studio-override-topics';
const TOPIC_MEDIA_DB = 'on-studio-override-media';
const TOPIC_MEDIA_STORE = 'media';
const TOPIC_LIMIT = 12;
const TOPIC_TEXT_LIMIT = 2000;
// How long an enlarged topic photo stays on screen after the read. Videos use
// their own duration instead.
const TOPIC_MEDIA_HOLD = 8000;
// A short beat between the last spoken word and the enlarged media moment, so
// the banner and the image screen do not cut away mid-sentence.
const TOPIC_MEDIA_DELAY = 600;

function makeTopicId() {
  if (window.crypto && typeof window.crypto.randomUUID === 'function') {
    return `t${window.crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  }
  return `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function blankTopic() {
  return {
    id: makeTopicId(),
    headline: '',
    source: '',
    summary: '',
    ticker: '',
    image: '',
    imageRemote: '',
    imageName: '',
    hasImage: false,
    video: '',
    videoRemote: '',
    videoName: '',
    hasVideo: false,
    fullscreen: false,
  };
}

function topicText(value, max = 220) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function normalizeStoredTopic(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = /^[a-z0-9-]{1,40}$/i.test(String(raw.id || '')) ? String(raw.id) : makeTopicId();
  const imageRemote = safeUrl(topicText(raw.imageRemote, TOPIC_TEXT_LIMIT));
  const videoRemote = safeUrl(topicText(raw.videoRemote, TOPIC_TEXT_LIMIT));
  const imageName = topicText(raw.imageName, 160);
  const videoName = topicText(raw.videoName, 160);
  return {
    id,
    headline: topicText(raw.headline, 220),
    source: topicText(raw.source, 80),
    summary: topicText(raw.summary, 400),
    ticker: topicText(raw.ticker, 220),
    image: imageRemote,
    imageRemote,
    imageName,
    hasImage: Boolean(raw.hasImage) && Boolean(imageName),
    video: videoRemote,
    videoRemote,
    videoName,
    hasVideo: Boolean(raw.hasVideo) && Boolean(videoName),
    fullscreen: Boolean(raw.fullscreen),
  };
}

function readOverrideTopicStore() {
  try {
    const parsed = JSON.parse(localStorage.getItem(TOPIC_STORE_KEY) || 'null');
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.topics) ? parsed.topics : [];
    const topics = list.map(normalizeStoredTopic).filter(Boolean).slice(0, TOPIC_LIMIT);
    const activeId = typeof parsed?.activeId === 'string' ? parsed.activeId : '';
    return { topics, activeId };
  } catch {
    return { topics: [], activeId: '' };
  }
}

const TOPIC_STORED = readOverrideTopicStore();


function speechProfile(lang = state.lang) {
  return SPEECH_PROFILES[lang] || SPEECH_PROFILE_FALLBACK;
}

function speechRate(lang = state.lang) {
  return clamp(state.rate * speechProfile(lang).baseline, 0.6, 1.6);
}

function readVoicePrefs() {
  try {
    const parsed = JSON.parse(localStorage.getItem(VOICE_STORAGE_KEY) || 'null');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function readNeuralVoicePref() {
  try {
    return localStorage.getItem(NEURAL_VOICE_KEY) === 'male' ? 'male' : 'female';
  } catch {
    return 'female';
  }
}

function saveNeuralVoicePref() {
  try {
    localStorage.setItem(NEURAL_VOICE_KEY, state.neuralVoice);
  } catch {
    /* storage can be unavailable in private or file modes */
  }
}

function saveVoicePrefs() {
  try {
    localStorage.setItem(VOICE_STORAGE_KEY, JSON.stringify(state.voiceByLang));
  } catch {
    /* storage can be unavailable in private or file modes */
  }
}
const STATIC_MODE =
  params.get('static') === '1' ||
  document.documentElement.dataset.mode === 'static' ||
  /(^|\.)github\.io$/i.test(location.hostname) ||
  /(^|\.)pages\.dev$/i.test(location.hostname) ||
  location.protocol === 'file:';

const pick = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);

const state = {
  lang: ORDER.includes(params.get('lang')) ? params.get('lang') : 'en',
  shot: pick(params.get('shot'), ['wide', 'medium', 'close'], 'wide'),
  scene: pick(params.get('scene'), SCENES, 'newsroom'),
  // Presenter and story-card layout. These are CSS-only customisations, so
  // they never fight the anchor's own root-motion or shot transforms.
  anchorModel: pick(params.get('anchorModel'), ['female', 'male'], 'female'),
  modelSize: pick(params.get('modelSize'), ['small', 'medium', 'large'], 'medium'),
  modelAlign: pick(params.get('modelAlign'), ['left', 'center', 'right'], 'center'),
  modelLevel: pick(params.get('modelLevel'), ['low', 'normal', 'high'], 'normal'),
  cardSize: pick(params.get('cardSize'), ['compact', 'standard', 'wide'], 'standard'),
  cardAlign: pick(params.get('cardAlign'), ['left', 'center', 'right'], 'left'),
  cardLevel: pick(params.get('cardLevel'), ['low', 'normal', 'high'], 'normal'),
  // Free placement layered on top of the size/alignment presets. Presenter
  // offsets are percentages of the stage; card offsets are viewport units so
  // a shared link keeps the same composition at different window sizes.
  modelX: numberParam('modelX', 0, -80, 80),
  modelY: numberParam('modelY', 0, -80, 80),
  modelScale: numberParam('modelScale', 1, 0.4, 2.5),
  cardX: numberParam('cardX', 0, -90, 90),
  cardY: numberParam('cardY', 0, -90, 90),
  cardScale: numberParam('cardScale', 1, 0.4, 2.5),
  // The remaining broadcast overlays share the same additive placement model.
  // Offsets are viewport units so a shared link keeps its composition at any
  // window size; the scale multiplier is applied per overlay in the stylesheet.
  screenX: numberParam('screenX', 0, -100, 100),
  screenY: numberParam('screenY', 0, -100, 100),
  screenScale: numberParam('screenScale', 1, 0.3, 3),
  nextX: numberParam('nextX', 0, -100, 100),
  nextY: numberParam('nextY', 0, -100, 100),
  nextScale: numberParam('nextScale', 1, 0.3, 3),
  subtitleX: numberParam('subtitleX', 0, -100, 100),
  subtitleY: numberParam('subtitleY', 0, -100, 100),
  subtitleScale: numberParam('subtitleScale', 1, 0.3, 3),
  tickerX: numberParam('tickerX', 0, -100, 100),
  tickerY: numberParam('tickerY', 0, -100, 100),
  tickerScale: numberParam('tickerScale', 1, 0.3, 3),
  topbarX: numberParam('topbarX', 0, -100, 100),
  topbarY: numberParam('topbarY', 0, -100, 100),
  topbarScale: numberParam('topbarScale', 1, 0.3, 3),
  watermarkX: numberParam('watermarkX', 0, -100, 100),
  watermarkY: numberParam('watermarkY', 0, -100, 100),
  watermarkScale: numberParam('watermarkScale', 1, 0.3, 3),
  arranging: false,
  arrangeTarget: 'model',
  guides: true,
  layoutTimer: null,
  green: params.get('green') === '1',
  bare: params.get('bare') === '1',
  images: params.get('images') !== '0',
  // Layer visibility for compositing. Each group can be hidden independently
  // of green screen, so an operator can key only the anchor or only the cards.
  showAnchor: params.get('anchor') !== '0',
  showCards: params.get('cards') !== '0',
  showScreen: params.get('screen') !== '0',
  autoActions: params.get('actions') !== '0',
  autoAdvance: params.get('advance') !== '0',
  allowControls: params.get('controls') !== '0',
  rate: clamp(parseFloat(params.get('rate')) || 1, 0.6, 1.6),
  // Background music + independent speech/music levels. Music starts with the
  // broadcast; the start click is also the gesture browsers need for audio.
  music: params.get('music') !== '0',
  musicVolume: volumeParam('musicVolume', DEFAULT_MUSIC_VOLUME),
  speechVolume: volumeParam('speechVolume', 1),
  // Optional studio features. Flags are URL-backed and default off; the
  // settings below them stay in the URL so a copied link restores the setup.
  features: Object.fromEntries(
    FEATURE_KEYS.map((key) => [key, params.get(FEATURE_PARAMS[key]) === '1'])
  ),
  duckVolume: volumeParam('duckVolume', DEFAULT_DUCK_VOLUME),
  ducking: false,
  breaking: params.get('obreak') === '1',
  overrideSpeaking: false,
  overrideSpoken: false,
  // The topic desk is the only override surface. Its list and media are local
  // session/show state, not URL state; only the active topic id travels in the
  // link so a restored `obreak=1` reopens the right card.
  overrideTopics: TOPIC_STORED.topics,
  activeTopicId: params.get('otopic') ||
    (params.get('obreak') === '1' ? TOPIC_STORED.activeId : ''),
  videoStageActive: false,
  mediaStageMode: '',
  mediaStageTopicId: '',
  mediaStageTimer: null,
  mediaStageRemaining: 0,
  mediaStageStartedAt: 0,
  // Set when the browser blocks audible autoplay and the video falls back to
  // muted playback, so its native controls stay visible for unmuting.
  mediaStageSoundBlocked: false,
  // A topic's image/video is presented once per read, after the speech ends.
  mediaPresentTimer: null,
  mediaPresentedTopicId: '',
  // After an override read (and its one media moment) the rundown resumes on
  // its own when Auto advance is on. One pending return at a time.
  overrideReturnPending: false,
  overrideReturnTimer: null,
  videoBarTimer: null,
  topicSaveTimer: null,
  mediaDb: null,
  brandName: textParam('brandName', '', 40),
  brandTag: textParam('brandTag', '', 80),
  brandAccent: hexParam('accent', ''),
  brandLogo: safeUrl(textParam('logo', '')),
  watermarkText: textParam('watermarkText', '', 60),
  tickerSpeed: numberParam('tickerSpeed', DEFAULT_TICKER_SPEED, 30, 220),
  storyHold: numberParam('hold', 0, 0, 600),
  template: pick(params.get('template'), ['standard', 'breaking', 'quote', 'market', 'sponsor', 'minimal'], 'standard'),
  subtitleStyle: pick(params.get('subtitleStyle'), ['solid', 'soft', 'glass', 'bold', 'minimal'], 'solid'),
  look: pick(params.get('look'), ['none', 'breaking', 'minimal', 'brand'], 'none'),
  qrText: textParam('qrText', DEFAULT_QR_TEXT, 80),
  qrNote: textParam('qrNote', DEFAULT_QR_NOTE, 120),
  qrImage: safeUrl(textParam('qrImage', '')),
  sponsorText: textParam('sponsorText', DEFAULT_SPONSOR_TEXT, 120),
  sponsorImage: safeUrl(textParam('sponsorImage', '')),
  sponsorEvery: numberParam('sponsorEvery', 3, 1, 20),
  sponsorDuration: numberParam('sponsorDuration', 6, 2, 30),
  sponsorCount: 0,
  sponsorActive: false,
  offlineTitle: textParam('offlineTitle', DEFAULT_OFFLINE_TITLE, 120),
  offlineText: textParam('offlineText', DEFAULT_OFFLINE_TEXT, 200),
  offlineActive: false,
  offlinePreviewTimer: null,
  sponsorTimer: null,
  started: false,
  paused: false,
  // The initial news request. The start button may be clicked before it
  // finishes, so beginBroadcast waits on this instead of starting a second
  // fetch. init() clears it once settled.
  bootLoad: null,
  stories: [],
  index: -1,
  liveActionIndex: 0,
  source: '',
  token: 0,
  chunks: [],
  chunkIndex: 0,
  chunkChars: 0,
  storyChars: 0,
  storyDuration: 12,
  playElapsed: 0,
  storyActive: false,
  // True only while the current chunk is actually producing audio. Loading
  // the model or waiting for the next sentence must not advance the progress
  // estimate or trip the end-of-story watchdog.
  chunkSpeaking: false,
  silent: false,
  // The on-device studio voice is the default engine. `engine=system` restores
  // the device voice for a show, and picking a device voice in the panel does
  // the same for the rest of the session.
  engine: params.get('engine') === 'system' ? 'system' : 'ninada',
  neuralVoice: readNeuralVoicePref(),
  neural: {
    supported: null,
    tier: '',
    loaded: 0,
    total: 0,
    fallback: false,
    ready: false,
  },
  neuralBlocked: false,
  testToken: 0,
  speechAvailable: 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window,
  voices: [],
  voice: null,
  voiceByLang: readVoicePrefs(),
  anchor: null,
  anchorPromise: null,
  advanceTimer: null,
  chunkTimer: null,
  resumeAdvance: false,
  // True while the end-of-cycle refresh is fetching a newer list. Guards
  // against a second refresh starting while the first one is still running.
  refreshing: false,
  statusTimer: null,
  progressTimer: null,
  watchdog: null,
  tickerText: '',
};

const els = {
  screen: $('studioScreen'),
  anchorStage: $('anchorStage'),
  clock: $('studioClock'),
  date: $('studioDate'),
  live: $('studioLive'),
  langPill: $('studioLangPill'),
  lowerThird: $('studioLowerThird'),
  source: $('ltSource'),
  tag: $('ltTag'),
  headline: $('ltHeadline'),
  summary: $('ltSummary'),
  progress: $('ltProgress'),
  index: $('ltIndex'),
  wallScreen: $('studioWallScreen'),
  screenImage: $('screenImage'),
  screenVideo: $('screenVideo'),
  screenSource: $('screenSource'),
  screenIndex: $('screenIndex'),
  screenGlyph: $('screenGlyph'),
  next: $('studioNext'),
  nextTitle: $('nextTitle'),
  topbar: $('studioTopbar'),
  tickerBar: $('studioTicker'),
  watermark: $('studioWatermark'),
  ticker: $('tickerRun'),
  subtitle: $('studioSubtitle'),
  start: $('studioStart'),
  startBtn: $('startBtn'),
  startHint: $('startHint'),
  bgm: $('studioBgm'),
  brandName: $('brandName'),
  brandTag: $('brandTag'),
  brandLogo: $('brandLogo'),
  brandMark: document.querySelector('.brand-mark'),
  photo: $('studioPhoto'),
  photoImage: $('photoImage'),
  photoBrand: $('photoBrand'),
  breaking: $('studioBreaking'),
  breakingFlag: $('breakingFlag'),
  breakingSource: $('breakingSource'),
  breakingHeadline: $('breakingHeadline'),
  breakingSummary: $('breakingSummary'),
  social: $('studioSocial'),
  socialHandle: $('socialHandle'),
  socialNote: $('socialNote'),
  socialQrGrid: $('socialQrGrid'),
  socialQrImage: $('socialQrImage'),
  sponsor: $('studioSponsor'),
  sponsorText: $('sponsorText'),
  sponsorImage: $('sponsorImage'),
  offline: $('studioOffline'),
  offlineMark: $('offlineMark'),
  offlineTitle: $('offlineTitle'),
  offlineText: $('offlineText'),
  controls: $('studioControls'),
  ctrlLang: $('ctrlLang'),
  ctrlShot: $('ctrlShot'),
  ctrlScene: $('ctrlScene'),
  ctrlVoice: $('ctrlVoice'),
  ctrlPace: $('ctrlPace'),
  ctrlSpeechVolume: $('ctrlSpeechVolume'),
  ctrlSpeechVolumeValue: $('ctrlSpeechVolumeValue'),
  ctrlMusicVolume: $('ctrlMusicVolume'),
  ctrlMusicVolumeValue: $('ctrlMusicVolumeValue'),
  ctrlTestVoice: $('ctrlTestVoice'),
  ctrlAnchorModel: $('ctrlAnchorModel'),
  ctrlModelSize: $('ctrlModelSize'),
  ctrlModelAlign: $('ctrlModelAlign'),
  ctrlModelLevel: $('ctrlModelLevel'),
  ctrlCardSize: $('ctrlCardSize'),
  ctrlCardAlign: $('ctrlCardAlign'),
  ctrlCardLevel: $('ctrlCardLevel'),
  ctrlActions: $('ctrlActions'),
  ctrlAuto: $('ctrlAuto'),
  ctrlGreen: $('ctrlGreen'),
  ctrlAutoAdvance: $('ctrlAutoAdvance'),
  ctrlAnchor: $('ctrlAnchor'),
  ctrlCards: $('ctrlCards'),
  ctrlScreen: $('ctrlScreen'),
  ctrlImages: $('ctrlImages'),
  ctrlMusic: $('ctrlMusic'),
  featStream: $('featStream'),
  featDuck: $('featDuck'),
  featBrand: $('featBrand'),
  featRundown: $('featRundown'),
  featTemplates: $('featTemplates'),
  featPhoto: $('featPhoto'),
  featQr: $('featQr'),
  featSponsor: $('featSponsor'),
  featOffline: $('featOffline'),
  featSubstyle: $('featSubstyle'),
  featLooks: $('featLooks'),
  ctrlAddTopic: $('ctrlAddTopic'),
  ctrlPrevTopic: $('ctrlPrevTopic'),
  ctrlNextTopic: $('ctrlNextTopic'),
  ctrlClearTopicOverride: $('ctrlClearTopicOverride'),
  ctrlTopicList: $('ctrlTopicList'),
  ctrlTopicReadout: $('ctrlTopicReadout'),
  ctrlTopicCount: $('ctrlTopicCount'),
  ctrlTabStudio: $('ctrlTabStudio'),
  ctrlTabOverride: $('ctrlTabOverride'),
  ctrlTabBroadcast: $('ctrlTabBroadcast'),
  ctrlTabVoice: $('ctrlTabVoice'),
  ctrlPaneStudio: $('ctrlPaneStudio'),
  ctrlPaneOverride: $('ctrlPaneOverride'),
  ctrlPaneBroadcast: $('ctrlPaneBroadcast'),
  ctrlPaneVoice: $('ctrlPaneVoice'),
  videoStage: $('studioVideoStage'),
  videoStagePlayer: $('videoStagePlayer'),
  videoStageImage: $('videoStageImage'),
  videoStageClose: $('videoStageClose'),
  videoStageLabel: $('videoStageLabel'),
  ctrlTickerSpeed: $('ctrlTickerSpeed'),
  ctrlTickerSpeedValue: $('ctrlTickerSpeedValue'),
  ctrlStoryHold: $('ctrlStoryHold'),
  ctrlRundown: $('ctrlRundown'),
  ctrlBrandName: $('ctrlBrandName'),
  ctrlBrandTag: $('ctrlBrandTag'),
  ctrlAccent: $('ctrlAccent'),
  ctrlLogo: $('ctrlLogo'),
  ctrlWatermarkText: $('ctrlWatermarkText'),
  ctrlTemplate: $('ctrlTemplate'),
  ctrlSubtitleStyle: $('ctrlSubtitleStyle'),
  ctrlQrText: $('ctrlQrText'),
  ctrlQrNote: $('ctrlQrNote'),
  ctrlQrImage: $('ctrlQrImage'),
  ctrlSponsorText: $('ctrlSponsorText'),
  ctrlSponsorImage: $('ctrlSponsorImage'),
  ctrlSponsorEvery: $('ctrlSponsorEvery'),
  ctrlSponsorDuration: $('ctrlSponsorDuration'),
  ctrlPreviewSponsor: $('ctrlPreviewSponsor'),
  ctrlOfflineTitle: $('ctrlOfflineTitle'),
  ctrlOfflineText: $('ctrlOfflineText'),
  ctrlPreviewOffline: $('ctrlPreviewOffline'),
  ctrlLook: $('ctrlLook'),
  ctrlPlay: $('ctrlPlay'),
  ctrlSkip: $('ctrlSkip'),
  ctrlHide: $('ctrlHide'),
  ctrlClose: $('ctrlClose'),
  ctrlScroll: $('ctrlScroll'),
  ctrlResetLayout: $('ctrlResetLayout'),
  ctrlPresets: document.querySelectorAll('[data-preset]'),
  ctrlArrange: $('ctrlArrange'),
  ctrlResetPlacement: $('ctrlResetPlacement'),
  ctrlCopyLink: $('ctrlCopyLink'),
  ctrlPlacementReadout: $('ctrlPlacementReadout'),
  layoutEditor: $('layoutEditor'),
  modelFrame: $('modelFrame'),
  cardFrame: $('cardFrame'),
  screenFrame: $('screenFrame'),
  nextFrame: $('nextFrame'),
  subtitleFrame: $('subtitleFrame'),
  tickerFrame: $('tickerFrame'),
  topbarFrame: $('topbarFrame'),
  watermarkFrame: $('watermarkFrame'),
  layoutFrames: document.querySelectorAll('.layout-frame'),
  layoutToolbar: $('layoutToolbar'),
  layoutReadout: $('layoutReadout'),
  layoutGuides: $('layoutGuides'),
  layoutDone: $('layoutDone'),
  layoutResetPlacement: $('layoutResetPlacement'),
  layoutCopyLink: $('layoutCopyLink'),
  layoutTargetSelect: $('layoutTargetSelect'),
  status: $('studioStatus'),
};

// Keep the original prompt so switching from a silent channel to a channel
// with a voice restores the normal start message instead of leaving the
// no-voice warning on the curtain.
const DEFAULT_START_HINT = els.startHint?.textContent || '';
const DEFAULT_BRAND_NAME = els.brandName?.textContent || 'ON';
const DEFAULT_BRAND_TAG = els.brandTag?.textContent || '';
const DEFAULT_WATERMARK = els.watermark?.textContent || 'ON · LIVE';

/* --------------------------------------------------------------------------
   Background music + levels
   --------------------------------------------------------------------------
   The BGM is a looping <audio> element. It follows the broadcast: it plays
   while the studio is live and unpaused, and pauses with Play/Pause. Speech
   keeps its own level on every utterance, so the two sliders stay independent.
   -------------------------------------------------------------------------- */

function effectiveMusicVolume() {
  const base = clamp(state.musicVolume, 0, 1);
  if (!state.ducking) return base;
  return base * clamp(state.duckVolume, 0, 1);
}

function applyAudioLevels() {
  if (els.bgm) els.bgm.volume = effectiveMusicVolume();
  if (els.ctrlSpeechVolumeValue) {
    els.ctrlSpeechVolumeValue.textContent = `${Math.round(state.speechVolume * 100)}%`;
  }
  if (els.ctrlMusicVolumeValue) {
    els.ctrlMusicVolumeValue.textContent = `${Math.round(state.musicVolume * 100)}%`;
  }
}

// Music ducking follows the speech lifecycle. It only lowers the BGM while an
// utterance is playing; the operator's chosen music level is never changed.
function setDucking(active) {
  state.ducking = Boolean(active) && feature('duck');
  if (els.bgm) els.bgm.volume = effectiveMusicVolume();
}

function syncMusicControls() {
  if (els.ctrlMusic) els.ctrlMusic.checked = state.music;
  if (els.ctrlSpeechVolume) els.ctrlSpeechVolume.value = String(state.speechVolume);
  if (els.ctrlMusicVolume) els.ctrlMusicVolume.value = String(state.musicVolume);
}

function syncBgm() {
  if (!els.bgm) return;
  els.bgm.volume = effectiveMusicVolume();
  const shouldPlay = state.music && state.started && !state.paused && !state.videoStageActive;
  if (!shouldPlay) {
    if (!els.bgm.paused) els.bgm.pause();
    return;
  }
  if (els.bgm.paused) {
    const attempt = els.bgm.play();
    // Autoplay can be blocked until a gesture or when the tab is hidden; a
    // later click, start, or pause toggle retries.
    if (attempt && typeof attempt.catch === 'function') attempt.catch(() => {});
  }
}

/* --------------------------------------------------------------------------
   Small helpers
   -------------------------------------------------------------------------- */

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

// Only allow absolute http(s) image URLs. Anything else (javascript:, data:,
// file:, malformed text) is treated as no image and shows the monogram.
function safeUrl(value) {
  if (!value) return '';
  try {
    const url = new URL(value, window.location.href);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

// Uploaded override media is an in-memory blob URL created by this page. It is
// never accepted from storage or the URL bar, so it is safe to pass straight to
// an <img>/<video> even though safeUrl() only allows http(s).
function safeMediaUrl(value) {
  const raw = String(value || '');
  if (/^blob:/i.test(raw)) return raw;
  return safeUrl(raw);
}

function locale() {
  return LANGS[state.lang]?.locale || 'en-IN';
}

function strings() {
  return UI[state.lang] || UI.en;
}

function cleanText(value) {
  return String(value || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\s*[|•·]\s*/g, ', ')
    .replace(/\.{3,}/g, '.')
    .replace(/\s+/g, ' ')
    .trim();
}

function storyText(story) {
  const title = String(story.title || '').trim();
  const spokenTitle = /[.!?…।॥。！？]["'”’)\]]*$/.test(title) ? title : `${title}.`;
  let text = `${spokenTitle} ${story.description || ''}`;
  text = cleanText(text);
  if (text.length > 820) {
    const cut = text.slice(0, 820);
    const boundary = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '));
    text = boundary > 320 ? cut.slice(0, boundary + 1) : `${cut.trim()}…`;
  }
  if (!/[.!?…।॥。！？]$/.test(text)) text += '.';
  return text;
}

function estimateDuration(text) {
  const cps = LANGS[state.lang]?.charsPerSecond || 11;
  return clamp((text.length / cps) * 1000 / speechRate() + 1200, 8000, 180000);
}

function splitChunks(text, max = 140) {
  if (window.ONSpeechText && typeof window.ONSpeechText.splitChunks === 'function') {
    return window.ONSpeechText.splitChunks(text, max);
  }
  // Defensive fallback: keep the story readable even if the shared helper
  // failed to load. It is a single chunk, but no text is dropped.
  const normalized = String(text || '').replace(/\s+/g, ' ').trim();
  return normalized ? [normalized] : [];
}

function setStatus(message, sticky = false) {
  if (!els.status) return;
  els.status.hidden = false;
  els.status.textContent = message;
  els.status.classList.add('is-visible');
  clearTimeout(state.statusTimer);
  // Even important notices fade, so an unattended capture never keeps an
  // operator message on screen forever.
  state.statusTimer = setTimeout(
    () => els.status.classList.remove('is-visible'),
    sticky ? 9000 : 4200
  );
}

/* Dismiss the operator toast so it never sits over a full-screen moment. */
function clearStatus() {
  clearTimeout(state.statusTimer);
  state.statusTimer = null;
  if (!els.status) return;
  els.status.classList.remove('is-visible');
  // Remove it from the paint tree immediately. A CSS fade can be throttled in
  // headless/background tabs, which would leave the toast over the stage.
  els.status.hidden = true;
}

/* Subtitles follow the speech chunks, not a timer: each chunk is shown when
   it is queued for speech and stays up through the short inter-chunk gap. */
function showSubtitle(text) {
  if (!els.subtitle) return;
  const value = String(text || '').trim();
  if (!value) {
    hideSubtitle();
    return;
  }
  els.subtitle.textContent = value;
  els.subtitle.classList.add('is-visible');
}

function hideSubtitle() {
  if (!els.subtitle) return;
  els.subtitle.classList.remove('is-visible');
}

function setTicker(text) {
  if (!els.ticker) return;
  state.tickerText = text;

  // Two identical segments make the -50% marquee loop seamless. The old
  // single padded span started off-screen, which looked like an empty ticker
  // until the first headline eventually scrolled in.
  els.ticker.textContent = '';
  const first = document.createElement('span');
  first.className = 'ticker-segment';
  first.textContent = text;
  const second = first.cloneNode(true);
  second.setAttribute('aria-hidden', 'true');
  els.ticker.append(first, second);

  // Keep a readable speed no matter how many headlines are in the playlist.
  // The rundown feature exposes this as a slider; otherwise use the original
  // 90 px/s. Very short playlists still get a relaxed minimum and very long
  // ones are capped so the ticker never crawls or flies.
  const speed = feature('rundown') ? clamp(state.tickerSpeed, 30, 220) : DEFAULT_TICKER_SPEED;
  const segmentWidth = first.getBoundingClientRect().width || 1;
  const duration = Math.min(180, Math.max(18, segmentWidth / speed));
  els.ticker.style.setProperty('--ticker-duration', `${duration.toFixed(1)}s`);
  els.ticker.style.setProperty('--ticker-duration-reduced', `${(duration * 2).toFixed(1)}s`);

  // Restart the marquee so a new playlist begins immediately.
  els.ticker.style.animation = 'none';
  void els.ticker.offsetWidth;
  els.ticker.style.animation = '';
}

/* --------------------------------------------------------------------------
   Optional studio features
   --------------------------------------------------------------------------
   Every feature is independently URL-backed and disabled by default. The
   helpers below keep the on-air DOM, the operator controls, and the URL in
   sync without touching the core broadcast state when a feature is off.
   -------------------------------------------------------------------------- */

function feature(name) {
  return Boolean(state.features && state.features[name]);
}

const TEMPLATE_LABELS = {
  breaking: 'BREAKING',
  quote: 'QUOTE',
  market: 'MARKET',
  sponsor: 'SPONSORED',
  minimal: '',
};

function templateTag() {
  if (!feature('templates')) return strings().tag;
  return Object.prototype.hasOwnProperty.call(TEMPLATE_LABELS, state.template)
    ? TEMPLATE_LABELS[state.template]
    : strings().tag;
}

function applyBrand() {
  const on = feature('brand');
  const name = on && state.brandName ? state.brandName : DEFAULT_BRAND_NAME;
  const tag = on && state.brandTag ? state.brandTag : DEFAULT_BRAND_TAG;
  if (els.brandName) els.brandName.textContent = name;
  if (els.brandTag) els.brandTag.textContent = tag;
  if (els.photoBrand) els.photoBrand.textContent = name;
  if (els.offlineMark) els.offlineMark.textContent = name;
  if (els.watermark) {
    els.watermark.textContent = on && state.watermarkText ? state.watermarkText : DEFAULT_WATERMARK;
  }

  if (els.brandLogo && els.brandMark) {
    if (on && state.brandLogo) {
      if (els.brandLogo.getAttribute('src') !== state.brandLogo) {
        els.brandLogo.onload = () => {
          els.brandLogo.hidden = false;
          els.brandMark.hidden = true;
        };
        els.brandLogo.onerror = () => {
          els.brandLogo.hidden = true;
          els.brandMark.hidden = false;
        };
        els.brandLogo.src = state.brandLogo;
      }
      if (els.brandLogo.complete && els.brandLogo.naturalWidth > 0) {
        els.brandLogo.hidden = false;
        els.brandMark.hidden = true;
      }
    } else {
      els.brandLogo.hidden = true;
      els.brandLogo.removeAttribute('src');
      els.brandMark.hidden = false;
    }
  }

  if ((on || (feature('looks') && state.look !== 'none')) && state.brandAccent) {
    document.body.style.setProperty('--accent', state.brandAccent);
    document.body.style.setProperty(
      '--accent-deep',
      `color-mix(in srgb, ${state.brandAccent} 62%, #000)`
    );
  } else {
    document.body.style.removeProperty('--accent');
    document.body.style.removeProperty('--accent-deep');
  }
}

function applyTemplates() {
  const template = feature('templates') ? state.template : 'standard';
  document.body.dataset.ltTemplate = template;
  if (els.tag) els.tag.textContent = templateTag();
}

function applySubtitleStyle() {
  if (feature('substyle')) document.body.dataset.subtitleStyle = state.subtitleStyle;
  else delete document.body.dataset.subtitleStyle;
}

function applyPhotoMode() {
  const on = feature('photo');
  document.body.classList.toggle('is-photo-mode', on);
  if (els.photo) els.photo.classList.toggle('is-visible', on && state.showScreen);
  if (els.photoBrand) {
    els.photoBrand.textContent = feature('brand') && state.brandName ? state.brandName : DEFAULT_BRAND_NAME;
  }
}

function applySocial() {
  const on = feature('qr');
  if (els.social) els.social.classList.toggle('is-visible', on);
  if (els.socialHandle) els.socialHandle.textContent = state.qrText || DEFAULT_QR_TEXT;
  if (els.socialNote) els.socialNote.textContent = state.qrNote || DEFAULT_QR_NOTE;
  if (!els.socialQrImage || !els.socialQrGrid) return;
  if (state.qrImage) {
    if (els.socialQrImage.getAttribute('src') !== state.qrImage) {
      els.socialQrImage.onerror = () => {
        els.socialQrImage.hidden = true;
        els.socialQrGrid.hidden = false;
      };
      els.socialQrImage.src = state.qrImage;
    }
    els.socialQrImage.hidden = false;
    els.socialQrGrid.hidden = true;
  } else {
    els.socialQrImage.hidden = true;
    els.socialQrImage.removeAttribute('src');
    els.socialQrGrid.hidden = false;
  }
}

function fillSponsorCard() {
  if (els.sponsorText) els.sponsorText.textContent = state.sponsorText || DEFAULT_SPONSOR_TEXT;
  if (!els.sponsorImage) return;
  if (state.sponsorImage) {
    if (els.sponsorImage.getAttribute('src') !== state.sponsorImage) {
      els.sponsorImage.onerror = () => { els.sponsorImage.hidden = true; };
      els.sponsorImage.src = state.sponsorImage;
    }
    els.sponsorImage.hidden = false;
  } else {
    els.sponsorImage.hidden = true;
    els.sponsorImage.removeAttribute('src');
  }
}

function applySponsorCard() {
  fillSponsorCard();
  if (els.sponsor) {
    els.sponsor.classList.toggle('is-visible', feature('sponsor') && state.sponsorActive);
  }
}

function setSponsorVisible(active) {
  state.sponsorActive = Boolean(active) && feature('sponsor');
  document.body.classList.toggle('is-sponsor-live', state.sponsorActive);
  applySponsorCard();
}

function maybeShowSponsor(callback) {
  if (!feature('sponsor')) {
    callback();
    return;
  }
  state.sponsorCount += 1;
  if (state.sponsorEvery < 1 || state.sponsorCount % state.sponsorEvery !== 0) {
    callback();
    return;
  }
  setSponsorVisible(true);
  // The break gets its own timer so pausing or skipping can clear it.
  clearTimeout(state.sponsorTimer);
  state.sponsorTimer = setTimeout(() => {
    state.sponsorTimer = null;
    setSponsorVisible(false);
    if (state.paused) {
      state.resumeAdvance = true;
      return;
    }
    callback();
  }, clamp(state.sponsorDuration, 2, 30) * 1000);
}

function previewSponsor() {
  if (!feature('sponsor')) {
    setStatus('Enable Sponsor slot first', true);
    return;
  }
  setSponsorVisible(true);
  setStatus('Sponsor preview', true);
  clearTimeout(state.sponsorTimer);
  state.sponsorTimer = setTimeout(() => {
    state.sponsorTimer = null;
    setSponsorVisible(false);
  }, 4500);
}

function applyOfflineCard() {
  const on = feature('offline');
  if (els.offlineTitle) els.offlineTitle.textContent = state.offlineTitle || DEFAULT_OFFLINE_TITLE;
  if (els.offlineText) els.offlineText.textContent = state.offlineText || DEFAULT_OFFLINE_TEXT;
  if (els.offlineMark) {
    els.offlineMark.textContent = feature('brand') && state.brandName ? state.brandName : DEFAULT_BRAND_NAME;
  }
  if (els.offline) els.offline.classList.toggle('is-visible', on && state.offlineActive);
}

function setOfflineCard(active) {
  state.offlineActive = Boolean(active) && feature('offline');
  applyOfflineCard();
}

function previewOffline() {
  if (!feature('offline')) {
    setStatus('Enable Offline card first', true);
    return;
  }
  setOfflineCard(true);
  setStatus('Offline card preview', true);
  clearTimeout(state.offlinePreviewTimer);
  if (state.stories.length) {
    state.offlinePreviewTimer = setTimeout(() => setOfflineCard(false), 5000);
  }
}

/* --------------------------------------------------------------------------
   Override topic desk helpers
   -------------------------------------------------------------------------- */

function topicById(id) {
  if (!id) return null;
  return state.overrideTopics.find((topic) => topic.id === id) || null;
}

function activeTopic() {
  return topicById(state.activeTopicId);
}

function emptyOverride() {
  return {
    isTopic: false,
    id: '',
    headline: '',
    source: '',
    summary: '',
    ticker: '',
    image: '',
    video: '',
    fullscreen: false,
  };
}

function activeOverride() {
  const topic = activeTopic();
  return topic ? { ...topic, isTopic: true } : emptyOverride();
}

function serializeTopic(topic) {
  return {
    id: topic.id,
    headline: topic.headline,
    source: topic.source,
    summary: topic.summary,
    ticker: topic.ticker,
    imageRemote: topic.imageRemote || '',
    imageName: topic.imageName || '',
    hasImage: Boolean(topic.hasImage),
    videoRemote: topic.videoRemote || '',
    videoName: topic.videoName || '',
    hasVideo: Boolean(topic.hasVideo),
    fullscreen: Boolean(topic.fullscreen),
  };
}

function persistTopics() {
  try {
    localStorage.setItem(TOPIC_STORE_KEY, JSON.stringify({
      topics: state.overrideTopics.map(serializeTopic),
      activeId: state.activeTopicId,
    }));
  } catch {
    /* storage can be unavailable in private or file modes */
  }
}

function scheduleTopicSave() {
  clearTimeout(state.topicSaveTimer);
  state.topicSaveTimer = setTimeout(persistTopics, 250);
}

/* Uploaded media is kept in IndexedDB so a reload does not lose the show.
   Remote https media stays in localStorage/URL and remains portable. */
function openTopicMediaDb() {
  if (!('indexedDB' in window)) return Promise.resolve(null);
  if (state.mediaDb) return Promise.resolve(state.mediaDb);
  return new Promise((resolve) => {
    let request;
    try {
      request = indexedDB.open(TOPIC_MEDIA_DB, 1);
    } catch {
      resolve(null);
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(TOPIC_MEDIA_STORE)) {
        db.createObjectStore(TOPIC_MEDIA_STORE);
      }
    };
    request.onsuccess = () => {
      state.mediaDb = request.result;
      resolve(request.result);
    };
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  });
}

function topicMediaKey(id, kind) {
  return `${id}:${kind}`;
}

async function putTopicMediaBlob(id, kind, file) {
  const db = await openTopicMediaDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(TOPIC_MEDIA_STORE, 'readwrite');
      tx.objectStore(TOPIC_MEDIA_STORE).put(
        { blob: file, name: file.name, type: file.type },
        topicMediaKey(id, kind)
      );
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function getTopicMediaBlob(id, kind) {
  const db = await openTopicMediaDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(TOPIC_MEDIA_STORE, 'readonly');
      const request = tx.objectStore(TOPIC_MEDIA_STORE).get(topicMediaKey(id, kind));
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function deleteTopicMediaBlob(id, kind) {
  const db = await openTopicMediaDb();
  if (!db) return;
  try {
    const tx = db.transaction(TOPIC_MEDIA_STORE, 'readwrite');
    tx.objectStore(TOPIC_MEDIA_STORE).delete(topicMediaKey(id, kind));
  } catch {
    /* ignore */
  }
}

async function hydrateTopicMedia() {
  await Promise.all(state.overrideTopics.map(async (topic) => {
    if (topic.hasImage) {
      const record = await getTopicMediaBlob(topic.id, 'image');
      if (record?.blob) {
        if (String(topic.image).startsWith('blob:')) URL.revokeObjectURL(topic.image);
        topic.image = URL.createObjectURL(record.blob);
      }
    }
    if (topic.hasVideo) {
      const record = await getTopicMediaBlob(topic.id, 'video');
      if (record?.blob) {
        if (String(topic.video).startsWith('blob:')) URL.revokeObjectURL(topic.video);
        topic.video = URL.createObjectURL(record.blob);
      }
    }
  }));
  if (feature('override') && state.breaking) applyOverride();
  renderOverrideTopics();
}

function clearTopicMedia(topic, kind) {
  const runtime = topic[kind];
  if (runtime && String(runtime).startsWith('blob:')) URL.revokeObjectURL(runtime);
  topic[kind] = '';
  topic[`${kind}Remote`] = '';
  topic[`${kind}Name`] = '';
  if (kind === 'image') topic.hasImage = false;
  else {
    topic.hasVideo = false;
    topic.fullscreen = false;
  }
  deleteTopicMediaBlob(topic.id, kind);
}

async function setTopicMediaFile(topic, kind, file) {
  clearTopicMedia(topic, kind);
  const url = URL.createObjectURL(file);
  topic[kind] = url;
  topic[`${kind}Name`] = file.name;
  if (kind === 'image') topic.hasImage = true;
  else topic.hasVideo = true;
  persistTopics();
  await putTopicMediaBlob(topic.id, kind, file);
}

function refreshActiveTopic(topic, reread = false) {
  if (state.activeTopicId !== topic.id || !feature('override') || !state.breaking) return;
  applyOverride();
  if (reread && state.started && !state.paused) {
    state.overrideSpoken = false;
    speakOverride();
  }
}

function showVideoBar() {
  if (!state.videoStageActive || !els.videoStage) return;
  els.videoStage.classList.add('show-bar');
  clearTimeout(state.videoBarTimer);
  state.videoBarTimer = setTimeout(() => {
    els.videoStage?.classList.remove('show-bar');
  }, 3200);
}

/* Route the enlarged video's soundtrack without letting a blocked audible
   play freeze the picture. If the browser refuses sound, fall back to muted
   playback and keep the native controls reachable. */
function setStageVideoSound(enabled) {
  const player = els.videoStagePlayer;
  if (!player || !state.videoStageActive || state.mediaStageMode !== 'video') return;
  const start = () => {
    const attempt = player.play();
    if (attempt && typeof attempt.catch === 'function') {
      attempt.catch(() => {
        if (!state.videoStageActive || state.mediaStageMode !== 'video') return;
        player.muted = true;
        player.defaultMuted = true;
        state.mediaStageSoundBlocked = true;
        player.controls = true;
        const retry = player.play();
        if (retry && typeof retry.catch === 'function') retry.catch(() => {});
        showVideoBar();
        setStatus('Sound is blocked here — the video is playing muted', true);
      });
    }
  };
  player.muted = !enabled;
  player.defaultMuted = player.muted;
  if (enabled) state.mediaStageSoundBlocked = false;
  // Unmuting can pause playback under strict autoplay policies; resume it so
  // the one-play moment never freezes on a still frame.
  if (enabled || player.paused) start();
}

/* Close the enlarged stage with wording that matches what is on screen. */
function closeMediaStage() {
  finishMediaStage(state.mediaStageMode === 'image' ? 'Photo closed' : 'Video closed');
}

function clearMediaStageTimer() {
  clearTimeout(state.mediaStageTimer);
  state.mediaStageTimer = null;
}

/* Present the active topic's image or video on the enlarged screen exactly
   once per read. The guard means the watchdog, the sentence timer and a manual
   finish can all call this without replaying the media. */
function presentTopicMediaAfterSpeech() {
  if (!feature('override') || !state.breaking) return false;
  const data = activeOverride();
  if (!data.isTopic) return false;
  if (!data.video && !data.image) return false;
  if (state.mediaPresentedTopicId === data.id) return false;
  state.mediaPresentedTopicId = data.id;
  return showTopicMediaStage(data);
}

function scheduleTopicMediaAfterSpeech() {
  clearTimeout(state.mediaPresentTimer);
  const data = activeOverride();
  if (!data.isTopic || (!data.video && !data.image)) return;
  state.mediaPresentTimer = setTimeout(() => {
    state.mediaPresentTimer = null;
    if (state.paused) return;
    presentTopicMediaAfterSpeech();
    // If the media could not be shown, do not leave the override lingering on
    // air; the return waits for a stage only while one is actually visible.
    if (state.overrideReturnPending && !state.videoStageActive) {
      maybeResumeAfterOverride();
    }
  }, TOPIC_MEDIA_DELAY);
}

/* Forget any pending or completed presentation so the next read can show the
   topic's media again. Called when speech (re)starts. */
function resetTopicMediaPresentation() {
  clearTimeout(state.mediaPresentTimer);
  state.mediaPresentTimer = null;
  state.mediaPresentedTopicId = '';
}

/* --------------------------------------------------------------------------
   Automatic return to the rundown
   -------------------------------------------------------------------------- */

function cancelOverrideReturn() {
  clearTimeout(state.overrideReturnTimer);
  state.overrideReturnTimer = null;
  state.overrideReturnPending = false;
}

/* Resume the regular rundown once an override read and its single enlarged
   media moment are over. Called by the media stage after it closes and by the
   fallback timer for topics without media. Safe to call more than once. */
function maybeResumeAfterOverride() {
  if (!state.overrideReturnPending) return;
  if (!feature('override') || !state.breaking) {
    cancelOverrideReturn();
    return;
  }
  // Let the enlarged image or video finish its one appearance first.
  if (state.videoStageActive || state.mediaPresentTimer) return;
  // A paused channel, or an operator who turned Auto advance off, stays on air.
  if (!state.started || state.paused || !state.autoAdvance) return;
  cancelOverrideReturn();
  // Clearing normally re-reads the interrupted story; the automatic return
  // continues the program with the next regular story instead.
  setBreaking(false, { resume: false, status: 'Override complete — resuming the rundown' });
  nextStory();
}

function scheduleOverrideReturn() {
  // A paused channel, or an operator who turned Auto advance off, keeps the
  // override on air until it is cleared by hand.
  cancelOverrideReturn();
  if (!state.started || state.paused || !state.autoAdvance) return;
  const data = activeOverride();
  state.overrideReturnPending = true;
  // With media, closing the enlarged stage drives the return. Without media,
  // let the last line land and then continue on a short beat.
  if (!data.video && !data.image) {
    state.overrideReturnTimer = setTimeout(maybeResumeAfterOverride, 1800);
  }
}

/* Close the enlarged stage and hand a finished override back to the rundown.
   Re-reading an override uses hideVideoStage() directly, so starting a new
   read can never trigger a return in the middle of that read. */
function finishMediaStage(message = '') {
  hideVideoStage(message);
  maybeResumeAfterOverride();
}

function scheduleMediaStageHide(milliseconds) {
  clearMediaStageTimer();
  state.mediaStageRemaining = Math.max(0, milliseconds);
  state.mediaStageStartedAt = Date.now();
  state.mediaStageTimer = setTimeout(() => {
    state.mediaStageTimer = null;
    state.mediaStageRemaining = 0;
    finishMediaStage();
  }, state.mediaStageRemaining);
}

/* Show a topic's image or video on the enlarged screen. The video's per-topic
   "Full screen + audio" flag adds its soundtrack; without it the enlarged
   video stays muted. Images use a fixed hold instead of a media duration. */
function showTopicMediaStage(topic) {
  if (!els.videoStage || !topic) return false;
  const useVideo = Boolean(topic.video);
  const useImage = !useVideo && Boolean(topic.image);
  if (!useVideo && !useImage) return false;

  const player = els.videoStagePlayer;
  const image = els.videoStageImage;
  state.videoStageActive = true;
  state.mediaStageMode = useVideo ? 'video' : 'image';
  state.mediaStageTopicId = topic.id || '';
  state.mediaStageSoundBlocked = false;
  clearMediaStageTimer();
  state.mediaStageRemaining = 0;
  state.mediaStageStartedAt = 0;

  if (els.videoStageLabel) {
    const kind = useVideo ? 'VIDEO' : 'PHOTO';
    els.videoStageLabel.textContent = `${kind} · ${
      cleanText(topic.source) || cleanText(topic.headline) || 'ON Studio'
    }`;
  }
  if (els.videoStageClose) {
    els.videoStageClose.textContent = useVideo ? 'Close video' : 'Close photo';
  }

  els.videoStage.hidden = false;
  els.videoStage.setAttribute('aria-hidden', 'false');
  void els.videoStage.offsetWidth;
  els.videoStage.classList.add('is-visible');
  document.body.classList.add('is-video-stage');
  // The enlarged moment is meant to fill the screen. If the operator panel is
  // open (it usually is, since On air was clicked there), tuck it away so the
  // photo or video is actually visible and its Close button is reachable.
  if (els.controls?.classList.contains('is-open')) hideControls();
  // The media itself is the feedback now; an operator toast would sit on top of
  // the full-screen image/video. Errors raised later re-show a status.
  clearStatus();

  if (useVideo) {
    if (image) {
      image.hidden = true;
      image.onerror = null;
      image.removeAttribute('src');
    }
    player.hidden = false;
    player.controls = false;
    player.muted = !topic.fullscreen;
    player.defaultMuted = player.muted;
    player.volume = 1;
    player.loop = false;
    player.onended = () => {
      if (state.videoStageActive && state.mediaStageMode === 'video') {
        finishMediaStage('Video finished');
      }
    };
    player.onplaying = () => {
      // In the muted fallback the native controls must stay reachable so the
      // operator can turn the sound on.
      if (!state.mediaStageSoundBlocked) player.controls = false;
    };
    player.onerror = () => {
      if (!state.videoStageActive || state.mediaStageMode !== 'video') return;
      // If the topic also has a photo, show that instead of leaving a black
      // screen. The read already happened, so never re-speak here.
      if (topic.image) {
        hideVideoStage();
        showTopicMediaStage({ ...topic, video: '', fullscreen: false });
        setStatus('Video could not play — showing the topic photo', true);
      } else {
        finishMediaStage('Video could not play');
      }
    };
    if (player.getAttribute('src') !== topic.video) {
      player.onloadedmetadata = () => {
        try {
          player.currentTime = 0;
        } catch {
          /* ignore */
        }
      };
      player.src = topic.video;
    } else {
      try {
        player.currentTime = 0;
      } catch {
        /* ignore */
      }
    }

    // The video's own soundtrack replaces the music while it is on air.
    if (els.bgm && !els.bgm.paused) els.bgm.pause();
    const attempt = player.play();
    if (attempt && typeof attempt.catch === 'function') {
      attempt.catch(() => {
        if (!state.videoStageActive || state.mediaStageMode !== 'video') return;
        // Audible autoplay can be refused when the play happens outside the
        // click that put the topic on air. Muted playback is always allowed,
        // so the video still gets its one appearance; the operator can turn
        // the sound on from the video controls.
        player.muted = true;
        player.defaultMuted = true;
        state.mediaStageSoundBlocked = true;
        player.controls = true;
        const retry = player.play();
        if (retry && typeof retry.catch === 'function') {
          retry.catch(() => {
            if (!state.videoStageActive || state.mediaStageMode !== 'video') return;
            showVideoBar();
            setStatus('Video is ready — press Play in the video', true);
          });
        }
        showVideoBar();
        setStatus('Video is playing muted — use the video controls for sound', true);
      });
    }
  } else {
    if (player) {
      player.pause();
      player.onended = null;
      player.onerror = null;
      player.onloadedmetadata = null;
      player.onplaying = null;
      player.controls = false;
      player.hidden = true;
      player.removeAttribute('src');
      try {
        player.load();
      } catch {
        /* ignore */
      }
    }
    if (image) {
      image.hidden = false;
      image.alt = cleanText(topic.headline) || 'Override topic image';
      image.onerror = () => {
        if (state.videoStageActive && state.mediaStageMode === 'image') {
          finishMediaStage('Photo could not be shown');
        }
      };
      if (image.getAttribute('src') !== topic.image) image.src = topic.image;
    }
    if (els.bgm && !els.bgm.paused) els.bgm.pause();
    scheduleMediaStageHide(TOPIC_MEDIA_HOLD);
  }

  showVideoBar();
  return true;
}

function hideVideoStage(message = '') {
  const wasActive = state.videoStageActive;
  state.videoStageActive = false;
  state.mediaStageMode = '';
  state.mediaStageTopicId = '';
  state.mediaStageSoundBlocked = false;
  clearMediaStageTimer();
  clearTimeout(state.mediaPresentTimer);
  state.mediaPresentTimer = null;
  state.mediaStageRemaining = 0;
  state.mediaStageStartedAt = 0;
  clearTimeout(state.videoBarTimer);
  state.videoBarTimer = null;
  if (els.videoStage) {
    els.videoStage.classList.remove('is-visible', 'show-bar');
    els.videoStage.hidden = true;
    els.videoStage.setAttribute('aria-hidden', 'true');
  }
  document.body.classList.remove('is-video-stage');
  const player = els.videoStagePlayer;
  if (player) {
    player.pause();
    player.onended = null;
    player.onerror = null;
    player.onloadedmetadata = null;
    player.onplaying = null;
    player.controls = false;
    player.hidden = true;
    player.removeAttribute('src');
    try {
      player.load();
    } catch {
      /* ignore */
    }
  }
  if (els.videoStageImage) {
    els.videoStageImage.hidden = true;
    els.videoStageImage.onerror = null;
    els.videoStageImage.removeAttribute('src');
  }
  if (wasActive && state.started && !state.paused) syncBgm();
  if (message) setStatus(message);
}

function updateTopicReadout() {
  const count = state.overrideTopics.length;
  const index = state.overrideTopics.findIndex((topic) => topic.id === state.activeTopicId);
  if (els.ctrlTopicCount) els.ctrlTopicCount.textContent = String(count);
  if (els.ctrlTopicReadout) {
    if (!count) els.ctrlTopicReadout.textContent = 'No topics yet';
    else if (index >= 0 && feature('override') && state.breaking) {
      els.ctrlTopicReadout.textContent = `On air: ${index + 1} of ${count}`;
    } else {
      els.ctrlTopicReadout.textContent = `${count} topic${count === 1 ? '' : 's'}`;
    }
  }
  if (els.ctrlPrevTopic) els.ctrlPrevTopic.disabled = !count;
  if (els.ctrlNextTopic) els.ctrlNextTopic.disabled = !count;
}

function activateTopic(id, announce = true) {
  const topic = topicById(id);
  if (!topic) return;
  if (!feature('override')) {
    setFeature('override', true);
    syncFeatureControls();
  }
  state.activeTopicId = id;
  if (!state.breaking) {
    setBreaking(true);
  } else {
    hideVideoStage();
    applyOverride();
    state.overrideSpoken = false;
    speakOverride();
    syncUrl();
  }
  persistTopics();
  renderOverrideTopics();
  if (announce) {
    const index = state.overrideTopics.findIndex((item) => item.id === id);
    // A media-only topic opens the stage synchronously; do not cover it with a
    // polite "topic on air" toast for the next nine seconds.
    if (state.videoStageActive) clearStatus();
    else setStatus(`Override topic ${index + 1} on air`, true);
  }
}

function stepTopic(delta) {
  const topics = state.overrideTopics;
  if (!topics.length) {
    setStatus('Add an override topic first', true);
    return;
  }
  const index = topics.findIndex((topic) => topic.id === state.activeTopicId);
  let next;
  if (index < 0) next = delta > 0 ? 0 : topics.length - 1;
  else next = (index + delta + topics.length) % topics.length;
  activateTopic(topics[next].id);
}

function addTopic() {
  if (state.overrideTopics.length >= TOPIC_LIMIT) {
    setStatus(`Topic desk is limited to ${TOPIC_LIMIT} topics`, true);
    return;
  }
  const topic = blankTopic();
  state.overrideTopics.push(topic);
  persistTopics();
  renderOverrideTopics();
  setStatus('Topic added');
  setTimeout(() => {
    document.getElementById(`topic-headline-${topic.id}`)?.focus();
  }, 0);
}

function removeTopic(id) {
  const index = state.overrideTopics.findIndex((topic) => topic.id === id);
  if (index < 0) return;
  const topic = state.overrideTopics[index];
  const wasActive = state.activeTopicId === id;
  if (wasActive) {
    hideVideoStage();
    state.activeTopicId = '';
    if (state.breaking) setBreaking(false);
  }
  clearTopicMedia(topic, 'image');
  clearTopicMedia(topic, 'video');
  state.overrideTopics.splice(index, 1);
  persistTopics();
  renderOverrideTopics();
  syncUrl();
  setStatus('Topic removed');
}

function moveTopic(id, delta) {
  const index = state.overrideTopics.findIndex((topic) => topic.id === id);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= state.overrideTopics.length) return;
  const [topic] = state.overrideTopics.splice(index, 1);
  state.overrideTopics.splice(target, 0, topic);
  persistTopics();
  renderOverrideTopics();
}

function setControlTab(name) {
  const tabs = [
    ['broadcast', 'ctrlTabBroadcast', 'ctrlPaneBroadcast'],
    ['voice', 'ctrlTabVoice', 'ctrlPaneVoice'],
    ['studio', 'ctrlTabStudio', 'ctrlPaneStudio'],
    ['override', 'ctrlTabOverride', 'ctrlPaneOverride'],
  ];
  const target = tabs.some(([key]) => key === name) ? name : 'broadcast';
  for (const [key, tabId, paneId] of tabs) {
    const active = key === target;
    const tab = els[tabId];
    const pane = els[paneId];
    if (pane) pane.hidden = !active;
    if (tab) {
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    }
  }
  if (els.ctrlScroll) els.ctrlScroll.scrollTop = 0;
  if (target === 'override') renderOverrideTopics();
}

function topicField(card, topic, field, label, options = {}) {
  const { placeholder = '', wide = false, max = 220, type = 'text' } = options;
  const group = document.createElement('div');
  group.className = `ctrl-group${wide ? ' ctrl-wide' : ''}`;
  const id = `topic-${field}-${topic.id}`;
  const labelElement = document.createElement('label');
  labelElement.className = 'ctrl-label';
  labelElement.htmlFor = id;
  labelElement.textContent = label;
  const input = document.createElement('input');
  input.className = 'ctrl-input';
  input.id = id;
  input.type = type;
  input.value = topic[field] || '';
  input.placeholder = placeholder;
  input.autocomplete = 'off';
  input.addEventListener('input', () => {
    topic[field] = String(input.value).replace(/\s+/g, ' ').slice(0, max);
    if (state.activeTopicId === topic.id && feature('override') && state.breaking) {
      applyOverride();
    }
    scheduleTopicSave();
  });
  input.addEventListener('change', () => persistTopics());
  group.append(labelElement, input);
  card.append(group);
  return input;
}

function topicMediaField(card, topic, kind) {
  const isImage = kind === 'image';
  const label = isImage ? 'Image' : 'Video';
  const group = document.createElement('div');
  group.className = 'ctrl-group ctrl-wide topic-media-group';
  const labelElement = document.createElement('span');
  labelElement.className = 'ctrl-label';
  labelElement.textContent = `${label} (file or URL)`;

  const row = document.createElement('div');
  row.className = 'topic-media-row';

  const file = document.createElement('input');
  file.className = 'topic-file';
  file.type = 'file';
  file.accept = isImage ? 'image/*' : 'video/*';
  file.id = `topic-${kind}-file-${topic.id}`;
  file.setAttribute('aria-label', `${label} file for topic`);

  const url = document.createElement('input');
  url.className = 'ctrl-input';
  url.type = 'url';
  url.placeholder = isImage ? '…or image URL' : '…or video URL';
  url.value = topic[`${kind}Remote`] || '';
  url.autocomplete = 'off';
  url.id = `topic-${kind}-url-${topic.id}`;
  url.setAttribute('aria-label', `${label} URL for topic`);

  const clearButton = document.createElement('button');
  clearButton.type = 'button';
  clearButton.className = 'topic-media-clear';
  clearButton.textContent = 'Clear';
  clearButton.setAttribute('aria-label', `Clear topic ${label.toLowerCase()}`);
  clearButton.hidden = !topic[kind] && !topic[`${kind}Remote`];

  row.append(file, url, clearButton);

  const status = document.createElement('span');
  status.className = 'topic-media-status';
  const name = topic[`${kind}Name`];
  const remote = topic[`${kind}Remote`];
  if (name) {
    status.append('Uploaded: ');
    const strong = document.createElement('strong');
    strong.textContent = name;
    status.append(strong);
  } else if (remote) {
    status.textContent = `URL: ${remote.length > 64 ? `${remote.slice(0, 61)}…` : remote}`;
  } else {
    status.textContent = 'No file or URL attached';
  }

  file.addEventListener('change', async () => {
    const chosen = file.files && file.files[0];
    if (!chosen) return;
    await setTopicMediaFile(topic, kind, chosen);
    renderOverrideTopics();
    refreshActiveTopic(topic, true);
    setStatus(`${label} attached to topic`);
  });

  url.addEventListener('change', () => {
    const value = url.value.trim();
    const safe = safeUrl(value);
    if (value && !safe) setStatus('Media URL must start with http:// or https://', true);
    clearTopicMedia(topic, kind);
    topic[`${kind}Remote`] = safe;
    topic[kind] = safe;
    persistTopics();
    renderOverrideTopics();
    refreshActiveTopic(topic, true);
  });

  clearButton.addEventListener('click', () => {
    clearTopicMedia(topic, kind);
    persistTopics();
    renderOverrideTopics();
    refreshActiveTopic(topic, true);
    setStatus(`${label} cleared`);
  });

  group.append(labelElement, row, status);
  card.append(group);
}

function renderOverrideTopics() {
  if (!els.ctrlTopicList) return;
  els.ctrlTopicList.textContent = '';
  const topics = state.overrideTopics;

  if (!topics.length) {
    const empty = document.createElement('div');
    empty.className = 'topic-empty';
    empty.textContent = 'No override topics yet. Add one card for each breaking story, then upload an image or video and put it on air.';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ctrl-btn';
    button.textContent = 'Add the first topic';
    button.addEventListener('click', addTopic);
    empty.append(document.createElement('br'), document.createElement('br'), button);
    els.ctrlTopicList.append(empty);
    updateTopicReadout();
    return;
  }

  const live = feature('override') && state.breaking;
  topics.forEach((topic, index) => {
    const card = document.createElement('article');
    card.className = 'topic-card';
    card.dataset.topicId = topic.id;
    const isActive = live && state.activeTopicId === topic.id;
    if (isActive) card.classList.add('is-active');

    const head = document.createElement('div');
    head.className = 'topic-card-head';

    const number = document.createElement('span');
    number.className = 'topic-number';
    number.textContent = String(index + 1).padStart(2, '0');

    const badge = document.createElement('span');
    badge.className = 'topic-live-badge';
    badge.textContent = isActive ? 'On air' : 'Ready';

    const actions = document.createElement('div');
    actions.className = 'topic-card-actions';

    const air = document.createElement('button');
    air.type = 'button';
    air.className = 'topic-btn is-primary';
    air.textContent = isActive ? 'Re-read' : 'On air';
    air.addEventListener('click', () => activateTopic(topic.id));

    const up = document.createElement('button');
    up.type = 'button';
    up.className = 'topic-btn';
    up.textContent = '↑';
    up.title = 'Move topic up';
    up.setAttribute('aria-label', 'Move topic up');
    up.disabled = index === 0;
    up.addEventListener('click', () => moveTopic(topic.id, -1));

    const down = document.createElement('button');
    down.type = 'button';
    down.className = 'topic-btn';
    down.textContent = '↓';
    down.title = 'Move topic down';
    down.setAttribute('aria-label', 'Move topic down');
    down.disabled = index === topics.length - 1;
    down.addEventListener('click', () => moveTopic(topic.id, 1));

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'topic-btn';
    remove.textContent = '✕';
    remove.title = 'Remove topic';
    remove.setAttribute('aria-label', 'Remove topic');
    remove.addEventListener('click', () => removeTopic(topic.id));

    actions.append(air, up, down, remove);
    head.append(number, badge, actions);

    const grid = document.createElement('div');
    grid.className = 'ctrl-grid';
    topicField(grid, topic, 'headline', 'Headline', {
      placeholder: 'Breaking headline', wide: true, max: 220,
    });
    topicField(grid, topic, 'source', 'Source', {
      placeholder: 'ON Newsroom', max: 80,
    });
    topicField(grid, topic, 'summary', 'Summary', {
      placeholder: 'Short summary read by the anchor', wide: true, max: 400,
    });
    topicField(grid, topic, 'ticker', 'Ticker text', {
      placeholder: 'Ticker line for this topic', wide: true, max: 220,
    });
    topicMediaField(grid, topic, 'image');
    topicMediaField(grid, topic, 'video');

    const checkLabel = document.createElement('label');
    checkLabel.className = 'topic-check';
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.checked = Boolean(topic.fullscreen);
    check.disabled = !(topic.video || topic.videoRemote);
    check.addEventListener('change', () => {
      topic.fullscreen = check.checked;
      persistTopics();
      if (state.activeTopicId === topic.id && feature('override') && state.breaking) {
        // If this topic's video is already on the enlarged screen, just add or
        // remove its sound. Otherwise a re-read presents it with the new rule.
        if (state.videoStageActive && state.mediaStageTopicId === topic.id &&
            state.mediaStageMode === 'video' && els.videoStagePlayer) {
          setStageVideoSound(check.checked);
        } else {
          state.overrideSpoken = false;
          speakOverride();
        }
      }
    });
    const checkText = document.createElement('span');
    checkText.append('Full screen + audio ', Object.assign(document.createElement('strong'), {
      textContent: '(video only)',
    }), ' — after the read, play this video once on the enlarged screen with its own sound. Without it the video still appears, muted.');
    checkLabel.append(check, checkText);
    grid.append(checkLabel);

    card.append(head, grid);
    els.ctrlTopicList.append(card);
  });

  updateTopicReadout();
}

function fillOverride(data = activeOverride()) {
  if (els.breakingSource) {
    els.breakingSource.textContent = cleanText(data.source) ||
      cleanText(state.stories[state.index]?.source) || 'ON Newsroom';
  }
  if (els.breakingHeadline) els.breakingHeadline.textContent = data.headline || strings().tag;
  if (els.breakingSummary) els.breakingSummary.textContent = data.summary || '';
}

function applyOverride() {
  const on = feature('override');
  const live = on && state.breaking;
  document.body.classList.toggle('is-breaking', live);
  if (els.breaking) {
    els.breaking.classList.toggle('is-visible', live);
    els.breaking.setAttribute('aria-hidden', live ? 'false' : 'true');
  }
  if (els.breakingFlag) els.breakingFlag.textContent = strings().breaking || 'BREAKING';
  if (!on || !state.breaking) return;

  const data = activeOverride();
  fillOverride(data);
  // Mirror the override into the normal lower third so the graphic reads
  // correctly even if the operator hides the larger banner.
  if (els.headline) els.headline.textContent = data.headline || strings().tag;
  if (els.source) {
    els.source.textContent = cleanText(data.source) ||
      cleanText(state.stories[state.index]?.source) || 'ON Newsroom';
  }
  if (els.summary) els.summary.textContent = data.summary || '';
  if (els.next) els.next.classList.remove('is-visible');
  if (data.ticker) setTicker(data.ticker);
  renderTopicScreen(data);
}

// The override reads like a normal bulletin: a localized breaking cue, the
// headline, then the summary. Operator copy is expected in the channel's own
// language, so it uses the same voice, pace, and engine as the regular news.
function overrideSpeechText(data = activeOverride()) {
  const headline = String(data.headline || '').trim();
  const summary = String(data.summary || '').trim();
  if (!headline && !summary) return '';
  const cue = strings().breaking || 'Breaking news';
  let text = headline ? `${cue}. ${headline}` : cue;
  if (summary) text += `. ${summary}`;
  text = cleanText(text);
  if (!/[.!?…।॥。！？]$/.test(text)) text += '.';
  return text;
}

function speakOverride() {
  if (!feature('override') || !state.breaking) return;
  // Pushing a banner before the broadcast starts leaves it staged; Play (or
  // the stream auto-start) reads it once the channel is live.
  if (!state.started || state.paused) return;

  const data = activeOverride();
  // A new or repeated read starts a fresh return cycle; cancel any pending
  // hand-back before it can fire against this read.
  cancelOverrideReturn();
  cancelSpeech();
  // A fresh read owns a fresh media moment: the topic is shown once after the
  // speech ends, even if the operator re-reads the same card.
  resetTopicMediaPresentation();
  if (state.videoStageActive) hideVideoStage();

  const token = state.token;
  const text = overrideSpeechText(data);
  state.overrideSpoken = false;
  if (!text) {
    // A banner with no operator copy is a silent graphic. Its image or video
    // still gets the same enlarged moment, just without a read first.
    state.overrideSpeaking = false;
    state.overrideSpoken = true;
    state.storyActive = false;
    if (state.autoAdvance) {
      state.overrideReturnPending = true;
      const shown = presentTopicMediaAfterSpeech();
      if (!shown) {
        state.overrideReturnTimer = setTimeout(maybeResumeAfterOverride, 1200);
      }
    } else {
      presentTopicMediaAfterSpeech();
    }
    return;
  }

  const profile = speechProfile();
  const chunks = splitChunks(text, profile.maxChunk);
  state.chunks = chunks.length ? chunks : [text];
  state.chunkIndex = 0;
  state.chunkChars = 0;
  state.storyChars = Math.max(1, text.length);
  state.storyDuration = estimateDuration(text);
  state.playElapsed = 0;
  state.storyActive = true;
  state.overrideSpeaking = true;
  state.chunkSpeaking = false;

  if (state.silent) {
    showSubtitle(state.chunks[0]);
    anchorCall('startChunk', { text, lang: state.lang, rate: speechRate() });
    return;
  }

  setDucking(true);
  speakChunk(token);
}

function setBreaking(active, options = {}) {
  const wasActive = state.breaking;
  const on = Boolean(active) && feature('override');
  // A new read or a manual clear supersedes any pending automatic return.
  cancelOverrideReturn();
  // A restored `obreak=1` link should reopen the first desk topic.
  if (on && !activeTopic() && state.overrideTopics.length) {
    state.activeTopicId = state.overrideTopics[0].id;
  }
  if (on === state.breaking && on) {
    // Pressing On air again re-reads the current card, which is the natural
    // way to announce an edited update without waiting for a new story.
    applyOverride();
    state.overrideSpoken = false;
    speakOverride();
    persistTopics();
    syncUrl();
    return;
  }
  state.breaking = on;
  clearTimeout(state.advanceTimer);
  clearTimeout(state.sponsorTimer);
  state.sponsorTimer = null;
  setSponsorVisible(false);
  setOfflineCard(false);
  if (on) {
    cancelSpeech();
    state.storyActive = false;
    state.overrideSpoken = false;
    hideSubtitle();
    applyOverride();
    setStatus('Override on air', true);
    speakOverride();
  } else if (wasActive) {
    hideVideoStage();
    state.overrideSpeaking = false;
    state.overrideSpoken = false;
    applyOverride();
    buildTicker();
    setStatus(options.status || 'Override cleared');
    if (state.stories.length) {
      const index = clamp(state.index, 0, state.stories.length - 1);
      if (state.started && !state.paused) {
        // A normal clear re-reads the interrupted story; the automatic return
        // passes resume:false and advances to the next regular story instead.
        if (options.resume === false) renderStory(state.stories[index], index);
        else showStory(index);
      } else {
        renderStory(state.stories[index], index);
        // Clearing while paused stages the story so Play reads it from the top.
        if (state.started && state.paused) prepareStorySpeech(state.stories[index]);
      }
    }
  }
  syncFeatureControls();
  renderOverrideTopics();
  persistTopics();
  syncUrl();
}

const LOOK_PRESETS = {
  breaking: {
    scene: 'crimson',
    template: 'breaking',
    subtitleStyle: 'bold',
    accent: '#e0482f',
    features: { templates: true, substyle: true },
  },
  minimal: {
    scene: 'graphite',
    template: 'minimal',
    subtitleStyle: 'minimal',
    accent: '#c7d0dd',
    features: { templates: true, substyle: true },
  },
  brand: {
    scene: 'newsroom',
    template: 'standard',
    subtitleStyle: 'glass',
    accent: '#34d3c2',
    features: { templates: true, substyle: true, brand: true },
  },
};

function applyLook(name) {
  if (!feature('looks')) {
    state.look = 'none';
    syncFeatureControls();
    return;
  }
  if (!LOOK_PRESETS[name]) {
    // "Current" drops the preset without touching the graphic values the
    // operator already has on air.
    state.look = 'none';
    applyBrand();
    syncFeatureControls();
    syncUrl();
    return;
  }
  const preset = LOOK_PRESETS[name];
  state.look = name;
  state.scene = preset.scene;
  state.template = preset.template;
  state.subtitleStyle = preset.subtitleStyle;
  for (const [key, value] of Object.entries(preset.features)) state.features[key] = value;
  if (name === 'brand') state.brandAccent = state.brandAccent || preset.accent;
  else state.brandAccent = preset.accent;
  applyChrome();
  applyFeatures();
  syncUrl();
  setStatus(`Look: ${name}`);
}

// Any manual graphic change takes ownership back from a preset, so the URL
// stops claiming a look that no longer matches what is on air.
function clearLookOverride() {
  if (state.look === 'none') return;
  state.look = 'none';
  if (els.ctrlLook) els.ctrlLook.value = 'none';
  applyBrand();
}

function moveRundownStory(index, delta) {
  const target = index + delta;
  if (target < 0 || target >= state.stories.length) return;
  const current = state.stories[state.index];
  [state.stories[index], state.stories[target]] = [state.stories[target], state.stories[index]];
  if (current) {
    const nextIndex = state.stories.indexOf(current);
    if (nextIndex >= 0) state.index = nextIndex;
  }
  buildTicker();
  renderRundown();
}

function pinRundownStory(index) {
  if (index <= 0) return;
  const current = state.stories[state.index];
  const [story] = state.stories.splice(index, 1);
  state.stories.unshift(story);
  if (current) {
    const nextIndex = state.stories.indexOf(current);
    if (nextIndex >= 0) state.index = nextIndex;
  }
  buildTicker();
  renderRundown();
  setStatus('Story pinned to the top');
}

function removeRundownStory(index) {
  if (index < 0 || index >= state.stories.length) return;
  const removingCurrent = index === state.index;
  const current = state.stories[state.index];
  state.stories.splice(index, 1);
  if (!state.stories.length) {
    state.index = -1;
    buildTicker();
    renderRundown();
    return;
  }
  if (current) {
    const nextIndex = state.stories.indexOf(current);
    state.index = nextIndex >= 0 ? nextIndex : clamp(state.index, 0, state.stories.length - 1);
  }
  buildTicker();
  renderRundown();
  if (removingCurrent && state.started) {
    cancelSpeech();
    showStory(state.index);
  }
  setStatus('Story removed from rundown');
}

function setStoryHold(index, value) {
  const story = state.stories[index];
  if (!story) return;
  story._hold = clamp(Number(value) || 0, 0, 600);
}

function renderRundown() {
  if (!els.ctrlRundown) return;
  els.ctrlRundown.textContent = '';
  if (!feature('rundown')) {
    const hint = document.createElement('p');
    hint.className = 'ctrl-readout';
    hint.textContent = 'Enable Rundown & timing to edit story order and per-story holds.';
    els.ctrlRundown.append(hint);
    return;
  }
  if (!state.stories.length) {
    const empty = document.createElement('p');
    empty.className = 'ctrl-readout';
    empty.textContent = 'No stories loaded yet.';
    els.ctrlRundown.append(empty);
    return;
  }

  state.stories.slice(0, 30).forEach((story, index) => {
    const row = document.createElement('div');
    row.className = 'rundown-row';
    if (index === state.index) row.classList.add('is-current');

    const number = document.createElement('span');
    number.className = 'rundown-index';
    number.textContent = String(index + 1).padStart(2, '0');
    row.append(number);

    const title = document.createElement('span');
    title.className = 'rundown-title';
    title.textContent = cleanText(story.title);
    row.append(title);

    const hold = document.createElement('input');
    hold.className = 'ctrl-input rundown-hold';
    hold.type = 'number';
    hold.min = '0';
    hold.max = '600';
    hold.step = '1';
    hold.value = String(story._hold || 0);
    hold.title = 'Hold seconds for this story (0 = speech length)';
    hold.addEventListener('change', () => setStoryHold(index, hold.value));
    row.append(hold);

    const makeButton = (label, titleText, onClick, disabled = false) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'rundown-btn';
      button.textContent = label;
      button.title = titleText;
      button.disabled = disabled;
      button.addEventListener('click', onClick);
      return button;
    };
    row.append(makeButton('↑', 'Move up', () => moveRundownStory(index, -1), index === 0));
    row.append(makeButton('↓', 'Move down', () => moveRundownStory(index, 1), index === state.stories.length - 1));
    row.append(makeButton('Pin', 'Pin to top', () => pinRundownStory(index), index === 0));
    row.append(makeButton('✕', 'Remove from rundown', () => removeRundownStory(index)));
    els.ctrlRundown.append(row);
  });

  if (state.stories.length > 30) {
    const more = document.createElement('p');
    more.className = 'ctrl-readout';
    more.textContent = `Showing the first 30 of ${state.stories.length} stories.`;
    els.ctrlRundown.append(more);
  }
}

function syncFeatureControls() {
  for (const key of FEATURE_KEYS) {
    const id = `feat${key.charAt(0).toUpperCase()}${key.slice(1)}`;
    const input = els[id];
    if (input) input.checked = feature(key);
  }
  const setValue = (element, value) => {
    if (element && document.activeElement !== element) element.value = value;
  };
  setValue(els.ctrlBrandName, state.brandName);
  if (els.ctrlTickerSpeed) setValue(els.ctrlTickerSpeed, String(state.tickerSpeed));
  if (els.ctrlTickerSpeedValue) els.ctrlTickerSpeedValue.textContent = `${Math.round(state.tickerSpeed)} px/s`;
  if (els.ctrlStoryHold) setValue(els.ctrlStoryHold, String(state.storyHold));
  setValue(els.ctrlBrandTag, state.brandTag);
  setValue(els.ctrlAccent, state.brandAccent);
  setValue(els.ctrlLogo, state.brandLogo);
  setValue(els.ctrlWatermarkText, state.watermarkText);
  if (els.ctrlTemplate) els.ctrlTemplate.value = state.template;
  if (els.ctrlSubtitleStyle) els.ctrlSubtitleStyle.value = state.subtitleStyle;
  setValue(els.ctrlQrText, state.qrText);
  setValue(els.ctrlQrNote, state.qrNote);
  setValue(els.ctrlQrImage, state.qrImage);
  setValue(els.ctrlSponsorText, state.sponsorText);
  setValue(els.ctrlSponsorImage, state.sponsorImage);
  if (els.ctrlSponsorEvery) setValue(els.ctrlSponsorEvery, String(state.sponsorEvery));
  if (els.ctrlSponsorDuration) setValue(els.ctrlSponsorDuration, String(state.sponsorDuration));
  setValue(els.ctrlOfflineTitle, state.offlineTitle);
  setValue(els.ctrlOfflineText, state.offlineText);
  if (els.ctrlLook) els.ctrlLook.value = state.look;
  updateTopicReadout();
}

function applyFeatures() {
  for (const key of FEATURE_KEYS) {
    document.body.classList.toggle(`is-feature-${key}`, feature(key));
  }
  document.body.classList.toggle('is-stream', feature('stream'));
  applyBrand();
  applyTemplates();
  applySubtitleStyle();
  applyPhotoMode();
  applySocial();
  applySponsorCard();
  applyOfflineCard();
  applyOverride();
  renderRundown();
  renderOverrideTopics();
  syncFeatureControls();
}

function setFeature(name, enabled) {
  if (!FEATURE_KEYS.includes(name)) return;
  const wasBreaking = name === 'override' && state.breaking;
  state.features[name] = Boolean(enabled);
  if (name === 'override' && !state.features.override) {
    cancelOverrideReturn();
    hideVideoStage();
    state.breaking = false;
    state.overrideSpeaking = false;
    state.overrideSpoken = false;
  }
  if (name === 'sponsor' && !state.features.sponsor) {
    clearTimeout(state.sponsorTimer);
    state.sponsorTimer = null;
    setSponsorVisible(false);
  }
  if (name === 'offline' && !state.features.offline) {
    clearTimeout(state.offlinePreviewTimer);
    state.offlineActive = false;
  }
  if (name === 'offline' && state.features.offline && !state.stories.length) {
    state.offlineActive = true;
  }
  if (name === 'looks' && !state.features.looks) state.look = 'none';
  if (name === 'duck' && state.features.duck && state.storyActive) setDucking(true);
  applyFeatures();
  syncUrl();
  if (name === 'duck' && !state.features.duck) setDucking(false);
  if (wasBreaking && state.stories.length) {
    const index = clamp(state.index, 0, state.stories.length - 1);
    if (state.features.override) {
      // Enabling the feature while an `obreak=1` state is staged puts the
      // banner on air and reads it with the current channel voice.
      speakOverride();
    } else if (state.started && !state.paused) {
      showStory(index);
    } else {
      renderStory(state.stories[index], index);
      if (state.started && state.paused) prepareStorySpeech(state.stories[index]);
    }
  }
  const labels = {
    stream: 'Stream mode', override: 'Override desk', duck: 'Music ducking',
    brand: 'Branding', rundown: 'Rundown & timing', templates: 'Lower-third templates',
    photo: 'Full-bleed photo', qr: 'QR / social card', sponsor: 'Sponsor slot',
    offline: 'Offline card', substyle: 'Subtitle styles', looks: 'Look presets',
  };
  setStatus(`${labels[name] || name}: ${state.features[name] ? 'on' : 'off'}`);
}


function updateClock() {
  const now = new Date();
  if (els.clock) {
    els.clock.textContent = now.toLocaleTimeString(locale(), {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  }
  if (els.date) {
    els.date.textContent = now.toLocaleDateString(locale(), {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
  }
}

function applyLayout() {
  // Layout lives on the body as data attributes. CSS reads them, so the
  // anchor's WebGL canvas and root-motion maths stay untouched.
  document.body.dataset.modelSize = state.modelSize;
  document.body.dataset.modelAlign = state.modelAlign;
  document.body.dataset.modelLevel = state.modelLevel;
  document.body.dataset.cardSize = state.cardSize;
  document.body.dataset.cardAlign = state.cardAlign;
  document.body.dataset.cardLevel = state.cardLevel;

  if (els.ctrlModelSize) els.ctrlModelSize.value = state.modelSize;
  if (els.ctrlModelAlign) els.ctrlModelAlign.value = state.modelAlign;
  if (els.ctrlModelLevel) els.ctrlModelLevel.value = state.modelLevel;
  if (els.ctrlCardSize) els.ctrlCardSize.value = state.cardSize;
  if (els.ctrlCardAlign) els.ctrlCardAlign.value = state.cardAlign;
  if (els.ctrlCardLevel) els.ctrlCardLevel.value = state.cardLevel;
  applyPlacement();
}

/* --------------------------------------------------------------------------
   Direct placement (Arrange mode)
   --------------------------------------------------------------------------
   The presets above choose a base size and alignment. Arrange mode layers a
   free offset and scale multiplier on top through CSS variables, so dragging
   never destroys the preset. The story card changes width only, which lets
   its text reflow instead of scaling or cropping.
   -------------------------------------------------------------------------- */

const MODEL_BASE = {
  size: { small: 0.85, medium: 1, large: 1.15 },
  align: { left: -6, center: 0, right: 6 },
  level: { low: 4, normal: 0, high: -4 },
};
const MODEL_FRAME_WIDTH = 0.38;
// Narrow previews frame the anchor more tightly, so the editor rectangle has
// to be wider there to enclose the hands.
const MODEL_FRAME_WIDTH_NARROW = 0.58;
const MODEL_FRAME_HEIGHT = 0.9;

// Every direct-manipulation target shares one additive placement model. The
// differences are the offset basis and how a resize maps to the element:
// uniform targets scale around their centre, width targets grow their box so
// text keeps reflowing, and the ticker grows vertically.
const ARRANGE_META = {
  model: {
    label: 'Presenter', short: 'Presenter', unitX: '%', unitY: '%',
    basis: 'stage', resize: 'uniform',
    minX: -80, maxX: 80, minY: -80, maxY: 80, minScale: 0.4, maxScale: 2.5,
  },
  card: {
    label: 'Story card', short: 'Card', unitX: 'vw', unitY: 'vh',
    basis: 'viewport', resize: 'width', anchorFromAlign: true,
    minX: -90, maxX: 90, minY: -90, maxY: 90, minScale: 0.4, maxScale: 2.5,
  },
  screen: {
    label: 'Image screen', short: 'Screen', unitX: 'vw', unitY: 'vh',
    basis: 'viewport', resize: 'width', anchor: 'right',
    minX: -100, maxX: 100, minY: -100, maxY: 100, minScale: 0.3, maxScale: 3,
  },
  next: {
    label: 'Next card', short: 'Next', unitX: 'vw', unitY: 'vh',
    basis: 'viewport', resize: 'width', anchor: 'left',
    minX: -100, maxX: 100, minY: -100, maxY: 100, minScale: 0.3, maxScale: 3,
  },
  subtitle: {
    label: 'Subtitles', short: 'Subs', unitX: 'vw', unitY: 'vh',
    basis: 'viewport', resize: 'width', anchor: 'right',
    minX: -100, maxX: 100, minY: -100, maxY: 100, minScale: 0.3, maxScale: 3,
  },
  ticker: {
    label: 'Ticker', short: 'Ticker', unitX: 'vw', unitY: 'vh',
    basis: 'viewport', resize: 'height', anchor: 'bottom',
    minX: -100, maxX: 100, minY: -100, maxY: 100, minScale: 0.3, maxScale: 3,
  },
  topbar: {
    label: 'Top bar', short: 'Top bar', unitX: 'vw', unitY: 'vh',
    basis: 'viewport', resize: 'uniform',
    minX: -100, maxX: 100, minY: -100, maxY: 100, minScale: 0.3, maxScale: 3,
  },
  watermark: {
    label: 'Watermark', short: 'Mark', unitX: 'vw', unitY: 'vh',
    basis: 'viewport', resize: 'uniform',
    minX: -100, maxX: 100, minY: -100, maxY: 100, minScale: 0.3, maxScale: 3,
  },
};
const ARRANGE_ORDER = Object.keys(ARRANGE_META);

function targetElement(target) {
  switch (target) {
    case 'card': return els.lowerThird;
    case 'screen': return els.wallScreen;
    case 'next': return els.next;
    case 'subtitle': return els.subtitle;
    case 'ticker': return els.tickerBar;
    case 'topbar': return els.topbar;
    case 'watermark': return els.watermark;
    default: return null;
  }
}

function targetFrame(target) {
  switch (target) {
    case 'model': return els.modelFrame;
    case 'card': return els.cardFrame;
    case 'screen': return els.screenFrame;
    case 'next': return els.nextFrame;
    case 'subtitle': return els.subtitleFrame;
    case 'ticker': return els.tickerFrame;
    case 'topbar': return els.topbarFrame;
    case 'watermark': return els.watermarkFrame;
    default: return null;
  }
}

let editorFramePending = false;
let dragState = null;

function trimNumber(value) {
  return String(Number(value.toFixed(2)));
}

function signedNumber(value) {
  const rounded = Math.round(value * 10) / 10;
  return `${rounded > 0 ? '+' : ''}${rounded}`;
}

function percentNumber(value) {
  return `${Math.round(value * 100)}%`;
}

function placementText(target = state.arrangeTarget) {
  const meta = ARRANGE_META[target] || ARRANGE_META.model;
  return `${meta.label} ${signedNumber(state[`${target}X`])}${meta.unitX}, ` +
    `${signedNumber(state[`${target}Y`])}${meta.unitY} · ${percentNumber(state[`${target}Scale`])}`;
}

function updatePlacementReadout() {
  if (els.ctrlPlacementReadout) {
    els.ctrlPlacementReadout.textContent = ARRANGE_ORDER.map((target) => {
      const meta = ARRANGE_META[target];
      return `${meta.short} ${signedNumber(state[`${target}X`])}, ` +
        `${signedNumber(state[`${target}Y`])} · ${percentNumber(state[`${target}Scale`])}`;
    }).join(' · ');
  }
  if (els.layoutReadout) els.layoutReadout.textContent = placementText();
}

function applyPlacement() {
  const style = document.body.style;
  for (const target of ARRANGE_ORDER) {
    const meta = ARRANGE_META[target];
    style.setProperty(`--${target}-dx`, `${trimNumber(state[`${target}X`])}${meta.unitX}`);
    style.setProperty(`--${target}-dy`, `${trimNumber(state[`${target}Y`])}${meta.unitY}`);
    style.setProperty(`--${target}-zoom`, trimNumber(state[`${target}Scale`]));
  }
  updatePlacementReadout();
  if (state.arranging) scheduleEditorFrames();
}

function setFrameRect(frame, rect) {
  if (!frame) return;
  if (!rect) {
    frame.hidden = true;
    return;
  }
  frame.hidden = false;
  frame.style.left = `${rect.left}px`;
  frame.style.top = `${rect.top}px`;
  frame.style.width = `${rect.width}px`;
  frame.style.height = `${rect.height}px`;
}

function positionEditorFrames() {
  if (!state.arranging || !els.layoutEditor) return;
  const editorRect = els.layoutEditor.getBoundingClientRect();
  const stageRect = els.anchorStage?.getBoundingClientRect();
  let modelRect = null;

  if (state.showAnchor && stageRect && stageRect.width > 1) {
    const baseScale = MODEL_BASE.size[state.modelSize] ?? 1;
    const baseX = MODEL_BASE.align[state.modelAlign] ?? 0;
    const baseY = MODEL_BASE.level[state.modelLevel] ?? 0;
    const scale = baseScale * state.modelScale;
    const originX = stageRect.left + stageRect.width / 2;
    const originY = stageRect.top + stageRect.height;
    const translateX = (stageRect.width * (baseX + state.modelX)) / 100;
    const translateY = (stageRect.height * (baseY + state.modelY)) / 100;
    const frameWidth = window.innerWidth <= 900 ? MODEL_FRAME_WIDTH_NARROW : MODEL_FRAME_WIDTH;
    const width = stageRect.width * frameWidth * scale;
    const height = stageRect.height * MODEL_FRAME_HEIGHT * scale;
    modelRect = {
      left: originX + translateX - width / 2 - editorRect.left,
      top: originY + translateY - height - editorRect.top,
      width,
      height,
    };
  }

  setFrameRect(els.modelFrame, modelRect);

  for (const target of ARRANGE_ORDER) {
    if (target === 'model') continue;
    const element = targetElement(target);
    const display = element ? getComputedStyle(element).display : 'none';
    const raw = element && display !== 'none' ? element.getBoundingClientRect() : null;
    const rect = raw && raw.width > 1 && raw.height > 1
      ? {
        left: raw.left - editorRect.left,
        top: raw.top - editorRect.top,
        width: raw.width,
        height: raw.height,
      }
      : null;
    setFrameRect(targetFrame(target), rect);
  }

  for (const target of ARRANGE_ORDER) {
    targetFrame(target)?.classList.toggle('is-target', state.arrangeTarget === target);
  }
}

function scheduleEditorFrames() {
  if (editorFramePending) return;
  editorFramePending = true;
  requestAnimationFrame(() => {
    editorFramePending = false;
    positionEditorFrames();
  });
}

function syncArrangeTarget() {
  if (els.layoutTargetSelect) els.layoutTargetSelect.value = state.arrangeTarget;
  document.body.dataset.arrangeTarget = state.arrangeTarget;
  updatePlacementReadout();
  positionEditorFrames();
}

function setArrangeTarget(target) {
  if (!ARRANGE_META[target]) return;
  state.arrangeTarget = target;
  syncArrangeTarget();
}

function setArrangeMode(enabled) {
  const on = Boolean(enabled);
  if (state.arranging === on) return;
  state.arranging = on;

  if (on) {
    state.arrangeTarget = 'model';
    hideControls();
    document.body.classList.add('is-arranging');
    document.body.classList.remove('is-idle');
    if (els.layoutEditor) els.layoutEditor.hidden = false;
    if (els.layoutToolbar) els.layoutToolbar.hidden = false;
    if (els.ctrlArrange) els.ctrlArrange.classList.add('is-active');
    document.body.classList.toggle('is-guides-hidden', !state.guides);
    els.layoutGuides?.setAttribute('aria-pressed', String(state.guides));
    syncArrangeTarget();
    applyPlacement();
    positionEditorFrames();
    clearInterval(state.layoutTimer);
    // Text reflow and responsive shots can change the card rect after a
    // transition; a light poll keeps the editor frame glued to the graphic.
    state.layoutTimer = setInterval(positionEditorFrames, 220);
    setStatus('Arrange mode — drag the frames, then Done');
  } else {
    document.body.classList.remove('is-arranging');
    if (els.layoutEditor) els.layoutEditor.hidden = true;
    if (els.layoutToolbar) els.layoutToolbar.hidden = true;
    if (els.ctrlArrange) els.ctrlArrange.classList.remove('is-active');
    clearInterval(state.layoutTimer);
    state.layoutTimer = null;
    dragState = null;
    for (const frame of els.layoutFrames) frame.classList.remove('is-dragging');
    delete document.body.dataset.arrangeTarget;
    if (state.started) document.body.classList.add('is-idle');
    syncUrl();
    setStatus('Placement saved');
  }
}

function resetPlacement({ announce = true } = {}) {
  for (const target of ARRANGE_ORDER) {
    state[`${target}X`] = 0;
    state[`${target}Y`] = 0;
    state[`${target}Scale`] = 1;
  }
  applyPlacement();
  syncUrl();
  positionEditorFrames();
  if (announce) setStatus('Placement reset');
}

function toggleGuides() {
  state.guides = !state.guides;
  document.body.classList.toggle('is-guides-hidden', !state.guides);
  els.layoutGuides?.setAttribute('aria-pressed', String(state.guides));
  setStatus(state.guides ? 'Safe guides on' : 'Safe guides off');
}

async function copyStudioLink() {
  syncUrl();
  const link = location.href;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(link);
      setStatus('Studio link copied');
      return;
    }
  } catch {
    /* fall through to the selection-based fallback */
  }
  try {
    const field = document.createElement('textarea');
    field.value = link;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.opacity = '0';
    document.body.appendChild(field);
    field.select();
    document.execCommand('copy');
    field.remove();
    setStatus('Studio link copied');
  } catch {
    setStatus('Copy failed — use the address bar');
  }
}

function beginArrangeDrag(event) {
  if (!state.arranging || event.button !== 0) return;
  if (event.target.closest('.layout-handle')) return;
  const frame = event.currentTarget;
  const target = frame.dataset.target;
  if (!ARRANGE_META[target]) return;
  event.preventDefault();
  setArrangeTarget(target);
  const stageRect = els.anchorStage?.getBoundingClientRect();
  dragState = {
    mode: 'move',
    target,
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    startOffsetX: state[`${target}X`],
    startOffsetY: state[`${target}Y`],
    stageW: stageRect?.width || window.innerWidth,
    stageH: stageRect?.height || window.innerHeight,
    viewportW: window.innerWidth,
    viewportH: window.innerHeight,
    frame,
  };
  try {
    frame.setPointerCapture?.(event.pointerId);
  } catch {
    /* synthetic pointer events have no active pointer to capture */
  }
  frame.classList.add('is-dragging');
}

function beginArrangeResize(event) {
  if (!state.arranging || event.button !== 0) return;
  event.preventDefault();
  event.stopPropagation();
  const handle = event.currentTarget;
  const target = handle.dataset.resize;
  const meta = ARRANGE_META[target];
  if (!meta) return;
  const corner = handle.dataset.corner || 'se';
  setArrangeTarget(target);
  const element = targetElement(target);
  const elementRect = element?.getBoundingClientRect();
  const frame = handle.closest('.layout-frame');
  const frameRect = frame?.getBoundingClientRect();
  const centerX = frameRect ? frameRect.left + frameRect.width / 2 : event.clientX;
  const centerY = frameRect ? frameRect.top + frameRect.height / 2 : event.clientY;
  dragState = {
    mode: 'resize',
    target,
    corner,
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    startScale: state[`${target}Scale`],
    startOffsetX: state[`${target}X`],
    startOffsetY: state[`${target}Y`],
    startWidth: elementRect?.width || frameRect?.width || 0,
    startHeight: elementRect?.height || frameRect?.height || 0,
    startCenterX: centerX,
    startCenterY: centerY,
    startDistance: Math.max(24, Math.hypot(event.clientX - centerX, event.clientY - centerY)),
    viewportW: window.innerWidth,
    viewportH: window.innerHeight,
    frame,
  };
  try {
    handle.setPointerCapture?.(event.pointerId);
  } catch {
    /* synthetic pointer events have no active pointer to capture */
  }
  dragState.frame?.classList.add('is-dragging');
}

function onArrangePointerMove(event) {
  if (!dragState || event.pointerId !== dragState.pointerId) return;
  const { target } = dragState;
  const meta = ARRANGE_META[target];
  const dx = event.clientX - dragState.startX;
  const dy = event.clientY - dragState.startY;

  if (dragState.mode === 'move') {
    const basisX = meta.basis === 'stage' ? dragState.stageW : dragState.viewportW;
    const basisY = meta.basis === 'stage' ? dragState.stageH : dragState.viewportH;
    state[`${target}X`] = clamp(
      dragState.startOffsetX + (dx / basisX) * 100,
      meta.minX,
      meta.maxX,
    );
    state[`${target}Y`] = clamp(
      dragState.startOffsetY + (dy / basisY) * 100,
      meta.minY,
      meta.maxY,
    );
  } else if (meta.resize === 'uniform') {
    // Every corner grows when dragged away from the frame centre and shrinks
    // when dragged back in, matching a normal window resize cursor.
    const distance = Math.max(24, Math.hypot(
      event.clientX - dragState.startCenterX,
      event.clientY - dragState.startCenterY,
    ));
    state[`${target}Scale`] = clamp(
      dragState.startScale * (distance / dragState.startDistance),
      meta.minScale,
      meta.maxScale,
    );
  } else if (meta.resize === 'width') {
    const east = dragState.corner.includes('e');
    const sign = east ? 1 : -1;
    const startWidth = Math.max(1, dragState.startWidth);
    const startScale = Math.max(0.001, dragState.startScale);
    const nextWidth = Math.max(60, startWidth + sign * dx);
    const nextScale = clamp(startScale * (nextWidth / startWidth), meta.minScale, meta.maxScale);
    const widthDelta = startWidth * (nextScale / startScale) - startWidth;

    // Keep the opposite edge still so the dragged corner tracks the pointer
    // for left-, centre-, and right-anchored overlays.
    const anchor = meta.anchorFromAlign ? state.cardAlign : meta.anchor;
    let shiftPx = 0;
    if (anchor === 'center') shiftPx = east ? widthDelta / 2 : -widthDelta / 2;
    else if (anchor === 'right') shiftPx = east ? widthDelta : 0;
    else shiftPx = east ? 0 : -widthDelta;

    state[`${target}Scale`] = nextScale;
    state[`${target}X`] = clamp(
      dragState.startOffsetX + (shiftPx / dragState.viewportW) * 100,
      meta.minX,
      meta.maxX,
    );
  } else {
    // The ticker is bottom-anchored. Dragging its top edge grows upward;
    // dragging the bottom edge keeps the top edge pinned instead.
    const north = dragState.corner.includes('n');
    const startHeight = Math.max(1, dragState.startHeight);
    const startScale = Math.max(0.001, dragState.startScale);
    const nextHeight = Math.max(24, startHeight + (north ? -1 : 1) * dy);
    const nextScale = clamp(startScale * (nextHeight / startHeight), meta.minScale, meta.maxScale);
    const heightDelta = startHeight * (nextScale / startScale) - startHeight;
    const shiftPx = north ? 0 : heightDelta;

    state[`${target}Scale`] = nextScale;
    state[`${target}Y`] = clamp(
      dragState.startOffsetY + (shiftPx / dragState.viewportH) * 100,
      meta.minY,
      meta.maxY,
    );
  }

  applyPlacement();
}

function endArrangeDrag(event) {
  if (!dragState) return;
  if (event && event.pointerId !== dragState.pointerId) return;
  dragState.frame?.classList.remove('is-dragging');
  dragState = null;
  syncUrl();
}

function nudgeArrange(event) {
  if (!state.arranging) return false;
  if (event.key === 'Escape') {
    event.preventDefault();
    setArrangeMode(false);
    return true;
  }
  const directions = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  };
  const direction = directions[event.key];
  if (!direction) return false;
  event.preventDefault();
  const step = event.altKey ? 0.2 : 1;
  const target = state.arrangeTarget;
  const meta = ARRANGE_META[target] || ARRANGE_META.model;

  if (event.shiftKey) {
    const delta = (event.key === 'ArrowRight' || event.key === 'ArrowUp') ? step * 0.02 : -step * 0.02;
    state[`${target}Scale`] = clamp(
      state[`${target}Scale`] + delta,
      meta.minScale,
      meta.maxScale,
    );
  } else {
    state[`${target}X`] = clamp(
      state[`${target}X`] + direction[0] * step,
      meta.minX,
      meta.maxX,
    );
    state[`${target}Y`] = clamp(
      state[`${target}Y`] + direction[1] * step,
      meta.minY,
      meta.maxY,
    );
  }

  applyPlacement();
  syncUrl();
  return true;
}

function applyVisibility() {
  // The stage, the two story cards, and the wall screen are independent
  // layers. Hiding a layer keeps its state and timers running, so toggling it
  // back on during a live show shows the current story immediately.
  document.body.classList.toggle('is-anchor-hidden', !state.showAnchor);
  document.body.classList.toggle('is-cards-hidden', !state.showCards);
  document.body.classList.toggle('is-screen-hidden', !state.showScreen);
  if (els.ctrlAnchor) els.ctrlAnchor.checked = state.showAnchor;
  if (els.ctrlCards) els.ctrlCards.checked = state.showCards;
  if (els.ctrlScreen) els.ctrlScreen.checked = state.showScreen;
  applyPhotoMode();
}

function applyGreenState() {
  document.body.classList.toggle('is-green-screen', state.green);
  anchorCall('setGreenScreen', state.green);
  if (els.ctrlGreen) els.ctrlGreen.checked = state.green;
}

function setGreenScreen(enabled) {
  state.green = Boolean(enabled);
  applyGreenState();
  syncUrl();
  setStatus(state.green ? 'Green screen on' : 'Green screen off');
}

// Composite presets keep the common live setups one click away. They only
// change layers (and, for the key preset, the green backdrop); they never stop
// the story or reset the current language, framing, or audio mix.
const LAYER_PRESETS = {
  full: { label: 'Full studio', green: false, anchor: true, cards: true, screen: true },
  graphics: { label: 'Graphics only', anchor: false, cards: true, screen: true },
  presenter: { label: 'Presenter only', anchor: true, cards: false, screen: false },
  key: { label: 'Green key', green: true, anchor: true, cards: false, screen: false },
  greenGraphics: { label: 'Green + screen', green: true, anchor: true, cards: true, screen: true },
};

function applyPreset(name) {
  const preset = LAYER_PRESETS[name];
  if (!preset) return;
  if (typeof preset.green === 'boolean') state.green = preset.green;
  state.showAnchor = preset.anchor;
  state.showCards = preset.cards;
  state.showScreen = preset.screen;
  applyGreenState();
  applyVisibility();
  syncUrl();
  setStatus(`Preset: ${preset.label}`);
}

function resetLayout() {
  state.shot = 'wide';
  state.scene = 'newsroom';
  state.anchorModel = 'female';
  state.modelSize = 'medium';
  state.modelAlign = 'center';
  state.modelLevel = 'normal';
  state.cardSize = 'standard';
  state.cardAlign = 'left';
  state.cardLevel = 'normal';
  resetPlacement({ announce: false });
  applyChrome();
  setAnchorModel(state.anchorModel, { announce: false });
  syncUrl();
  setStatus('Layout reset');
}

function setAnchorVisible(visible) {
  state.showAnchor = Boolean(visible);
  applyVisibility();
  syncUrl();
  setStatus(state.showAnchor ? 'Anchor and subtitles shown' : 'Anchor and subtitles hidden');
}

function setCardsVisible(visible) {
  state.showCards = Boolean(visible);
  applyVisibility();
  syncUrl();
  setStatus(state.showCards ? 'Story cards and next card shown' : 'Story cards and next card hidden');
}

function setScreenVisible(visible) {
  state.showScreen = Boolean(visible);
  applyVisibility();
  syncUrl();
  setStatus(state.showScreen ? 'Image screen shown' : 'Image screen hidden');
}

function applyChrome() {
  const config = LANGS[state.lang];
  document.documentElement.lang = config?.htmlLang || state.lang;
  document.documentElement.dataset.lang = state.lang;
  const channel = String(config?.nativeLabel || state.lang).replace(/^ON\s+/, '');
  document.title = `ON Studio — ${channel}`;
  if (els.langPill) els.langPill.textContent = config?.nativeLabel || state.lang;
  if (els.tag) els.tag.textContent = templateTag();
  if (els.next) els.next.querySelector('.next-label').textContent = strings().next.toUpperCase();
  if (els.ctrlLang) els.ctrlLang.value = state.lang;
  applyGreenState();
  document.body.classList.toggle('is-bare', state.bare);
  applyVisibility();
  document.body.dataset.shot = state.shot;
  document.body.dataset.scene = state.scene;
  if (els.ctrlScene) els.ctrlScene.value = state.scene;
  if (els.ctrlAuto) els.ctrlAuto.checked = state.autoActions;
  if (els.ctrlAutoAdvance) els.ctrlAutoAdvance.checked = state.autoAdvance;
  if (els.ctrlImages) els.ctrlImages.checked = state.images;
  if (els.ctrlShot) els.ctrlShot.value = state.shot;
  if (els.ctrlAnchorModel) els.ctrlAnchorModel.value = state.anchorModel;
  if (els.startHint) {
    els.startHint.textContent = state.silent ? strings().silent : DEFAULT_START_HINT;
  }
  syncMusicControls();
  applyAudioLevels();
  applyLayout();
  applyFeatures();
}

function syncUrl() {
  const next = new URLSearchParams(location.search);
  next.set('lang', state.lang);
  next.set('shot', state.shot);
  if (state.scene === 'newsroom') next.delete('scene');
  else next.set('scene', state.scene);
  // Keep defaults out of the URL, so a plain studio URL stays short. Any
  // non-default choice is persisted and restored on reload.
  const layoutKeys = {
    anchorModel: ['female', state.anchorModel],
    modelSize: ['medium', state.modelSize],
    modelAlign: ['center', state.modelAlign],
    modelLevel: ['normal', state.modelLevel],
    cardSize: ['standard', state.cardSize],
    cardAlign: ['left', state.cardAlign],
    cardLevel: ['normal', state.cardLevel],
  };
  for (const [key, [fallback, value]] of Object.entries(layoutKeys)) {
    if (value === fallback) next.delete(key);
    else next.set(key, value);
  }
  // Direct placement. These are additive offsets on top of the presets above,
  // so a shared link restores the exact drag/resize result for every overlay.
  const placementKeys = {};
  for (const target of ARRANGE_ORDER) {
    placementKeys[`${target}X`] = [0, state[`${target}X`]];
    placementKeys[`${target}Y`] = [0, state[`${target}Y`]];
    placementKeys[`${target}Scale`] = [1, state[`${target}Scale`]];
  }
  for (const [key, [fallback, value]] of Object.entries(placementKeys)) {
    if (Math.abs(value - fallback) < 0.005) next.delete(key);
    else next.set(key, trimNumber(value));
  }
  if (Math.abs(state.rate - 1) < 0.001) next.delete('rate');
  else next.set('rate', state.rate.toFixed(2));
  if (state.engine === 'system') next.set('engine', 'system'); else next.delete('engine');
  if (state.green) next.set('green', '1'); else next.delete('green');
  if (state.images) next.delete('images'); else next.set('images', '0');
  if (state.showAnchor) next.delete('anchor'); else next.set('anchor', '0');
  if (state.showCards) next.delete('cards'); else next.set('cards', '0');
  if (state.showScreen) next.delete('screen'); else next.set('screen', '0');
  // Audio defaults stay out of the URL; any change is written back so a
  // reload or a copied link keeps the same mix.
  if (state.music) next.delete('music'); else next.set('music', '0');
  if (Math.abs(state.speechVolume - 1) < 0.001) next.delete('speechVolume');
  else next.set('speechVolume', state.speechVolume.toFixed(2));
  if (Math.abs(state.musicVolume - DEFAULT_MUSIC_VOLUME) < 0.001) next.delete('musicVolume');
  else next.set('musicVolume', state.musicVolume.toFixed(2));

  // Optional features. The on/off flag is always URL-backed; the settings
  // beneath it are written only when they differ from their defaults so the
  // common link stays readable.
  for (const key of FEATURE_KEYS) {
    if (feature(key)) next.set(FEATURE_PARAMS[key], '1');
    else next.delete(FEATURE_PARAMS[key]);
  }
  const writeText = (key, value, fallback = '') => {
    const clean = String(value || '').trim();
    if (!clean || clean === fallback) next.delete(key);
    else next.set(key, clean);
  };
  // Write a setting only while its feature is on; disabling a feature also
  // removes its settings from the URL instead of leaving dead parameters.
  if (feature('override') && state.breaking) next.set('obreak', '1');
  else next.delete('obreak');
  if (feature('override') && state.breaking && activeTopic()) {
    next.set('otopic', state.activeTopicId);
  } else {
    next.delete('otopic');
  }
  if (feature('duck') && Math.abs(state.duckVolume - DEFAULT_DUCK_VOLUME) >= 0.001) {
    next.set('duckVolume', state.duckVolume.toFixed(2));
  } else {
    next.delete('duckVolume');
  }
  writeText('brandName', feature('brand') ? state.brandName : '');
  writeText('brandTag', feature('brand') ? state.brandTag : '');
  writeText(
    'accent',
    feature('brand') || (feature('looks') && state.look !== 'none') ? state.brandAccent : ''
  );
  writeText('logo', feature('brand') ? state.brandLogo : '');
  writeText('watermarkText', feature('brand') ? state.watermarkText : '');
  if (feature('rundown') && Math.abs(state.tickerSpeed - DEFAULT_TICKER_SPEED) >= 0.5) {
    next.set('tickerSpeed', String(Math.round(state.tickerSpeed)));
  } else {
    next.delete('tickerSpeed');
  }
  if (feature('rundown') && state.storyHold > 0) next.set('hold', String(Math.round(state.storyHold)));
  else next.delete('hold');
  if (feature('templates') && state.template !== 'standard') next.set('template', state.template);
  else next.delete('template');
  if (feature('substyle') && state.subtitleStyle !== 'solid') next.set('subtitleStyle', state.subtitleStyle);
  else next.delete('subtitleStyle');
  if (feature('looks') && state.look !== 'none') next.set('look', state.look);
  else next.delete('look');
  writeText('qrText', feature('qr') ? state.qrText : '', DEFAULT_QR_TEXT);
  writeText('qrNote', feature('qr') ? state.qrNote : '', DEFAULT_QR_NOTE);
  writeText('qrImage', feature('qr') ? state.qrImage : '');
  writeText('sponsorText', feature('sponsor') ? state.sponsorText : '', DEFAULT_SPONSOR_TEXT);
  writeText('sponsorImage', feature('sponsor') ? state.sponsorImage : '');
  if (feature('sponsor') && Math.abs(state.sponsorEvery - 3) >= 0.5) {
    next.set('sponsorEvery', String(Math.round(state.sponsorEvery)));
  } else {
    next.delete('sponsorEvery');
  }
  if (feature('sponsor') && Math.abs(state.sponsorDuration - 6) >= 0.5) {
    next.set('sponsorDuration', String(Math.round(state.sponsorDuration)));
  } else {
    next.delete('sponsorDuration');
  }
  writeText('offlineTitle', feature('offline') ? state.offlineTitle : '', DEFAULT_OFFLINE_TITLE);
  writeText('offlineText', feature('offline') ? state.offlineText : '', DEFAULT_OFFLINE_TEXT);
  history.replaceState(null, '', `${location.pathname}?${next.toString()}`);
}

/* --------------------------------------------------------------------------
   News
   -------------------------------------------------------------------------- */

async function fetchNews(language = state.lang) {
  if (!STATIC_MODE) {
    try {
      const response = await fetch(`/api/news?lang=${encodeURIComponent(language)}`, {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      if (response.ok) {
        const payload = await response.json();
        if (payload && Array.isArray(payload.articles)) return { payload, source: 'live' };
      }
    } catch {
      /* fall through to snapshots */
    }
  }

  for (const candidate of [
    { path: `data/news-${language}.json`, source: 'snapshot' },
    { path: `data/fallback-${language}.json`, source: 'offline' },
  ]) {
    try {
      const response = await fetch(candidate.path, { cache: 'no-store' });
      if (!response.ok) continue;
      const payload = await response.json();
      if (payload && Array.isArray(payload.articles)) return { payload, source: candidate.source };
    } catch {
      /* try the next file */
    }
  }
  return null;
}

// Replace the running list with a fetched payload. Returns false when the
// payload has no usable stories, so callers can keep what they already have.
function applyStoryPayload(result) {
  const stories = (result?.payload?.articles || [])
    .filter((article) => article && article.title)
    .slice(0, 60);
  if (!stories.length) return false;
  state.source = result.source;
  state.stories = stories;
  state.index = -1;
  state.sponsorCount = 0;
  setOfflineCard(false);
  buildTicker();
  renderRundown();
  return true;
}

async function loadNews() {
  setStatus(strings().loading);
  setTicker(strings().loading);
  if (els.headline) els.headline.textContent = strings().loading;
  if (els.summary) els.summary.textContent = '';
  const result = await fetchNews(state.lang);
  if (!result || !applyStoryPayload(result)) {
    state.stories = [];
    if (els.headline) els.headline.textContent = strings().empty;
    setTicker(strings().empty);
    setStatus(strings().empty, true);
    setOfflineCard(true);
    renderRundown();
    return false;
  }
  setOfflineCard(false);
  return true;
}

// Fetch a newer list once the current cycle has finished. In static hosting
// this re-reads data/news-<lang>.json; in live mode it re-reads /api/news.
// Returns:
//   'applied'    — new stories loaded (playback started, or waiting for Play)
//   'superseded' — the language changed mid-fetch; the switch handles playback
//   'busy'       — another refresh is already running
//   'failed'     — nothing usable came back; caller keeps the current list
async function refreshCycle() {
  if (state.refreshing) return 'busy';
  const language = state.lang;
  state.refreshing = true;
  setStatus(strings().refreshing);
  try {
    const result = await fetchNews(language);
    // A language switch during the fetch owns its own load and playback.
    if (language !== state.lang) return 'superseded';
    // Never replace a working live/snapshot list with the offline fallback
    // just because the refresh request failed.
    if (!result || (result.source === 'offline' && state.source !== 'offline')) return 'failed';
    if (!applyStoryPayload(result)) return 'failed';

    // If the operator paused or turned auto-advance off while we fetched,
    // load the new list but let Play start the fresh cycle.
    if (state.paused || !state.autoAdvance) {
      state.paused = true;
      state.resumeAdvance = true;
      updatePlayButton();
      syncBgm();
      setStatus(strings().complete, true);
      return 'applied';
    }

    showStory(0);
    return 'applied';
  } finally {
    state.refreshing = false;
  }
}

function buildTicker() {
  if (feature('override') && state.breaking) {
    const ticker = activeOverride().ticker;
    if (ticker) {
      setTicker(ticker);
      return;
    }
  }
  const titles = state.stories.slice(0, 14).map((story) => cleanText(story.title));
  const label = state.source === 'live' ? 'ON' : state.source === 'offline' ? 'ON · OFFLINE' : 'ON';
  setTicker(`${label}   •   ${titles.join('     •     ')}   •   `);
}

/* --------------------------------------------------------------------------
   3D anchor
   -------------------------------------------------------------------------- */

let anchorModelRequest = 0;

function normalizeAnchorModel(value) {
  return value === 'male' ? 'male' : 'female';
}

function anchorModelLabel(model) {
  return model === 'male' ? 'Male' : 'Female';
}

function syncAnchorModelControl() {
  if (els.ctrlAnchorModel) els.ctrlAnchorModel.value = state.anchorModel;
}

async function mountAnchor() {
  try {
    const module = await import('./anchor.js');
    const requested = state.anchorModel;
    const api = await module.mountAnchor({
      model: requested,
      fallbackModel: requested === 'male' ? 'female' : '',
    });
    state.anchor = api;
    // Autoplay may start speech before the 3D anchor finishes loading; match
    // the renderer's power-saving rate to the current voice state.
    const rate = state.chunkSpeaking
      ? 30
      : state.storyActive && !state.paused && !state.silent && neuralActive()
        ? 10
        : 0;
    anchorCall('setRenderRate', rate);
    api.setStudioMode(true);
    api.setLanguage(state.lang);
    api.setShot(state.shot);
    api.setAutoActions(state.autoActions);
    api.setGreenScreen(state.green);
    api.showCta(false);
    const mountedModel = normalizeAnchorModel(api.getModel?.());
    if (mountedModel !== requested && state.anchorModel === requested) {
      // The URL/saved male model could not load; fall back to the default
      // female presenter and keep every operator control in sync.
      state.anchorModel = mountedModel;
      syncAnchorModelControl();
      syncUrl();
      setStatus(
        `${anchorModelLabel(requested)} anchor model unavailable — using ${anchorModelLabel(mountedModel)}`,
        true
      );
    }
    if (state.anchorModel !== mountedModel) {
      await setAnchorModel(state.anchorModel, { announce: true });
    }
    return api;
  } catch {
    state.anchor = null;
    setStatus('3D anchor unavailable — audio-only broadcast.', true);
    return null;
  }
}

async function setAnchorModel(value, { announce = true } = {}) {
  const model = normalizeAnchorModel(value);
  const request = ++anchorModelRequest;
  state.anchorModel = model;
  syncAnchorModelControl();
  syncUrl();
  const label = `Anchor model: ${anchorModelLabel(model)}`;
  const api = state.anchor;
  if (!api?.setModel) {
    if (announce) setStatus(label);
    return false;
  }
  let ok = false;
  try {
    ok = await api.setModel(model);
  } catch {
    ok = false;
  }
  if (request !== anchorModelRequest) return false;
  const active = normalizeAnchorModel(api.getModel?.());
  if (ok && active === model) {
    if (announce) setStatus(label);
    return true;
  }
  state.anchorModel = active;
  syncAnchorModelControl();
  syncUrl();
  if (announce) setStatus('Could not load that anchor model', true);
  return false;
}

function anchorCall(method, ...args) {
  if (!state.anchor) return;
  try {
    state.anchor[method]?.(...args);
  } catch {
    /* The anchor is decoration; never break the broadcast for it. */
  }
}

function playAction(name) {
  anchorCall('playAction', name);
}

// Every broadcast-safe action appears in the live rotation. Entrances and exits
// stay on the manual buttons and the opening walk-in; a close shot skips
// locomotion so the presenter does not bob out of frame between stories.
const LIVE_ACTIONS = [
  'present', 'point', 'pointLeft', 'weigh', 'explain', 'chop',
  'wave', 'waveLeft', 'walk', 'sporty', 'stretch', 'run',
];

function nextLiveAction() {
  const pool = state.shot === 'close'
    ? LIVE_ACTIONS.filter((name) => name !== 'walk' && name !== 'run')
    : LIVE_ACTIONS;
  const name = pool[state.liveActionIndex % pool.length];
  state.liveActionIndex += 1;
  return name;
}

/* --------------------------------------------------------------------------
   ON studio voice (Ninada WASM/ONNX)
   --------------------------------------------------------------------------
   The default engine. Synthesis runs in a worker and streams 24 kHz audio,
   so the studio animation and ticker never block. The first read in a
   language downloads its model from Hugging Face; the device voice remains
   available as a per-show fallback.
   -------------------------------------------------------------------------- */

let neuralModulePromise = null;
let neuralModuleRef = null;

function neuralModule() {
  if (location.protocol === 'file:') {
    return Promise.reject(new Error('neural-unsupported'));
  }
  if (!neuralModulePromise) {
    const url = new URL(NEURAL_MODULE_PATH, document.baseURI).href;
    neuralModulePromise = import(url)
      .then((mod) => {
        neuralModuleRef = mod;
        return mod;
      })
      .catch((error) => {
        neuralModulePromise = null;
        throw error;
      });
  }
  return neuralModulePromise;
}

function neuralActive() {
  return state.engine !== 'system' && state.neural.supported !== false;
}

function neuralVoiceLabel() {
  return state.neuralVoice === 'male' ? 'Male' : 'Female';
}

function neuralSizeMb() {
  return NEURAL_BYTES[state.neural.tier === 'studio' ? 'studio' : 'mobile'];
}

function neuralProgress() {
  if (!state.neural.total) return 'Preparing the studio voice…';
  const loaded = (state.neural.loaded / 1e6).toFixed(1);
  const total = (state.neural.total / 1e6).toFixed(1);
  return `Preparing voice… ${loaded} / ${total} MB`;
}

function stopNeuralAudio() {
  try {
    neuralModuleRef?.stop?.();
  } catch {
    /* ignore */
  }
}

async function initNeural() {
  try {
    const mod = await neuralModule();
    state.neural.supported = Boolean(mod.isSupported?.());
    state.neural.tier = typeof mod.voiceTier === 'function' ? mod.voiceTier() : 'mobile';
  } catch {
    state.neural.supported = false;
  }
  if (!neuralActive() && !state.speechAvailable) {
    state.silent = true;
    setStatus(strings().silent, true);
  }
  populateVoiceControl();
}

/* --------------------------------------------------------------------------
   Speech
   -------------------------------------------------------------------------- */

function waitForVoices() {
  return new Promise((resolve) => {
    if (!state.speechAvailable) return resolve([]);
    const synth = window.speechSynthesis;
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve(synth.getVoices() || []);
    };
    const existing = synth.getVoices() || [];
    if (existing.length) return finish();
    synth.addEventListener('voiceschanged', finish, { once: true });
    setTimeout(finish, 2200);
  });
}

function normalizeVoiceLang(value) {
  return String(value || '').toLowerCase().replace(/_/g, '-');
}

function scoreVoice(voice, lang) {
  const config = LANGS[lang] || LANGS.en;
  const target = normalizeVoiceLang(config.speechLang || '');
  const prefix = String(config.voicePrefix || lang).toLowerCase();
  const code = normalizeVoiceLang(voice.lang);

  let score;
  if (code === target) score = 14;
  else if (code.startsWith(`${prefix}-`)) score = 9;
  else if (code === prefix || code.startsWith(prefix)) score = 7;
  else return -1;

  const name = String(voice.name || '');
  // Prefer the modern neural voices that browsers expose. They pronounce
  // Tamil far more clearly than the basic SAPI/espeak voices.
  if (/neural|natural|premium|enhanced|wavenet|siri/i.test(name)) score += 12;
  if (/google/i.test(name)) score += 7;
  if (/microsoft|azure/i.test(name)) score += 6;
  if (/valluvar|vani|heera|kalpana|swara|madhur|pallavi|nabanita|maitreyi/i.test(name)) score += 4;
  if (/espeak|robot|compact|festival|pico/i.test(name)) score -= 14;
  // speech-dispatcher exposes variant names such as "Tamil+Adam"; these are
  // usually the mechanical espeak voices, so keep them behind neural ones.
  if (name.includes('+')) score -= 5;
  score += voice.localService ? 1 : 2;
  if (voice.default) score += 1;
  return score;
}

function voicesForLanguage(lang, voices = state.voices) {
  const scored = voices
    .map((voice) => ({
      voice,
      score: scoreVoice(voice, lang),
      code: normalizeVoiceLang(voice.lang),
    }))
    .filter((entry) => entry.score >= 0)
    .sort((a, b) => b.score - a.score || String(a.voice.name).localeCompare(String(b.voice.name)));

  // Keep the picker short and avoid dozens of near-identical espeak variants.
  const curated = [];
  const seen = new Set();
  for (const entry of scored) {
    const base = String(entry.voice.name || '').replace(/\+[^\s]+/g, '').trim().toLowerCase();
    const key = `${entry.code}|${base}`;
    if (seen.has(key)) continue;
    seen.add(key);
    curated.push(entry.voice);
    if (curated.length >= MAX_VOICE_OPTIONS) break;
  }
  return curated;
}

function pickVoice(voices, lang) {
  return voicesForLanguage(lang, voices)[0] || null;
}

function resolveVoice(lang) {
  const voices = voicesForLanguage(lang);
  const saved = state.voiceByLang[lang];
  return voices.find((voice) => voice.voiceURI === saved) || voices[0] || null;
}

async function refreshVoices() {
  state.voices = await waitForVoices();
  state.voice = resolveVoice(state.lang);
  state.silent = !neuralActive() && (!state.speechAvailable || !state.voice);
  populateVoiceControl();
  syncPaceControl();
  if (state.silent) {
    setStatus(strings().silent, true);
  }
}

function clearTimers() {
  clearTimeout(state.watchdog);
  clearTimeout(state.advanceTimer);
  clearTimeout(state.chunkTimer);
}

function cancelSpeech() {
  state.token += 1;
  state.testToken += 1;
  state.overrideSpeaking = false;
  state.neuralBlocked = false;
  state.chunkSpeaking = false;
  anchorCall('setRenderRate', 0);
  clearTimers();
  hideSubtitle();
  setDucking(false);
  stopNeuralAudio();
  if (state.speechAvailable) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      /* ignore */
    }
  }
}

// Stage a story's speech without starting it. Used when the operator clears an
// override while paused so Play can read the story from the top.
function prepareStorySpeech(story) {
  const text = storyText(story);
  const profile = speechProfile();
  const chunks = splitChunks(text, profile.maxChunk);
  state.chunks = chunks.length ? chunks : [text];
  state.chunkIndex = 0;
  state.chunkChars = 0;
  state.storyChars = Math.max(1, text.length);
  const hold = Number(story?._hold) || Number(state.storyHold) || 0;
  state.storyDuration = hold > 0
    ? Math.max(estimateDuration(text), hold * 1000)
    : estimateDuration(text);
  state.playElapsed = 0;
  state.storyActive = true;
  state.overrideSpeaking = false;
  state.chunkSpeaking = false;
  return text;
}

function startSpeech(story) {
  if (feature('override') && state.breaking) return;
  cancelSpeech();
  const token = state.token;
  const text = prepareStorySpeech(story);

  if (state.silent) {
    showSubtitle(state.chunks[0]);
    anchorCall('startChunk', { text, lang: state.lang, rate: speechRate() });
    return;
  }

  setDucking(true);
  speakChunk(token);
}

function speakChunk(token, retryWithoutVoice = false) {
  if (token !== state.token || !state.storyActive) return;
  if (state.chunkIndex >= state.chunks.length) {
    finishActiveSpeech(token);
    return;
  }
  if (neuralActive() && !retryWithoutVoice) {
    speakNeuralChunk(token);
    return;
  }
  speakChunkDevice(token, retryWithoutVoice);
}

async function speakNeuralChunk(token) {
  if (token !== state.token || !state.storyActive) return;
  if (state.chunkIndex >= state.chunks.length) {
    finishActiveSpeech(token);
    return;
  }

  state.chunkSpeaking = false;
  anchorCall('setRenderRate', 10);
  const chunk = state.chunks[state.chunkIndex];
  const profile = speechProfile();
  // The caption appears while the first model download is still running, so a
  // cold start never looks like a stalled studio.
  showSubtitle(chunk);
  setDucking(true);

  let mod;
  try {
    mod = await neuralModule();
  } catch {
    if (token !== state.token || !state.storyActive) return;
    state.neural.supported = false;
    state.neural.ready = false;
    if (state.speechAvailable) {
      setStatus('Studio voice unavailable — using the device voice', true);
      speakChunkDevice(token);
    } else {
      state.silent = true;
      anchorCall('setRenderRate', 0);
      setStatus(strings().silent, true);
      anchorCall('startChunk', { text: chunk, lang: state.lang, rate: speechRate() });
    }
    return;
  }

  if (token !== state.token || !state.storyActive) return;
  if (!mod.isSupported?.()) {
    state.neural.supported = false;
    state.neural.ready = false;
    if (state.speechAvailable) {
      setStatus('Studio voice unsupported here — using the device voice', true);
      speakChunkDevice(token);
    } else {
      state.silent = true;
      anchorCall('setRenderRate', 0);
      setStatus(strings().silent, true);
      anchorCall('startChunk', { text: chunk, lang: state.lang, rate: speechRate() });
    }
    return;
  }

  if (!state.neural.tier) {
    state.neural.tier = typeof mod.voiceTier === 'function' ? mod.voiceTier() : 'mobile';
  }
  setStatus(neuralProgress());

  try {
    const result = await mod.speak(chunk, {
      lang: state.lang,
      voice: state.neuralVoice,
      rate: speechRate(),
      tier: state.neural.tier,
      onProgress: (info) => {
        state.neural.loaded = info.loaded || 0;
        state.neural.total = info.total || 0;
        if (state.storyActive && !state.paused) setStatus(neuralProgress());
      },
      onReady: (engine) => {
        state.neural.ready = true;
        state.neural.fallback = Boolean(engine.fallback);
        if (engine.fallback) {
          setStatus('Studio model unavailable — using the offline synth', true);
        } else {
          setStatus(`ON Studio voice · ${neuralVoiceLabel()} · ${neuralSizeMb()} MB`, false);
        }
      },
      onStart: () => {
        if (token !== state.token) return;
        state.neuralBlocked = false;
        state.chunkSpeaking = true;
        anchorCall('setRenderRate', 30);
        clearTimeout(state.watchdog);
        showSubtitle(chunk);
        state.chunkChars = state.chunkIndex > 0
          ? state.chunks.slice(0, state.chunkIndex).join(' ').length
          : 0;
        anchorCall('startChunk', { text: chunk, lang: state.lang, rate: speechRate() });
      },
    });

    if (token !== state.token || result?.cancelled || !state.storyActive) return;
    state.chunkSpeaking = false;
    anchorCall('finishChunk');
    anchorCall('setRenderRate', 0);
    state.chunkIndex += 1;
    state.chunkChars = state.chunks.slice(0, state.chunkIndex).join(' ').length;
    // The studio's inter-sentence beat is kept so the read sounds like the
    // device-voice broadcasts operators already know.
    const sentenceEnd = /[.!?…।॥。！？]["'”’)\]]*$/.test(chunk);
    const gap = sentenceEnd ? profile.pause : Math.min(45, profile.pause);
    clearTimeout(state.chunkTimer);
    state.chunkTimer = setTimeout(() => {
      if (token === state.token) speakChunk(token);
    }, gap);
  } catch (error) {
    if (token !== state.token) return;
    const reason = String(error?.message || '');
    if (reason === 'not-allowed') {
      // AudioContext needs a gesture. Show the captions, keep the rundown on
      // schedule, and retry from the next click or Play.
      state.neuralBlocked = true;
      state.silent = true;
      state.chunkSpeaking = false;
      anchorCall('setRenderRate', 0);
      setStatus(strings().blocked, true);
      showSubtitle(chunk);
      anchorCall('startChunk', { text: chunk, lang: state.lang, rate: speechRate() });
      return;
    }
    state.neural.supported = false;
    state.neural.ready = false;
    state.chunkSpeaking = false;
    anchorCall('setRenderRate', 0);
    if (state.speechAvailable) {
      setStatus('Studio voice failed — using the device voice', true);
      speakChunkDevice(token);
    } else {
      state.silent = true;
      setStatus(strings().silent, true);
      showSubtitle(chunk);
      anchorCall('startChunk', { text: chunk, lang: state.lang, rate: speechRate() });
    }
  }
}

function speakChunkDevice(token, retryWithoutVoice = false) {
  if (token !== state.token || !state.storyActive) return;
  if (state.chunkIndex >= state.chunks.length) {
    finishActiveSpeech(token);
    return;
  }

  state.chunkSpeaking = false;
  anchorCall('setRenderRate', 0);
  const chunk = state.chunks[state.chunkIndex];
  const profile = speechProfile();
  // Show the caption as soon as the chunk is queued. Some engines start
  // speaking without firing `onstart`; the `onstart` handler below updates the
  // same text if it does fire.
  showSubtitle(chunk);
  const utterance = new SpeechSynthesisUtterance(chunk);
  utterance.lang = LANGS[state.lang]?.speechLang || state.lang;
  utterance.rate = speechRate();
  utterance.pitch = profile.pitch;
  utterance.volume = state.speechVolume;
  if (!retryWithoutVoice && state.voice) utterance.voice = state.voice;

  let started = false;
  clearTimeout(state.watchdog);
  state.watchdog = setTimeout(() => {
    if (token !== state.token || started || state.paused || !state.storyActive) return;
    // The engine never started: it is probably blocked by autoplay policy.
    state.silent = true;
    state.chunkSpeaking = false;
    setStatus(strings().blocked, true);
    try {
      window.speechSynthesis.cancel();
    } catch {
      /* ignore */
    }
    showSubtitle(chunk);
    anchorCall('startChunk', { text: chunk, lang: state.lang, rate: speechRate() });
  }, 6500);

  utterance.onstart = () => {
    if (token !== state.token) return;
    started = true;
    state.chunkSpeaking = true;
    clearTimeout(state.watchdog);
    showSubtitle(chunk);
    anchorCall('startChunk', { text: chunk, lang: state.lang, rate: speechRate() });
  };

  utterance.onboundary = (event) => {
    if (token !== state.token) return;
    if (typeof event.charIndex === 'number') {
      state.chunkChars = state.chunkIndex > 0
        ? state.chunks.slice(0, state.chunkIndex).join(' ').length
        : 0;
      anchorCall('syncChar', event.charIndex);
    }
  };

  utterance.onend = () => {
    if (token !== state.token) return;
    state.chunkSpeaking = false;
    anchorCall('finishChunk');
    state.chunkIndex += 1;
    state.chunkChars = state.chunks.slice(0, state.chunkIndex).join(' ').length;
    // A full beat between sentences stops engines from clipping the final
    // syllable. When a long sentence was split for reliability, use only a
    // tiny gap so the sentence still sounds continuous.
    const sentenceEnd = /[.!?…।॥。！？]["'”’)\]]*$/.test(chunk);
    const gap = sentenceEnd ? profile.pause : Math.min(45, profile.pause);
    clearTimeout(state.chunkTimer);
    state.chunkTimer = setTimeout(() => {
      if (token === state.token) speakChunkDevice(token);
    }, gap);
  };

  utterance.onerror = (event) => {
    if (token !== state.token) return;
    if (event.error === 'interrupted' || event.error === 'canceled') return;

    const retryable = ['synthesis-failed', 'voice-unavailable', 'network', 'audio-busy'].includes(event.error);
    if (retryable && !retryWithoutVoice && state.voice) {
      // A named voice can fail while the browser default still works.
      state.chunkSpeaking = false;
      anchorCall('finishChunk');
      clearTimeout(state.chunkTimer);
      state.chunkTimer = setTimeout(() => {
        if (token === state.token) speakChunkDevice(token, true);
      }, 140);
      return;
    }

    // A broken voice should not stop the channel; continue silently.
    state.silent = true;
    state.chunkSpeaking = false;
    setStatus(`${strings().blocked} (${event.error})`, true);
    showSubtitle(chunk);
    anchorCall('finishChunk');
    anchorCall('startChunk', { text: chunk, lang: state.lang, rate: speechRate() });
  };

  try {
    window.speechSynthesis.speak(utterance);
  } catch {
    state.silent = true;
    state.chunkSpeaking = false;
    showSubtitle(chunk);
    anchorCall('startChunk', { text: chunk, lang: state.lang, rate: speechRate() });
  }
}

function finishOverrideSpeech(token) {
  if (token !== state.token) return;
  state.storyActive = false;
  state.overrideSpeaking = false;
  state.overrideSpoken = true;
  state.chunkSpeaking = false;
  anchorCall('setRenderRate', 0);
  clearTimeout(state.watchdog);
  clearTimeout(state.chunkTimer);
  hideSubtitle();
  setDucking(false);
  anchorCall('finishChunk');
  if (els.progress) els.progress.style.width = '100%';
  // Once the read is done, give the topic's image or video its single enlarged
  // moment. Videos play once; photos hold for TOPIC_MEDIA_HOLD. When that
  // moment ends the rundown resumes automatically if Auto advance is on.
  scheduleTopicMediaAfterSpeech();
  scheduleOverrideReturn();
}

function finishActiveSpeech(token) {
  if (state.overrideSpeaking) finishOverrideSpeech(token);
  else finishStory(token);
}

function finishStory(token) {
  if (token !== state.token) return;
  // A live override owns the broadcast; never schedule an advance underneath it.
  if (feature('override') && state.breaking) return;
  state.storyActive = false;
  state.chunkSpeaking = false;
  anchorCall('setRenderRate', 0);
  clearTimeout(state.watchdog);
  clearTimeout(state.chunkTimer);
  hideSubtitle();
  setDucking(false);
  anchorCall('finishChunk');
  if (els.progress) els.progress.style.width = '100%';

  if (!state.autoAdvance) {
    state.paused = true;
    updatePlayButton();
    syncBgm();
    setStatus(strings().complete, true);
    return;
  }

  if (state.autoActions) playAction(nextLiveAction());
  setStatus(strings().nextIn);
  clearTimeout(state.advanceTimer);
  const story = state.stories[state.index];
  const hold = Number(story?._hold) || Number(state.storyHold) || 0;
  const delay = hold > 0
    ? Math.max(300, hold * 1000 - state.playElapsed)
    : 2400;
  state.advanceTimer = setTimeout(() => {
    if (token !== state.token) return;
    maybeShowSponsor(() => {
      if (token === state.token) nextStory();
    });
  }, delay);
}

function testVoice() {
  if (neuralActive()) {
    testNeuralVoice();
    return;
  }
  testVoiceDevice();
}

function testVoiceDevice() {
  if (!state.speechAvailable || !state.voice) {
    setStatus(strings().silent, true);
    return;
  }
  if (state.storyActive) {
    setStatus('Wait for the story to finish to test a voice.', true);
    return;
  }

  const profile = speechProfile();
  const phrase = profile.test || SPEECH_PROFILE_FALLBACK.test;
  const testId = ++state.testToken;
  // If the test runs in the gap before the next story, hold the advance until
  // the sample finishes instead of cutting it off halfway through.
  const advanceWasPending = Boolean(state.advanceTimer);
  if (advanceWasPending) {
    clearTimeout(state.advanceTimer);
    state.advanceTimer = null;
  }
  const finishTest = () => {
    if (testId !== state.testToken) return;
    hideSubtitle();
    setDucking(false);
    anchorCall('finishChunk');
    if (advanceWasPending && state.started) {
      state.advanceTimer = setTimeout(() => nextStory(), 500);
    }
  };

  try {
    window.speechSynthesis.cancel();
  } catch {
    /* ignore */
  }

  const utterance = new SpeechSynthesisUtterance(phrase);
  utterance.lang = LANGS[state.lang]?.speechLang || state.lang;
  utterance.voice = state.voice;
  utterance.rate = speechRate();
  utterance.pitch = profile.pitch;
  utterance.volume = state.speechVolume;
  utterance.onstart = () => {
    showSubtitle(phrase);
    anchorCall('startChunk', { text: phrase, lang: state.lang, rate: speechRate() });
  };
  utterance.onboundary = (event) => {
    if (typeof event.charIndex === 'number') anchorCall('syncChar', event.charIndex);
  };
  utterance.onend = finishTest;
  utterance.onerror = () => {
    finishTest();
    setStatus(strings().blocked, true);
  };

  try {
    window.speechSynthesis.speak(utterance);
    setDucking(true);
    setStatus(`Voice check: ${state.voice.name}`);
  } catch {
    setStatus(strings().blocked, true);
  }
}

async function testNeuralVoice() {
  if (state.storyActive) {
    setStatus('Wait for the story to finish to test a voice.', true);
    return;
  }

  const profile = speechProfile();
  const phrase = profile.test || SPEECH_PROFILE_FALLBACK.test;
  const testId = ++state.testToken;
  const advanceWasPending = Boolean(state.advanceTimer);
  if (advanceWasPending) {
    clearTimeout(state.advanceTimer);
    state.advanceTimer = null;
  }
  const finishTest = () => {
    if (testId !== state.testToken) return;
    hideSubtitle();
    setDucking(false);
    anchorCall('finishChunk');
    if (advanceWasPending && state.started) {
      state.advanceTimer = setTimeout(() => nextStory(), 500);
    }
  };

  let mod;
  try {
    mod = await neuralModule();
  } catch {
    state.neural.supported = false;
    state.neural.ready = false;
    if (state.speechAvailable) testVoiceDevice();
    else setStatus(strings().silent, true);
    return;
  }

  if (testId !== state.testToken) return;
  if (!mod.isSupported?.()) {
    state.neural.supported = false;
    state.neural.ready = false;
    if (state.speechAvailable) testVoiceDevice();
    else setStatus(strings().silent, true);
    return;
  }
  if (!state.neural.tier) {
    state.neural.tier = typeof mod.voiceTier === 'function' ? mod.voiceTier() : 'mobile';
  }

  stopNeuralAudio();
  setDucking(true);
  showSubtitle(phrase);
  setStatus(neuralProgress());
  let started = false;

  try {
    const result = await mod.speak(phrase, {
      lang: state.lang,
      voice: state.neuralVoice,
      rate: speechRate(),
      tier: state.neural.tier,
      onProgress: (info) => {
        state.neural.loaded = info.loaded || 0;
        state.neural.total = info.total || 0;
        setStatus(neuralProgress());
      },
      onReady: (engine) => {
        state.neural.ready = true;
        state.neural.fallback = Boolean(engine.fallback);
        if (engine.fallback) setStatus('Studio model unavailable — using the offline synth', true);
      },
      onStart: () => {
        started = true;
        showSubtitle(phrase);
        anchorCall('startChunk', { text: phrase, lang: state.lang, rate: speechRate() });
      },
    });
    if (testId !== state.testToken) return;
    if (started) finishTest();
    if (!result?.cancelled) {
      setStatus(`Voice check: ON Studio · ${neuralVoiceLabel()}`);
    }
  } catch (error) {
    if (testId !== state.testToken) return;
    finishTest();
    if (String(error?.message || '') === 'not-allowed') {
      state.neuralBlocked = true;
      setStatus(strings().blocked, true);
    } else {
      state.neural.supported = false;
      state.neural.ready = false;
      setStatus('Studio voice failed — using the device voice', true);
    }
  }
}

/* --------------------------------------------------------------------------
   Broadcasting
   -------------------------------------------------------------------------- */

function setPhotoSource(image) {
  if (!els.photoImage) return;
  if (!image) {
    els.photoImage.hidden = true;
    els.photoImage.removeAttribute('src');
    els.photo?.classList.remove('has-photo');
    return;
  }
  if (els.photoImage.getAttribute('src') !== image) {
    els.photoImage.hidden = true;
    els.photo?.classList.remove('has-photo');
    els.photoImage.onload = () => {
      els.photoImage.hidden = false;
      els.photo?.classList.add('has-photo');
    };
    els.photoImage.onerror = () => {
      els.photoImage.hidden = true;
      els.photo?.classList.remove('has-photo');
    };
    els.photoImage.src = image;
  }
  if (els.photoImage.complete && els.photoImage.naturalWidth > 0) {
    els.photoImage.hidden = false;
    els.photo?.classList.add('has-photo');
  }
}

function clearScreenVideo() {
  const video = els.screenVideo;
  if (!video) return;
  video.pause();
  video.hidden = true;
  video.onerror = null;
  video.removeAttribute('src');
  try {
    video.load();
  } catch {
    /* ignore */
  }
  els.wallScreen?.classList.remove('has-video');
}

function showScreenVideo(source) {
  if (!els.wallScreen || !els.screenVideo) return false;
  const video = els.screenVideo;
  // The wall-screen video is always muted and looping. Sound lives only in the
  // optional full-screen stage, so the anchor can keep talking over it.
  if (els.screenImage) {
    els.screenImage.hidden = true;
    els.screenImage.removeAttribute('src');
  }
  els.wallScreen.classList.remove('has-photo');
  video.hidden = false;
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  if (video.getAttribute('src') !== source) {
    video.src = source;
  }
  video.onerror = () => {
    // A broken video leaves the branded fallback on screen instead of a
    // black rectangle.
    clearScreenVideo();
  };
  const attempt = video.play();
  if (attempt && typeof attempt.catch === 'function') {
    attempt.catch(() => {
      /* autoplay may be blocked until the operator interacts */
    });
  }
  els.wallScreen.classList.add('has-video');
  return true;
}

function showScreenImage(image) {
  if (!els.wallScreen || !els.screenImage) return;
  if (!image) {
    // Images off, missing, or unsafe: the branded fallback stays on screen.
    els.wallScreen.classList.remove('has-photo');
    els.screenImage.hidden = true;
    els.screenImage.removeAttribute('src');
    return;
  }

  if (els.screenImage.getAttribute('src') !== image) {
    // Keep the branded fallback visible while the new photo loads. A failed
    // load simply leaves the fallback in place instead of showing a broken
    // image icon.
    els.screenImage.hidden = true;
    els.wallScreen.classList.remove('has-photo');
    els.screenImage.onload = () => {
      els.screenImage.hidden = false;
      els.wallScreen.classList.add('has-photo');
    };
    els.screenImage.onerror = () => {
      els.screenImage.hidden = true;
      els.wallScreen.classList.remove('has-photo');
    };
    els.screenImage.src = image;
    if (els.screenImage.complete && els.screenImage.naturalWidth > 0) {
      els.screenImage.hidden = false;
      els.wallScreen.classList.add('has-photo');
    }
  } else if (els.screenImage.complete && els.screenImage.naturalWidth > 0) {
    els.screenImage.hidden = false;
    els.wallScreen.classList.add('has-photo');
  }
}

function renderTopicScreen(data) {
  if (!els.wallScreen) return;
  els.wallScreen.classList.add('is-visible');

  const source = cleanText(data?.source) ||
    cleanText(state.stories[state.index]?.source) || 'ON Newsroom';
  if (els.screenSource) els.screenSource.textContent = source;
  if (els.screenIndex) els.screenIndex.textContent = 'ON';
  if (els.screenGlyph) els.screenGlyph.textContent = [...source][0] || 'O';

  // The Wall screen photos toggle also governs topic media, so the operator
  // can still hide the screen layer without clearing the desk.
  if (!state.images) {
    clearScreenVideo();
    showScreenImage('');
    return;
  }

  const video = safeMediaUrl(data?.video);
  if (video) {
    showScreenVideo(video);
    return;
  }
  clearScreenVideo();
  showScreenImage(safeMediaUrl(data?.image));
}

function renderStoryScreen(story, index) {
  if (!els.wallScreen) return;
  els.wallScreen.classList.add('is-visible');

  const image = state.images ? safeUrl(story?.image) : '';
  setPhotoSource(image);

  const source = cleanText(story?.source) || 'ON Newsroom';
  if (els.screenSource) els.screenSource.textContent = source;
  if (els.screenIndex) {
    els.screenIndex.textContent = String((index + 1) % 100).padStart(2, '0');
  }
  if (els.screenGlyph) {
    els.screenGlyph.textContent = [...source][0] || 'O';
  }

  clearScreenVideo();
  showScreenImage(image);
}

function renderStory(story, index) {
  // A live override owns the graphics until the operator clears it.
  if (feature('override') && state.breaking) {
    applyOverride();
    return;
  }
  const total = state.stories.length;
  if (els.source) els.source.textContent = cleanText(story.source) || 'ON Newsroom';
  if (els.headline) els.headline.textContent = cleanText(story.title);
  if (els.summary) els.summary.textContent = cleanText(story.description).slice(0, 260);
  if (els.tag) els.tag.textContent = templateTag();
  if (els.index) els.index.textContent = String((index + 1) % 100).padStart(2, '0');
  if (els.progress) els.progress.style.width = '0%';
  if (els.lowerThird) els.lowerThird.classList.add('is-visible');
  renderStoryScreen(story, index);

  const nextStory = state.stories[(index + 1) % total];
  if (els.next && els.nextTitle) {
    if (total > 1 && nextStory) {
      els.nextTitle.textContent = cleanText(nextStory.title);
      els.next.classList.add('is-visible');
    } else {
      els.next.classList.remove('is-visible');
    }
  }
  if (els.live) els.live.classList.add('is-live');
  if (state.arranging) scheduleEditorFrames();
}

function showStory(index) {
  if (!state.stories.length) return;
  if (feature('override') && state.breaking) {
    applyOverride();
    return;
  }
  state.resumeAdvance = false;
  syncBgm();
  state.index = ((index % state.stories.length) + state.stories.length) % state.stories.length;
  const story = state.stories[state.index];
  renderStory(story, state.index);
  if (feature('rundown')) renderRundown();
  // The transition action fires when the previous story finishes, so do not
  // fire a second pose here; the anchor's own speech gestures take over once
  // this story starts reading.
  startSpeech(story);
}

async function nextStory() {
  clearTimeout(state.advanceTimer);
  if (feature('override') && state.breaking) return;
  if (!state.stories.length) return;
  const next = state.index + 1;
  if (next < state.stories.length) {
    showStory(next);
    return;
  }
  if (!state.autoAdvance) {
    state.paused = true;
    updatePlayButton();
    return;
  }
  // The loaded cycle is finished. Pick up the newest list before wrapping.
  const outcome = await refreshCycle();
  if (outcome !== 'failed') return;
  // No usable update: keep the current stories and start the loop again.
  if (!state.stories.length) return;
  showStory(0);
}

function skipStory() {
  if (!state.started) return;
  // Next story does not apply while an override owns the broadcast; clearing
  // the override is the explicit way to return to the rundown.
  if (feature('override') && state.breaking) return;
  state.paused = false;
  updatePlayButton();
  clearTimeout(state.sponsorTimer);
  state.sponsorTimer = null;
  setSponsorVisible(false);
  cancelSpeech();
  nextStory();
}

async function beginBroadcast() {
  if (state.started) {
    // A start click can land while the page is still loading. Never leave the
    // curtain blocking an already-running broadcast.
    els.start?.classList.add('is-hidden');
    return;
  }
  state.started = true;
  state.paused = false;
  state.liveActionIndex = 0;
  syncBgm();
  els.start?.classList.add('is-hidden');
  // Keep the pointer out of the capture until the operator explicitly clicks
  // the studio to open the panel.
  document.body.classList.add('is-idle');
  updatePlayButton();

  await Promise.race([
    state.anchorPromise || Promise.resolve(null),
    new Promise((resolve) => setTimeout(resolve, 1800)),
  ]);

  if (!state.stories.length) {
    // If the first load is still running, join it instead of racing a second
    // fetch that could fail and send the curtain back up.
    const pending = state.bootLoad;
    const ok = pending ? await pending : await loadNews();
    if (!ok) {
      state.started = false;
      els.start?.classList.remove('is-hidden');
      return;
    }
  }

  await refreshVoices();
  state.neuralBlocked = false;
  applyChrome();

  if (!state.voices.length && state.speechAvailable) {
    // Some browsers fill the voice list late; try once more after the first tap.
    setTimeout(async () => {
      if (state.silent) await refreshVoices();
    }, 1800);
  }

  if (state.autoActions) playAction('walkIn');
  if (!state.paused) setStatus(state.silent ? strings().silent : strings().loading);
  setTimeout(() => {
    if (!state.started) return;
    // A restored `obreak=1` link opens straight into the override, so read that
    // instead of starting the first story underneath the banner.
    if (feature('override') && state.breaking) {
      if (!state.paused) speakOverride();
      return;
    }
    if (state.paused) {
      // Paused before the opening beat elapsed: stage the first story without
      // speaking it. Play resumes from the top of this staged story.
      const story = state.stories[0];
      if (!story) return;
      state.resumeAdvance = false;
      state.index = 0;
      renderStory(story, 0);
      if (feature('rundown')) renderRundown();
      prepareStorySpeech(story);
      return;
    }
    showStory(0);
  }, 1100);
}

function togglePause() {
  if (!state.started) {
    beginBroadcast();
    return;
  }
  state.paused = !state.paused;
  // The enlarged media stage has its own transport: Pause/Play freezes the
  // video (with its optional soundtrack) or holds the photo timer instead of
  // cancelling speech that has already finished.
  if (state.videoStageActive) {
    if (state.mediaStageMode === 'video' && els.videoStagePlayer) {
      if (state.paused) {
        els.videoStagePlayer.pause();
        setStatus('Video paused');
      } else {
        const attempt = els.videoStagePlayer.play();
        if (attempt && typeof attempt.catch === 'function') attempt.catch(() => {});
        setStatus('Video playing');
      }
    } else if (state.mediaStageMode === 'image') {
      if (state.paused) {
        const elapsed = state.mediaStageStartedAt ? Date.now() - state.mediaStageStartedAt : 0;
        state.mediaStageRemaining = Math.max(0, state.mediaStageRemaining - elapsed);
        state.mediaStageStartedAt = 0;
        clearMediaStageTimer();
        setStatus('Photo paused');
      } else {
        scheduleMediaStageHide(state.mediaStageRemaining || TOPIC_MEDIA_HOLD);
        setStatus('Photo on screen');
      }
    }
    updatePlayButton();
    syncBgm();
    return;
  }
  if (state.paused) {
    if (state.advanceTimer) {
      clearTimeout(state.advanceTimer);
      state.advanceTimer = null;
      state.resumeAdvance = true;
    }
    // Bump the story token even when there is no device voice: the studio
    // worker may be loading the model or rendering the first sentence, and an
    // in-flight callback must never start audio while the channel is paused.
    if (state.storyActive) state.token += 1;
    state.testToken += 1;
    state.chunkSpeaking = false;
    clearTimeout(state.watchdog);
    clearTimeout(state.chunkTimer);
    if (state.speechAvailable) {
      // speechSynthesis.pause() is unreliable: on several engines it keeps
      // speaking or refuses to resume. Hard-cancel instead and re-speak the
      // current chunk when the operator presses Play.
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* ignore */
      }
    }
    // The studio worker keeps its model warm; cancelling just stops the
    // current sentence so resume can re-speak it.
    stopNeuralAudio();
    anchorCall('setRenderRate', 0);
    hideSubtitle();
    setDucking(false);
    anchorCall('pause');
    setStatus('Paused');
  } else {
    state.chunkSpeaking = false;
    if (state.resumeAdvance) {
      state.resumeAdvance = false;
      state.advanceTimer = setTimeout(() => nextStory(), 500);
    }
    if (state.neuralBlocked) {
      // The first attempt hit the autoplay gate. This click is the gesture the
      // AudioContext needs, so re-speak the interrupted sentence now.
      state.neuralBlocked = false;
      state.silent = false;
      setDucking(true);
      speakChunk(++state.token);
    } else if (!state.silent && state.storyActive) {
      // Resume at the start of the interrupted chunk. The chunk index is
      // preserved while paused, so no sentence is skipped or repeated. If the
      // last chunk had already ended, speakChunk() finishes the story.
      setDucking(true);
      speakChunk(++state.token);
    } else if (feature('override') && state.breaking && !state.overrideSpoken) {
      // The override was pushed while paused, or is still waiting to be read.
      speakOverride();
    } else if (feature('override') && state.breaking && !state.mediaPresentedTopicId) {
      // The speech finished while paused, so its enlarged media moment waits
      // for Play instead of appearing behind a paused broadcast.
      presentTopicMediaAfterSpeech();
    }
    // A return that was pending when the channel paused resumes now (unless a
    // media moment is still on screen, in which case its own close drives it).
    if (state.overrideReturnPending) maybeResumeAfterOverride();
    anchorCall('resume');
    setStatus('Playing');
  }
  updatePlayButton();
  syncBgm();
}

function updatePlayButton() {
  if (!els.ctrlPlay) return;
  els.ctrlPlay.textContent = state.paused ? 'Play' : 'Pause';
}

// The progress bar estimates speech time only while audio is actually
// running. Model loading, first-sentence synthesis and the gap before the next
// chunk are excluded so a slow CPU never reaches 100% (or trips the hard stop)
// before the voice has started.
function updateProgress() {
  if (!state.started || state.paused || !state.storyActive) return;
  if (!state.silent && !state.chunkSpeaking) return;
  state.playElapsed += 200;
  const ratio = clamp(state.playElapsed / state.storyDuration, 0, 1);
  if (els.progress) els.progress.style.width = `${(ratio * 100).toFixed(1)}%`;

  // Silent channels have no `onend`, so the estimate ends the story.
  if (state.silent && ratio >= 1) {
    finishActiveSpeech(state.token);
    return;
  }
  // Hard stop if the speech engine never reports the end.
  if (!state.silent && state.playElapsed > state.storyDuration * 1.8 + 8000) {
    finishActiveSpeech(state.token);
  }
}

/* --------------------------------------------------------------------------
   Language switching
   -------------------------------------------------------------------------- */

async function switchLanguage(lang) {
  if (!LANGS[lang] || lang === state.lang) return;
  state.lang = lang;
  state.index = -1;
  state.stories = [];
  state.storyActive = false;
  state.paused = false;
  state.resumeAdvance = false;
  cancelSpeech();
  anchorCall('stop');
  anchorCall('setLanguage', lang);
  state.voice = null;
  state.silent = false;
  state.neural.loaded = 0;
  state.neural.total = 0;
  state.neural.ready = false;
  state.neuralBlocked = false;
  applyChrome();
  syncUrl();
  updatePlayButton();

  // Resolve the new channel's voice immediately. News fetching can be slow or
  // fail, and the operator should still be able to check the voice meanwhile.
  await refreshVoices();
  applyChrome();

  // Keep a live override on air and read it with the new channel's voice.
  if (feature('override') && state.breaking) {
    state.overrideSpoken = false;
    speakOverride();
  }

  const ok = await loadNews();
  if (!ok) {
    if (state.started) setStatus(strings().empty, true);
    return;
  }
  if (state.started) {
    if (state.autoActions) playAction('walkIn');
    setTimeout(() => {
      if (state.started && state.lang === lang) showStory(0);
    }, 900);
  } else if (els.headline && state.stories[0]) {
    els.headline.textContent = cleanText(state.stories[0].title);
    els.summary.textContent = cleanText(state.stories[0].description).slice(0, 260);
    els.lowerThird.classList.add('is-visible');
  }
}

/* --------------------------------------------------------------------------
   Operator controls
   -------------------------------------------------------------------------- */

function populateVoiceControl() {
  if (!els.ctrlVoice) return;
  const voices = voicesForLanguage(state.lang);
  const neural = state.engine !== 'system' && state.neural.supported !== false;
  els.ctrlVoice.textContent = '';
  els.ctrlVoice.disabled = false;

  // The studio voice is offered first because it is the default; the device
  // voices stay one selection away as a per-show fallback.
  if (neural) {
    for (const [value, label] of [['neural:female', 'Female'], ['neural:male', 'Male']]) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = `ON Studio · ${label}`;
      els.ctrlVoice.append(option);
    }
  }

  if (state.speechAvailable) {
    for (const voice of voices) {
      const option = document.createElement('option');
      option.value = voice.voiceURI;
      option.textContent = `${neural ? 'Device · ' : ''}${voice.name} — ${voice.lang}`;
      els.ctrlVoice.append(option);
    }
  }

  if (!els.ctrlVoice.options.length) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = state.speechAvailable ? 'No voice for this language' : 'Speech unavailable';
    els.ctrlVoice.append(option);
    els.ctrlVoice.disabled = true;
    els.ctrlVoice.title = '';
    return;
  }

  if (neural) {
    els.ctrlVoice.value = state.neuralVoice === 'male' ? 'neural:male' : 'neural:female';
    els.ctrlVoice.title = `ON Studio voice · ${neuralVoiceLabel()} (${neuralSizeMb()} MB first use)`;
    return;
  }

  const selected = voices.find((voice) => voice.voiceURI === state.voice?.voiceURI) || voices[0];
  if (selected) {
    els.ctrlVoice.value = selected.voiceURI;
    els.ctrlVoice.title = `${selected.name} (${selected.lang})`;
  }
}

function syncPaceControl() {
  if (!els.ctrlPace) return;
  const values = [...PACE_OPTIONS];
  if (!values.some((value) => Math.abs(value - state.rate) < 0.001)) values.push(state.rate);
  values.sort((a, b) => a - b);

  const labels = { 0.8: 'Calm', 0.9: 'Clear', 1: 'Normal', 1.1: 'Brisk', 1.2: 'Fast', 1.3: 'Very fast' };
  els.ctrlPace.textContent = '';
  for (const value of values) {
    const option = document.createElement('option');
    option.value = String(value);
    const name = labels[value] || 'Custom';
    option.textContent = `${name} · ${value.toFixed(2).replace(/0$/, '')}×`;
    els.ctrlPace.append(option);
  }
  els.ctrlPace.value = String(state.rate);
}

const ACTION_LABELS = [
  ['walk', 'Walk'],
  ['run', 'Run'],
  ['wave', 'Wave'],
  ['waveLeft', 'Wave left'],
  ['point', 'Point'],
  ['pointLeft', 'Point left'],
  ['present', 'Present'],
  ['weigh', 'Weigh'],
  ['explain', 'Explain'],
  ['chop', 'Chop'],
  ['sporty', 'Sporty'],
  ['stretch', 'Stretch'],
  ['walkIn', 'Walk in'],
  ['walkOut', 'Walk out'],
  ['runIn', 'Run in'],
  ['runOut', 'Run out'],
];

function buildControls() {
  if (els.ctrlLang) {
    els.ctrlLang.innerHTML = '';
    for (const code of ORDER) {
      const option = document.createElement('option');
      option.value = code;
      option.textContent = LANGS[code].nativeLabel;
      els.ctrlLang.append(option);
    }
    els.ctrlLang.value = state.lang;
  }

  if (els.ctrlActions) {
    els.ctrlActions.innerHTML = '';
    for (const [name, label] of ACTION_LABELS) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'ctrl-btn';
      button.dataset.action = name;
      button.textContent = label;
      button.addEventListener('click', () => {
        playAction(name);
        setStatus(`Action: ${label}`);
      });
      els.ctrlActions.append(button);
    }
  }

  els.ctrlLang?.addEventListener('change', (event) => switchLanguage(event.target.value));
  els.ctrlShot?.addEventListener('change', (event) => {
    state.shot = event.target.value;
    document.body.dataset.shot = state.shot;
    anchorCall('setShot', state.shot);
    syncUrl();
  });
  els.ctrlScene?.addEventListener('change', (event) => {
    state.scene = pick(event.target.value, SCENES, 'newsroom');
    applyChrome();
    syncUrl();
    setStatus(`Scene: ${SCENE_LABELS[state.scene] || state.scene}`);
  });

  populateVoiceControl();
  syncPaceControl();

  els.ctrlVoice?.addEventListener('change', (event) => {
    const value = String(event.target.value || '');

    if (value.startsWith('neural:')) {
      state.neuralVoice = value.endsWith('male') ? 'male' : 'female';
      state.engine = 'ninada';
      state.silent = false;
      state.neuralBlocked = false;
      saveNeuralVoicePref();
      setStatus(`Voice: ON Studio · ${neuralVoiceLabel()}`);
      populateVoiceControl();
      syncUrl();
      // Restart the read so the operator hears the chosen voice now instead of
      // waiting for the whole story to finish.
      if (state.storyActive && state.started && !state.paused) {
        if (feature('override') && state.breaking) speakOverride();
        else showStory(state.index);
      }
      return;
    }

    const voice = state.voices.find((item) => item.voiceURI === value);
    if (!voice) return;
    state.engine = 'system';
    state.voice = voice;
    state.silent = false;
    state.neuralBlocked = false;
    state.voiceByLang[state.lang] = voice.voiceURI;
    saveVoicePrefs();
    setStatus(`Voice: ${voice.name}`);
    syncUrl();
    // Restart the current story so the operator hears the chosen voice now
    // instead of waiting for the whole story to finish.
    if (state.storyActive && state.started && !state.paused) {
      if (feature('override') && state.breaking) speakOverride();
      else showStory(state.index);
    }
  });

  els.ctrlPace?.addEventListener('change', (event) => {
    state.rate = clamp(Number(event.target.value) || 1, 0.6, 1.6);
    syncUrl();
    setStatus(`Pace: ${event.target.value}×`);
  });

  els.ctrlSpeechVolume?.addEventListener('input', (event) => {
    state.speechVolume = clamp(Number(event.target.value), 0, 1);
    applyAudioLevels();
    syncUrl();
  });
  els.ctrlSpeechVolume?.addEventListener('change', () => {
    setStatus(`Speech volume: ${Math.round(state.speechVolume * 100)}%`);
  });
  els.ctrlMusicVolume?.addEventListener('input', (event) => {
    state.musicVolume = clamp(Number(event.target.value), 0, 1);
    applyAudioLevels();
    syncUrl();
  });
  els.ctrlMusicVolume?.addEventListener('change', () => {
    setStatus(`Music volume: ${Math.round(state.musicVolume * 100)}%`);
  });
  els.ctrlMusic?.addEventListener('change', (event) => {
    state.music = event.target.checked;
    syncBgm();
    syncUrl();
    setStatus(state.music ? 'Background music on' : 'Background music off');
  });

  els.ctrlTestVoice?.addEventListener('click', testVoice);

  // Optional feature toggles. Each one writes its flag to the URL and applies
  // immediately without interrupting the broadcast.
  for (const [id, key] of [
    ['featStream', 'stream'], ['featDuck', 'duck'],
    ['featBrand', 'brand'], ['featRundown', 'rundown'], ['featTemplates', 'templates'],
    ['featPhoto', 'photo'], ['featQr', 'qr'], ['featSponsor', 'sponsor'],
    ['featOffline', 'offline'], ['featSubstyle', 'substyle'], ['featLooks', 'looks'],
  ]) {
    els[id]?.addEventListener('change', (event) => setFeature(key, event.target.checked));
  }

  // Operator panel tabs. Broadcast and Voice & audio are separate so the
  // language and voice controls are visible immediately, not buried in the
  // long Studio column.
  els.ctrlTabBroadcast?.addEventListener('click', () => setControlTab('broadcast'));
  els.ctrlTabVoice?.addEventListener('click', () => setControlTab('voice'));
  els.ctrlTabStudio?.addEventListener('click', () => setControlTab('studio'));
  els.ctrlTabOverride?.addEventListener('click', () => setControlTab('override'));
  els.ctrlAddTopic?.addEventListener('click', addTopic);
  els.ctrlPrevTopic?.addEventListener('click', () => stepTopic(-1));
  els.ctrlNextTopic?.addEventListener('click', () => stepTopic(1));
  els.ctrlClearTopicOverride?.addEventListener('click', () => setBreaking(false));
  els.videoStageClose?.addEventListener('click', closeMediaStage);
  els.videoStage?.addEventListener('pointermove', showVideoBar);
  els.videoStage?.addEventListener('pointerdown', showVideoBar);
  // Flush any debounced desk save before the tab closes or reloads.
  window.addEventListener('beforeunload', () => {
    clearTimeout(state.topicSaveTimer);
    persistTopics();
  });

  els.ctrlTickerSpeed?.addEventListener('input', (event) => {
    state.tickerSpeed = clamp(Number(event.target.value) || DEFAULT_TICKER_SPEED, 30, 220);
    if (els.ctrlTickerSpeedValue) els.ctrlTickerSpeedValue.textContent = `${Math.round(state.tickerSpeed)} px/s`;
    if (feature('rundown')) buildTicker();
  });
  els.ctrlTickerSpeed?.addEventListener('change', () => syncUrl());
  els.ctrlStoryHold?.addEventListener('change', (event) => {
    state.storyHold = clamp(Number(event.target.value) || 0, 0, 600);
    syncFeatureControls();
    syncUrl();
    setStatus(state.storyHold ? `Story hold: ${state.storyHold}s` : 'Story hold: speech length');
  });

  const bindFeatureText = (element, key, apply, max = 220) => {
    const update = (event) => {
      state[key] = String(event.target.value).replace(/\s+/g, ' ').slice(0, max);
      apply?.();
      syncUrl();
    };
    element?.addEventListener('input', update);
    element?.addEventListener('change', update);
  };

  bindFeatureText(els.ctrlBrandName, 'brandName', applyBrand, 40);
  bindFeatureText(els.ctrlBrandTag, 'brandTag', applyBrand, 80);
  bindFeatureText(els.ctrlWatermarkText, 'watermarkText', applyBrand, 60);
  els.ctrlAccent?.addEventListener('input', (event) => {
    const value = String(event.target.value).trim().toLowerCase();
    if (/^#[0-9a-f]{6}$/.test(value)) {
      clearLookOverride();
      state.brandAccent = value;
      applyBrand();
      syncUrl();
    }
  });
  els.ctrlAccent?.addEventListener('change', () => {
    const value = String(els.ctrlAccent.value).trim().toLowerCase();
    clearLookOverride();
    if (!/^#[0-9a-f]{6}$/.test(value)) {
      state.brandAccent = '';
      els.ctrlAccent.value = '';
    }
    applyBrand();
    syncUrl();
  });
  els.ctrlLogo?.addEventListener('change', (event) => {
    state.brandLogo = safeUrl(event.target.value.trim());
    if (!state.brandLogo && event.target.value.trim()) {
      setStatus('Logo URL must start with http:// or https://', true);
    }
    applyBrand();
    syncUrl();
  });

  els.ctrlTemplate?.addEventListener('change', (event) => {
    clearLookOverride();
    state.template = pick(event.target.value, ['standard', 'breaking', 'quote', 'market', 'sponsor', 'minimal'], 'standard');
    applyTemplates();
    if (els.tag) els.tag.textContent = templateTag();
    syncUrl();
    setStatus(`Lower-third template: ${state.template}`);
  });
  els.ctrlSubtitleStyle?.addEventListener('change', (event) => {
    clearLookOverride();
    state.subtitleStyle = pick(event.target.value, ['solid', 'soft', 'glass', 'bold', 'minimal'], 'solid');
    applySubtitleStyle();
    syncUrl();
    setStatus(`Subtitle style: ${state.subtitleStyle}`);
  });

  bindFeatureText(els.ctrlQrText, 'qrText', applySocial, 80);
  bindFeatureText(els.ctrlQrNote, 'qrNote', applySocial, 120);
  els.ctrlQrImage?.addEventListener('change', (event) => {
    state.qrImage = safeUrl(event.target.value.trim());
    applySocial();
    syncUrl();
  });

  bindFeatureText(els.ctrlSponsorText, 'sponsorText', fillSponsorCard, 120);
  els.ctrlSponsorImage?.addEventListener('change', (event) => {
    state.sponsorImage = safeUrl(event.target.value.trim());
    fillSponsorCard();
    syncUrl();
  });
  els.ctrlSponsorEvery?.addEventListener('change', (event) => {
    state.sponsorEvery = clamp(Math.round(Number(event.target.value) || 3), 1, 20);
    syncFeatureControls();
    syncUrl();
  });
  els.ctrlSponsorDuration?.addEventListener('change', (event) => {
    state.sponsorDuration = clamp(Math.round(Number(event.target.value) || 6), 2, 30);
    syncFeatureControls();
    syncUrl();
  });
  els.ctrlPreviewSponsor?.addEventListener('click', previewSponsor);

  bindFeatureText(els.ctrlOfflineTitle, 'offlineTitle', applyOfflineCard, 120);
  bindFeatureText(els.ctrlOfflineText, 'offlineText', applyOfflineCard, 200);
  els.ctrlPreviewOffline?.addEventListener('click', previewOffline);

  els.ctrlLook?.addEventListener('change', (event) => {
    if (!feature('looks')) {
      setStatus('Enable Look presets first', true);
      syncFeatureControls();
      return;
    }
    applyLook(event.target.value);
  });


  for (const [element, key] of [
    [els.ctrlModelSize, 'modelSize'],
    [els.ctrlModelAlign, 'modelAlign'],
    [els.ctrlModelLevel, 'modelLevel'],
    [els.ctrlCardSize, 'cardSize'],
    [els.ctrlCardAlign, 'cardAlign'],
    [els.ctrlCardLevel, 'cardLevel'],
  ]) {
    element?.addEventListener('change', (event) => {
      state[key] = event.target.value;
      applyLayout();
      syncUrl();
    });
  }
  els.ctrlAnchorModel?.addEventListener('change', (event) => setAnchorModel(event.target.value));
  els.ctrlAuto?.addEventListener('change', (event) => {
    state.autoActions = event.target.checked;
    anchorCall('setAutoActions', state.autoActions);
  });
  els.ctrlGreen?.addEventListener('change', (event) => {
    setGreenScreen(event.target.checked);
  });
  els.ctrlAutoAdvance?.addEventListener('change', (event) => {
    state.autoAdvance = event.target.checked;
    if (!state.autoAdvance) cancelOverrideReturn();
  });
  els.ctrlImages?.addEventListener('change', (event) => {
    state.images = event.target.checked;
    syncUrl();
    // A live override owns the wall screen, so re-apply its media instead of
    // painting the underlying story photo over the topic.
    if (feature('override') && state.breaking) {
      applyOverride();
    } else {
      const story = state.stories[state.index] || state.stories[0];
      if (story) renderStoryScreen(story, Math.max(state.index, 0));
    }
    setStatus(state.images ? 'Wall screen photos on' : 'Wall screen photos off');
  });
  els.ctrlAnchor?.addEventListener('change', (event) => setAnchorVisible(event.target.checked));
  els.ctrlCards?.addEventListener('change', (event) => setCardsVisible(event.target.checked));
  els.ctrlScreen?.addEventListener('change', (event) => setScreenVisible(event.target.checked));
  els.ctrlPlay?.addEventListener('click', togglePause);
  els.ctrlSkip?.addEventListener('click', skipStory);
  els.ctrlHide?.addEventListener('click', hideControls);
  els.ctrlClose?.addEventListener('click', hideControls);
  els.ctrlResetLayout?.addEventListener('click', resetLayout);
  for (const button of els.ctrlPresets) {
    button.addEventListener('click', () => applyPreset(button.dataset.preset));
  }

  // Arrange mode controls.
  els.ctrlArrange?.addEventListener('click', () => setArrangeMode(true));
  els.ctrlResetPlacement?.addEventListener('click', () => resetPlacement());
  els.ctrlCopyLink?.addEventListener('click', copyStudioLink);
  els.layoutDone?.addEventListener('click', () => setArrangeMode(false));
  els.layoutResetPlacement?.addEventListener('click', () => resetPlacement());
  els.layoutCopyLink?.addEventListener('click', copyStudioLink);
  els.layoutGuides?.addEventListener('click', toggleGuides);
  els.layoutTargetSelect?.addEventListener('change', (event) => {
    setArrangeTarget(event.target.value);
    // Return focus to the stage so arrow keys nudge the selected frame
    // instead of changing the native select value.
    event.target.blur();
  });
  for (const frame of els.layoutFrames) {
    frame.addEventListener('pointerdown', beginArrangeDrag);
  }
  for (const handle of document.querySelectorAll('.layout-handle')) {
    handle.addEventListener('pointerdown', beginArrangeResize);
  }
  document.addEventListener('pointermove', onArrangePointerMove);
  document.addEventListener('pointerup', endArrangeDrag);
  document.addEventListener('pointercancel', endArrangeDrag);
  // If the window loses focus mid-drag, release the editor state cleanly.
  window.addEventListener('blur', () => endArrangeDrag(null));

  els.startBtn?.addEventListener('click', beginBroadcast);
  syncFeatureControls();
}

function showControls() {
  if (state.arranging || state.bare || !state.allowControls || !els.controls) return;
  els.controls.hidden = false;
  // Force a reflow so the open transition still runs after `hidden` changes.
  void els.controls.offsetWidth;
  els.controls.classList.add('is-open');
  document.body.classList.add('is-controls-open');
  document.body.classList.remove('is-idle');
}

function hideControls() {
  if (!els.controls) return;
  els.controls.classList.remove('is-open');
  document.body.classList.remove('is-controls-open');
  setTimeout(() => {
    if (!els.controls.classList.contains('is-open')) els.controls.hidden = true;
  }, 240);
  if (state.started && !state.arranging) document.body.classList.add('is-idle');
}

/* --------------------------------------------------------------------------
   Startup
   -------------------------------------------------------------------------- */

function bindEvents() {
  // The operator panel is deliberately click-only. Mouse movement over the
  // studio is part of the broadcast and must never reveal chrome on stream.
  document.addEventListener('click', (event) => {
    // An autoplay-started broadcast may have had its music blocked; use the
    // first operator click as the gesture that lets it play.
    if (state.started && state.music && !state.paused && els.bgm?.paused) syncBgm();
    const clicked = event.target instanceof Element ? event.target : null;
    if (state.neuralBlocked && state.started && !state.paused && !clicked?.closest('#ctrlPlay')) {
      // The studio voice hit the autoplay gate. This click is the gesture its
      // AudioContext needs, so re-speak the interrupted sentence now.
      state.neuralBlocked = false;
      state.silent = false;
      setDucking(true);
      speakChunk(++state.token);
    }
    // Arrange mode owns the stage; a click on a frame must never toggle the
    // operator panel back open.
    if (state.arranging) return;
    if (!state.started || state.bare || !state.allowControls || !els.controls) return;
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    // Clicks inside the panel, on the start curtain, or on any interactive
    // element keep their own behaviour and must not toggle the panel.
    if (target.closest('#studioControls, #studioVideoStage, #studioStart, a, button, select, input, textarea, label')) {
      return;
    }
    if (els.controls.classList.contains('is-open')) hideControls();
    // Stream mode is capture-safe: a stray stage click never opens the panel,
    // but the C shortcut and an already-open panel still work normally.
    else if (!feature('stream')) showControls();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && state.videoStageActive) {
      event.preventDefault();
      closeMediaStage();
      return;
    }
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
    // Arrow keys and Escape belong to Arrange mode while it is open. This also
    // stops ArrowRight from skipping a story during an editing session.
    if (nudgeArrange(event)) return;
    const key = event.key.toLowerCase();
    if (key === ' ') {
      event.preventDefault();
      togglePause();
    } else if (key === 'g') {
      setGreenScreen(!state.green);
    } else if (key === 'a') {
      setAnchorVisible(!state.showAnchor);
    } else if (key === 't') {
      setCardsVisible(!state.showCards);
    } else if (key === 's') {
      setScreenVisible(!state.showScreen);
    } else if (key === 'm') {
      state.music = !state.music;
      if (els.ctrlMusic) els.ctrlMusic.checked = state.music;
      syncBgm();
      syncUrl();
      setStatus(state.music ? 'Background music on' : 'Background music off');
    } else if (key === 'h') {
      hideControls();
    } else if (key === 'c') {
      showControls();
    } else if (key === 'n' || key === 'arrowright') {
      skipStory();
    } else if (/^[1-8]$/.test(key)) {
      const code = ORDER[Number(key) - 1];
      if (code) switchLanguage(code);
    }
  });
  window.addEventListener('resize', () => {
    if (state.index >= 0) updateProgress();
    if (state.arranging) scheduleEditorFrames();
  });
}

async function init() {
  applyChrome();
  updateClock();
  setInterval(updateClock, 1000);
  buildControls();
  bindEvents();
  // Restore the desk before the URL is normalised so `otopic` survives a
  // reload and a restored `obreak=1` link reopens the right card. Blob media
  // is rehydrated from IndexedDB before the first paint of the override.
  if (state.activeTopicId && !topicById(state.activeTopicId)) state.activeTopicId = '';
  if (feature('override') && state.breaking && !activeTopic() &&
      state.overrideTopics.length) {
    state.activeTopicId = state.overrideTopics[0].id;
  }
  renderOverrideTopics();
  await hydrateTopicMedia();
  syncUrl();
  if (feature('looks') && state.look !== 'none' && LOOK_PRESETS[state.look]) {
    applyLook(state.look);
  }

  if (els.headline) els.headline.textContent = strings().loading;

  // Resolve the studio engine before the voice list so the picker can offer
  // its female/male voices on the very first paint.
  await initNeural();

  state.anchorPromise = mountAnchor();
  // Resolve the voice list alongside the news request. The picker should be
  // ready even when the feed is slow or offline, and waiting for a missing
  // voice must not delay the first headline.
  const voicesReady = refreshVoices();
  state.bootLoad = loadNews();
  const loaded = await state.bootLoad;
  state.bootLoad = null;
  await voicesReady;
  applyChrome();

  if (loaded && state.stories[0] && !state.started) {
    // Preview the first headline behind the start curtain.
    renderStory(state.stories[0], 0);
  }

  state.progressTimer = setInterval(updateProgress, 200);

  if (params.get('autoplay') === '1' || feature('stream')) {
    beginBroadcast();
  } else if (!state.started) {
    // If the operator already pressed Go live while the first load was in
    // flight, do not bring the curtain back.
    els.start?.classList.remove('is-hidden');
  }
}

init();
