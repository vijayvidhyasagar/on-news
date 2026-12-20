# ON · Open News Network

ON (Open News Network) is a multilingual, listen-first news site. It pulls live headlines from multiple RSS feeds across eight Indian-language channels, then reads the briefing aloud in the browser with the Web Speech API. Every language is deliberately kept as a separate channel with its own feeds, voice, reading queue, and interface copy. Channel names keep the language in its own script (for example `ON தமிழ்`, `ON English`, `ON हिन्दी`).

![ON](assets/favicon.svg)

> **Building or maintaining ON?** Read **[DEVELOPMENT.md](DEVELOPMENT.md)** for the development history, checkpoints, architecture, decisions, testing playbook, and AI handoff guide.

> **Deploying ON?** Read **[DEPLOYMENT.md](DEPLOYMENT.md)** for GitHub Pages setup, custom domains, snapshot automation, launch checks, and troubleshooting.

> **Naming:** ON stands for **Open News Network**. The visible brand, channel labels, and internal identifiers all use the ON namespace — `on.lang`, `on.theme`, `on.player.preferences.v1`, `on-studio-voices`, `on.anchor.autostart`, `ON_LANGUAGES`, `ON_LANGUAGE_ORDER`, `window.__onAnchor`, `ONHandler`, and the `on-*` tooling names.

## What is included

- **Live RSS aggregation** for Tamil, English, Hindi, Telugu, Malayalam, Kannada, Bengali, and Marathi, fetched server-side and normalised into one JSON briefing per language.
- **Eight language channels** with independent reading queues, voice settings, and fully translated UI copy. Channels are labelled `ON` plus the language in its own script. Tamil leads the language menu. The first visit is chosen by region-aware detection: a saved manual choice wins, otherwise a geo-IP lookup maps the visitor's state/region to the nearest channel, then the browser language, then English.
- **Listen-first player** with play/pause, stop, next/previous story, speed, voice choice, and auto-advance. The phone layout keeps timing, speed, stop, and voice settings visible in a two-row dock.
- **Publisher photos** on the lead story, news cards, and the studio wall screen, with a source-monogram fallback when an image is missing or blocked.
- **3D news anchor** on the start page: a rigged avatar that reads each story with lip sync and hand gestures, and falls back to the animated orb when WebGL or the model is unavailable.
- **A built-in neural studio voice** (Ninada) that runs entirely in the browser and is the default reader, so playback no longer depends on installed system voices.
- **A lightweight Python server** for RSS fetching, parsing, caching, and static-file serving. No build step and no package install; the optional 3D anchor loads its modules from a CDN, and the studio voice uses a vendored engine with a CDN update path. Both degrade gracefully when a CDN is unavailable.
- **Offline fallback briefings** in `data/` so the UI can still be previewed without the live server.
- **Editorial front-end** with a top story, queue panel, source filters, source health, and dark/light themes. The reader now wears **The Signal Room**, an S-class broadcast-observatory skin loaded from `assets/s-class.css` on top of the base styles: a 60-30-10 palette (Void Navy + Volt Lime in dark, Bone Paper + Vermilion in light), dark glass console panels for the on-air portal, queue, closing card, and player dock, a fixed scroll-progress signal spine on wide screens, a bento news mosaic, and a default dark theme that can be switched to light from the header.

## Run it locally

```bash
./start.sh
# or
python3 server.py
```

Then open:

```text
http://localhost:8080
```

Press **Listen to the briefing** once. Browsers require a user gesture before speech can start; after that, the newsreader can continue automatically.

### Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `8080` | Server port |
| `HOST` | `0.0.0.0` | Bind address |

Example:

```bash
PORT=3000 python3 server.py
```

## Language selection

The main reader chooses a channel in this order:

1. **`?lang=<code>`** — an explicit link or test override (applies to that visit).
2. **A saved manual choice** (`localStorage` key `on.lang`) from a previous visit.
3. **Cached geo-IP result** (`on.geo.lang`, valid for 24 hours).
4. **Live geo-IP lookup** ([ipwho.is](https://ipwho.is/)) — the visitor's state/region is mapped to the nearest supported channel.
5. **Browser/OS language** (`navigator.languages`).
6. **English**.

Geo-IP mapping for India:

| Region | Channel |
| --- | --- |
| Tamil Nadu, Puducherry | Tamil |
| Telangana, Andhra Pradesh | Telugu |
| Karnataka | Kannada |
| Kerala, Lakshadweep | Malayalam |
| West Bengal, Tripura, Andaman and Nicobar Islands | Bengali |
| Maharashtra | Marathi |
| Uttar Pradesh, Bihar, Madhya Pradesh, Rajasthan, Haryana, Delhi, Uttarakhand, Chhattisgarh, Jharkhand, Himachal Pradesh, Chandigarh | Hindi |

Outside India, Sri Lanka maps to Tamil and Bangladesh to Bengali. States with no matching channel (Punjab, Gujarat, Odisha, Assam, Jammu and Kashmir, Ladakh, the North-East) fall through to the browser language, then English.

The lookup is skipped when a manual choice is saved, so a visitor who has picked a channel is never re-routed. It stops after 1.5 seconds and falls back silently if the service is slow or blocked.

Privacy and control:

- `?geo=0` disables the lookup for that page load.
- `?lang=en` (or any channel) forces a language for that visit without overwriting a saved choice.
- The lookup is one HTTPS request to `ipwho.is`; no personal data is included, but the visitor's IP is necessarily visible to that service, as with any external request.

The studio defaults to **English** when no `?lang=` is present. Use `?lang=ta` (or another channel) for a specific broadcast.

## Source configuration

All feed sources live in `feeds.json`. Each language has its own list:

```json
{
  "languages": {
    "ta": {
      "label": "தமிழ்",
      "locale": "ta-IN",
      "feeds": [
        {
          "id": "bbc-tamil",
          "name": "BBC Tamil",
          "feed": "https://feeds.bbci.co.uk/tamil/rss.xml",
          "homepage": "https://www.bbc.com/tamil",
          "accent": "#c73a2b"
        }
      ]
    }
  }
}
```

To add a source, append an object to the relevant language list and restart the server. The server fetches sources in parallel, de-duplicates stories, and limits each feed so one noisy publisher cannot dominate the page. After changing sources, refresh the offline briefings with:

```bash
python3 tools/refresh_fallback.py   # server must be running
```

`useDescription: false` can be set for aggregator feeds such as Google News to suppress their noisy summary markup.

## Server API

### `GET /api/news?lang=ta`

Supported language codes: `ta`, `en`, `hi`, `te`, `ml`, `kn`, `bn`, `mr`. A request without `lang` defaults to `en`; any other code returns `400` with the list of supported languages.

Returns a normalised briefing:

```json
{
  "language": "ta",
  "generatedAt": "2026-11-14T10:24:57+00:00",
  "articleCount": 61,
  "sourceCount": 5,
  "okSourceCount": 5,
  "stale": false,
  "articles": [
    {
      "id": "5e9d0a9c282067de",
      "title": "…",
      "description": "…",
      "link": "https://…",
      "image": "https://…",
      "publishedAt": "2026-11-14T10:21:31+00:00",
      "source": "News18 தமிழ்",
      "sourceId": "news18-tamil",
      "sourceHomepage": "https://tamil.news18.com",
      "accent": "#d62828"
    }
  ],
  "sources": [
    {
      "id": "news18-tamil",
      "name": "News18 தமிழ்",
      "ok": true,
      "count": 14,
      "latencyMs": 831,
      "error": null
    }
  ]
}
```

Append `&refresh=1` to bypass the short server cache.

### `GET /api/health`

Simple server and cache status endpoint.

## How TTS works

The reader and the studio share one speech stack. By default they use **Ninada**, a 24 kHz neural voice that runs inside the browser, so playback no longer depends on the device's installed voices. The browser's `speechSynthesis` remains as an explicit per-channel fallback under **Voice & pace → Use device voice**.

### Default: the ON studio voice (Ninada)

Ninada is a VITS + HiFi-GAN / iSTFTNet text-to-speech engine compiled to ONNX and executed with ONNX Runtime Web (WebAssembly). ON vendors the engine and the runtime under `assets/vendor/ninada/`, so the studio voice never depends on a CDN being reachable.

- **Where it runs:** synthesis happens in a module worker (`assets/tts-worker.js`) and streams 24 kHz PCM back to `assets/neural-tts.js`, which schedules it through one `AudioContext`. The worker calls Ninada's streaming API (`voice.stream()`) one complete sentence group at a time, buffers the whole group, and posts a single PCM buffer per group (it does not use Ninada's `voice.speak()` WAV wrapper). A short opening sentence (up to 48 characters, such as “From The Hindu.”) is grouped with the next sentence up to 220 characters so playback does not start with a one-second clip followed by silence. Playback therefore has no word-by-word gaps inside a sentence. The page's animation and ticker stay responsive because the ONNX session never runs on the main thread. Concurrent voice requests are deduplicated per language/voice/tier, and a cancelled load does not create a new ONNX session.
- **Engine updates:** on boot the worker asks jsDelivr for the latest published `ninada` version and imports that build when it is reachable. If the request fails or the CDN is blocked, it uses the vendored copy in `assets/vendor/ninada/ninada.mjs`. Either way the model files stay the same.
- **Language coverage:** `en`, `ta`, `hi`, `te`, `ml`, `kn`, `bn`, `mr` — all eight channels, including Telugu, Malayalam and Marathi, which browser voices often miss.
- **Voices:** a female studio voice is the default; a male voice is one selection away in **Voice & pace**. The choice is saved per reader.
- **Downloads:** one model per language and device tier, fetched from `https://huggingface.co/gnumanth/ninada` on the first play in that language and then cached in CacheStorage (`on-ninada-models-v1`). The player shows exact progress (`Preparing voice… 12.4 / 22.7 MB`) so a cold start never looks frozen.
- **Sentence audio cache:** real neural PCM is also saved per complete sentence group in IndexedDB (`on-ninada-audio-v1`) as 16-bit mono audio, keyed by language, voice, tier, rate and grouped sentence text. It is pruned least-recently-used with a 24 MB / 600-entry cap, and Klatt fallback audio is never cached. Replaying a story whose sentences are all cached skips the engine import, ONNX runtime and model session completely and starts playback in milliseconds; partial hits only synthesise the missing sentences. Changing voice, rate, tier or language misses the cache as expected, and clearing site data clears the cache.
- **Tiers:** desktop-class devices get the studio model (`onnx/`, about 28 MB); phones, tablets and low-memory CPUs get the mobile model (`onnx_mobile/`, about 22 MB). The tier is chosen from the user agent, `navigator.deviceMemory` and `navigator.hardwareConcurrency`, and can be forced with `?voiceTier=studio` or `?voiceTier=mobile`.
- **Cross-origin isolation and threads:** ONNX Runtime Web uses its threaded WASM build when the worker is cross-origin isolated (`SharedArrayBuffer`). The live `server.py` sends `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: credentialless`; GitHub Pages cannot set headers, so static pages load `coi-serviceworker.js`, a small same-origin service worker that adds those headers and reloads once (guarded with `sessionStorage` to prevent loops). `credentialless` keeps publisher images loading without CORP headers. When isolation is unavailable, the worker stays on one WASM thread and the voice still works.
- **Speed:** each sentence group is synthesised completely before it is played, so there are no word-by-word gaps inside a sentence; playback starts once the first group is ready, and on machines slower than real time a pause can remain between groups while the next one renders. The mobile tier also asks Ninada for its single-threaded streaming window schedule (`singleThread: true`), which widens the vocoder bucket without changing the selected model. On a 2-core AMD A4-4350B with the mobile model, measured synthesis went from about 2.41× real time (no isolation, 1 thread) to about 2.19× with that window tune, and to about 1.76× with cross-origin isolation, 2 threads and the window tune; cached replays took ~65–75 ms instead of ~13–14 s for the same two sentences. The studio model remains slower than the mobile tier. The `rate` control is honoured by the model.
- **UI render throttling:** while the neural voice is loading or speaking, the reader and studio lower the 3D anchor's render-rate cap to 10 fps (loading) or 30 fps (speaking), returning to uncapped idle. This keeps the compositor from competing with the WASM worker on low-end GPUs. On a software-rendered headless browser the anchor itself was expensive (synthesis ran ~3.4–3.7× real time with the anchor active versus ~2.0× with the anchor/UI hidden), so the cap is retained as a real-device optimisation rather than a claim of speed-up in software rendering.
- **Autoplay:** an `AudioContext` needs a user gesture, so auto-start is only attempted when the device voice is selected. With the studio voice the first Play is the gesture that unlocks audio; if a page auto-starts and the context is blocked, the next click resumes the interrupted sentence.

If the neural model cannot load, ON first falls back to Ninada's dependency-free Klatt synthesizer (robotic, but still local), and only then to the device voice. If the engine itself cannot run, the channel uses the device voice and says so in the player.

Each story is still split into sentence-sized chunks by `assets/speech-text.js` (shared by the reader, the studio and the speech worker). Dotted initials and abbreviations (`T.V.K`, `U.S.`, `Dr.`, `p.m.`, `தி.மு.க.`) stay inside one sentence, Indic dandas (`।`, `॥`) are recognised, and a very long sentence is split only at a clause or word boundary. Long-sentence splitting leaves a little headroom over the target chunk size (up to +12%, capped at +20 characters) and balances the split when the tail would otherwise be tiny, so chunks do not end in a stray word. The worker splits its input with that same helper and hides periods from the engine until after the engine's own splitting, then buffers all PCM for a sentence group and posts one continuous 24 kHz buffer per group. Each chunk message also carries `sentence` and `sentenceOffset`; `assets/neural-tts.js` fires sentence callbacks when the buffer actually starts playing (not when it is queued up to 8 seconds early). The reader tracks the absolute offset of the audible sentence group, uses that same sentence text for the 3D anchor and lip sync, and resumes pause playback at the start of the interrupted group (replaying only that group) rather than restarting the whole story or skipping ahead. Pausing during model load keeps a paused state with zero progress and no audio; resuming starts from the first group. The studio speaks one studio chunk at a time; any sentences inside it are scheduled back to back, with its familiar inter-chunk cadence kept between chunks. Studio progress and its watchdog only advance while audio is actually playing (not while the model loads or between chunks), and pausing during the opening beat stages the first story without starting speech so Play begins it cleanly.

### Device voice fallback

Choosing **Use device voice** in the player settings, picking a device voice in the studio, or adding `?engine=system` to a studio link switches that channel back to `speechSynthesis` for the visit. The UI lets users choose an available device voice per language and adjust playback speed. Each language channel requests its own locale voice (`ta-IN`, `en-IN`, `hi-IN`, `te-IN`, `ml-IN`, `kn-IN`, `bn-IN`, `mr-IN`).

If a chosen device voice fails, ON retries that chunk once with the browser's default voice. Indic device voices often sound rushed at 1.0×, so the studio keeps a slower per-language baseline: Tamil `0.9`, Malayalam `0.88`, Hindi `0.92`, and Telugu/Kannada/Bengali/Marathi `0.9`. English stays at `1.0`. That only applies to `speechSynthesis`; Ninada follows the requested rate directly.

### Device voice support by platform

| Platform | Works with no setup? | Typical quality |
|---|---|---|
| Windows (Chrome, Edge, Firefox) | Yes — SAPI/OneCore voices | Good, includes Tamil |
| macOS / iOS (Safari, Chrome) | Yes — system voices | Best, natural |
| Android (Chrome) | Yes — Google TTS | Good, includes Tamil |
| Linux (Firefox) | Yes — speech-dispatcher | Depends on installed engines |
| Linux (Chrome, Brave, Edge) | Needs `--enable-speech-dispatcher` | Depends on installed engines |

On Linux, Chromium-based browsers do not connect to speech-dispatcher unless they are started with a flag. The studio voice sidesteps that entirely: it needs no system voice and no flag, only WebAssembly and about 22 MB of one-time download per language.

> **Licensing:** the Ninada engine and runtime are **MIT**. The model weights are **CC-BY-4.0**, attributing **AI4Bharat Rasa** (Indic languages) and **IIT Madras SPRING Lab IndicTTS** (Indian English). The models are downloaded from Hugging Face at runtime and are not bundled with this repository; keep the attribution if you redistribute them or run ON commercially.

Because the studio voice loads a worker, a CDN module, and remote model files, the local `server.py` sets a Content-Security-Policy that allows `'wasm-unsafe-eval'`, `cdn.jsdelivr.net`, `data.jsdelivr.com`, Hugging Face hosts, `blob:` workers, and `blob:` media. It also sends the COOP/COEP headers that enable threaded WASM. The `blob:` media entry is also required by the 3D anchor, because `GLTFLoader` reads the model's embedded textures through blob URLs. GitHub Pages sets no CSP and cannot send response headers, so static deployments get isolation from `coi-serviceworker.js`; this only matters for local development or if you add your own headers.

## 3D news anchor

The start page shows a 3D presenter built from `assets/female_model.glb` by default, with `assets/male_model.glb` available as an optional male presenter. It reads along with the briefing: the mouth follows the spoken text, the hands gesture while a story is being read, and the head, eyes and chest keep small idle movements so the presenter never looks frozen.

The presenter is selectable. Open **Settings → 3D anchor** on the start page (saved per reader as `anchorModel` in `on.player.preferences.v1`), or choose **Presenter → Anchor model** in the studio (persisted as `anchorModel=male` when non-default). Female is the default. Switching while the presenter is speaking keeps the current animation running while the other GLB loads, then swaps the avatar without resetting speech, gesture, or placement. If the male GLB cannot be loaded, the reader and studio fall back to the default female presenter and revert the saved/URL/control selection (the reader also shows a localized notice); a failed runtime swap keeps the current presenter and reverts the selection.

The model is a rigged Ready Player Me-style avatar with ARKit blendshapes but **no baked animation clips**, so everything is generated in the browser:

- **Lip sync** builds a per-character timeline from the text being spoken (using each language's `charsPerSecond` rate) and drives `jawOpen`, `mouthClose`, `mouthFunnel`, `mouthPucker`, `mouthStretch*`, `mouthUpperUp*` and `mouthLowerDown*`. Speech `boundary` events resync the timeline while a chunk plays, and dependent vowel signs (matras) are classified by Unicode range so Tamil, Hindi, Telugu, Malayalam, Kannada, Bengali and Marathi mouths open correctly.
- **Gestures** are authored poses (`openBoth`, `openRight`, `weigh`, `pointRight`, `pointLeft`, `chopRight`, `explainLeft`, `present`, `waveRight`, `waveLeft`, `sporty`, `stretch`). They are applied by aiming the shoulder, upper-arm, forearm and hand bones at world-space directions, which preserves the bind-pose twist and works even while the spine is moving.
- **Life** comes from blinking, eye saccades, breathing, a gentle sway and an entrance lift when the model finishes loading.
- **Locomotion and actions** drive the leg chains (`UpLeg`, `Leg`, `Foot`) and the root position, so the presenter can walk, run, or shift across the studio without baked clips. A soft ground shadow follows the root.

### Studio actions

The anchor can perform short, broadcast-friendly actions. Poses are gesture
layers with a fixed duration; locomotion moves the root and swings the legs,
arms and spine together.

| Action | Type | What it looks like |
| --- | --- | --- |
| `present` | pose | Both hands open toward the camera |
| `wave` / `waveLeft` | pose | Right- or left-hand greeting |
| `point` / `pointLeft` | pose | Points to the story graphic |
| `weigh` | pose | Both palms open, weighing two sides of a story |
| `explain` | pose | Left hand open in an explaining beat |
| `chop` | pose | Short right-hand emphasis chop |
| `sporty` | pose | Both fists raised in a light celebration |
| `stretch` | pose | Overhead stretch |
| `walk` / `run` | locomotion | Walks or runs on the spot |
| `walkIn` / `runIn` | locomotion | Enters from off-screen right to centre |
| `walkOut` / `runOut` | locomotion | Exits to the right |

On the start page the presenter stays planted while speaking and gestures
naturally. In the studio page, `setStudioMode(true)` enables automatic actions:
poses while reading, and occasional walking or running between stories. The
live bulletin also rotates every broadcast-safe action between stories, in a
fixed order, so the whole pose-and-locomotion set is exercised. Entrances and
exits stay on the buttons and the opening walk-in, and a `close` shot skips the
locomotion entries. The module's public API is:

```js
anchor.playAction('sporty');
anchor.setModel('male');      // 'female' (default) | 'male'
anchor.getModel();
anchor.setShot('wide');        // close | medium | wide
anchor.setStudioMode(true);
anchor.setAutoActions(true);
anchor.resetPosition();
anchor.getShot();
anchor.getAction();
```

### Loading and autoplay

The anchor module is imported lazily, so the page still paints and reads the news if the CDN is unreachable. `three.js` and `GLTFLoader` are loaded as ES modules from `cdn.jsdelivr.net` (pinned to `0.170.0`); the model itself is served from the repository. A fresh load fetches only the selected model (`female_model.glb` by default); switching fetches the other GLB on demand. A saved/URL `male` selection falls back to `female_model.glb` when the male file is unavailable. If the CDN, WebGL or both models fail, the stage keeps the animated orb and the site behaves normally.

Browsers do not allow `speechSynthesis` or an `AudioContext` to start without a user gesture. ON therefore attempts one autostart per tab session only when the device voice is selected, waits 6.5 seconds for speech to begin, and then returns to a clean stopped state with a **Tap to hear the anchor** chip. With the default studio voice the first Play is the gesture that unlocks audio. Tapping the chip retries playback with the gesture the browser requires. The same chip appears if a voice fails mid-briefing. Visitors who prefer reduced motion still get gestures, at half amplitude.

For development, add `?anchorDebug=1` to the URL to expose `window.__onAnchor` with `snapshot()`, `hold(name)` and `release()` helpers. `snapshot()` also reports the current action, camera shot, root X position, leg directions and the on-screen positions of the hands and feet. It is inert without the query parameter.

> **Model rights:** `assets/female_model.glb` and `assets/male_model.glb` are not covered by the code licence. Make sure you have the right to redistribute the avatars and their textures before publishing the site.

## Live studio page

`studio.html` is a separate, full-screen 16:9 page designed for streaming. It
reuses the same news snapshots and the same 3D anchor, and adds a broadcast
layer: LIVE bug, clock, lower-third with source and headline, a next-story
card, a scrolling ticker, speech subtitles above the ticker, and a large wall
screen on the right for publisher photos (letterboxed, never cropped). Six
selectable backdrops — **Newsroom**, **Amber desk**, **Teal studio**,
**Midnight**, **Crimson**, and **Graphite** — change the room gradient,
practical lights, floor bounce, wall grid, and screen glow. The lower-third
stays in the lower-left safe area and the wall screen in the right safe area;
the wide shot shifts the presenter slightly left so neither graphic covers the
walk cycle. The ticker starts with visible text and loops seamlessly. It runs
story after story, looping by default.

When auto-advance is on, the studio finishes the stories it has already loaded,
then fetches a newer list before starting the next pass. On GitHub Pages it
re-reads `data/news-<lang>.json`; with the Python server it re-reads
`/api/news?lang=<lang>`. If the refresh is paused, or auto-advance is switched
off while it fetches, the new list is loaded but playback waits for **Play**. If
no newer list is available, the current stories loop again.

```bash
python3 server.py                 # http://localhost:8080/studio.html
# or
python3 -m http.server 8081       # http://localhost:8081/studio.html
```

URL parameters:

| Parameter | Values | Default |
| --- | --- | --- |
| `lang` | `ta`, `en`, `hi`, `te`, `ml`, `kn`, `bn`, `mr` | `en` |
| `shot` | `wide`, `medium`, `close` | `wide` |
| `scene` | `newsroom`, `amber`, `teal`, `midnight`, `crimson`, `graphite` | `newsroom` |
| `green` | `1` for a chroma-key background | off |
| `bare` | `1` to show only the presenter (no overlays) | off |
| `anchor` | `0` to hide the anchor and subtitles | on |
| `cards` | `0` to hide the lower-third and next card | on |
| `screen` | `0` to hide the image screen | on |
| `autoplay` | `1` to start without a click | off |
| `controls` | `0` to never show the operator panel | on |
| `actions` | `0` to disable automatic actions | on |
| `advance` | `0` to stop after the last story | on |
| `images` | `0` to replace wall-screen photos with the branded fallback | on |
| `rate` | `0.6`–`1.6` pace multiplier (language baseline applies) | `1` |
| `music` | `0` to turn the studio background music off | on |
| `musicVolume` | `0`–`1` background-music level | `0.3` |
| `speechVolume` | `0`–`1` spoken-news level | `1` |
| `modelSize` | `small` (85%), `medium` (100%), `large` (115%) | `medium` |
| `modelAlign` | `left`, `center`, `right` | `center` |
| `modelLevel` | `low`, `normal`, `high` | `normal` |
| `cardSize` | `compact`, `standard`, `wide` | `standard` |
| `cardAlign` | `left`, `center`, `right` | `left` |
| `cardLevel` | `low`, `normal`, `high` | `normal` |
| `modelX` | `-80`–`80` presenter horizontal offset (% of stage) | `0` |
| `modelY` | `-80`–`80` presenter vertical offset (% of stage) | `0` |
| `modelScale` | `0.4`–`2.5` presenter zoom multiplier | `1` |
| `cardX` | `-90`–`90` story-card horizontal offset (vw) | `0` |
| `cardY` | `-90`–`90` story-card vertical offset (vh) | `0` |
| `cardScale` | `0.4`–`2.5` story-card width multiplier | `1` |
| `screenX` | `-100`–`100` image-screen horizontal offset (vw) | `0` |
| `screenY` | `-100`–`100` image-screen vertical offset (vh) | `0` |
| `screenScale` | `0.3`–`3` image-screen width multiplier | `1` |
| `nextX` | `-100`–`100` next-card horizontal offset (vw) | `0` |
| `nextY` | `-100`–`100` next-card vertical offset (vh) | `0` |
| `nextScale` | `0.3`–`3` next-card width multiplier; text reflows | `1` |
| `subtitleX` | `-100`–`100` subtitle horizontal offset (vw) | `0` |
| `subtitleY` | `-100`–`100` subtitle vertical offset (vh) | `0` |
| `subtitleScale` | `0.3`–`3` subtitle width and font multiplier; text reflows | `1` |
| `tickerX` | `-100`–`100` ticker horizontal offset (vw) | `0` |
| `tickerY` | `-100`–`100` ticker vertical offset (vh) | `0` |
| `tickerScale` | `0.3`–`3` ticker height multiplier | `1` |
| `topbarX` | `-100`–`100` top-bar horizontal offset (vw) | `0` |
| `topbarY` | `-100`–`100` top-bar vertical offset (vh) | `0` |
| `topbarScale` | `0.3`–`3` top-bar uniform scale | `1` |
| `watermarkX` | `-100`–`100` watermark horizontal offset (vw) | `0` |
| `watermarkY` | `-100`–`100` watermark vertical offset (vh) | `0` |
| `watermarkScale` | `0.3`–`3` watermark uniform scale | `1` |

Example:

```text
https://<user>.github.io/<repo>/studio.html?lang=ta&shot=wide&autoplay=1&controls=0
```

Click the studio (or press `C`) for the operator panel. It opens as a scrollable
sheet with a fixed header, close button, and four tabs so the common choices are
easy to find:

- **Broadcast** — channel language, shot, scene, and green screen.
- **Voice & audio** — studio or device voice, speech pace, speech and music
  volume, **Test voice**, and background music.
- **Studio** — quick presets, optional features, story rundown, branding,
  lower-third and subtitle styling, QR/social card, sponsor slot, offline card,
  look presets, presenter and story-card sizing, Arrange, and Playback.
- **Override desk** — the multi-topic breaking desk.

The **Broadcast** tab opens first. The presets on the **Studio** tab are
one-click composites — **Full studio**, **Graphics only**, **Presenter only**,
**Green key**, and **Green + screen** — plus **Reset layout** for the framing and
card defaults.

**Arrange on stage** opens a direct-manipulation editor for eight broadcast
targets: presenter, story card, image screen, next card, subtitles, ticker, top
bar, and watermark. Choose a target from the toolbar picker or click its frame.
Drag the frame to move it, use the corner handles to resize, and press **Done**
or `Esc` to return. Arrow keys nudge the selected frame; hold `Shift` while
pressing an arrow to resize it, and hold `Alt` for finer steps. The story card,
next card, and subtitles resize by width so their text reflows instead of being
scaled or cropped; the image screen also resizes by width, the ticker by height,
and the top bar and watermark scale uniformly. While arranging, a layer hidden
by its toggle or an empty subtitle still appears in the editor so it can be
placed, then returns to its on-air visibility when editing ends. Placement is
independent of the size/alignment presets, so changing `modelSize` or
`cardAlign` later keeps the drag offsets. **Reset placement** clears only the
free offsets; **Reset layout** clears them along with the shot, scene, and
preset defaults. All eight position/scale values are written to the URL
(`modelX/Y/Scale`, `cardX/Y/Scale`, `screenX/Y/Scale`, `nextX/Y/Scale`,
`subtitleX/Y/Scale`, `tickerX/Y/Scale`, `topbarX/Y/Scale`,
`watermarkX/Y/Scale`), so a copied link reopens the exact composition.

### Optional studio features

The **Features** group on the **Studio** tab has one enable/disable checkbox per
optional capability. Every flag is URL-backed and off by default, so an
existing studio link keeps the original broadcast. Disabling a feature stops
its behaviour immediately, clears its temporary on-air state (sponsor,
previews), and removes its settings from the URL. A look preset leaves the
scene/template it applied in place as normal manual choices when the feature
is switched off.

The **Override desk** is not in that group: it has its own tab and enables the
`override=1` runtime flag automatically the first time a topic goes on air.

| Feature | URL flag | What it adds |
| --- | --- | --- |
| Stream mode | `stream=1` | Starts without the curtain, ignores stray stage clicks, hides the cursor and operator status, and keeps `C` as the panel shortcut |
| Music ducking | `duck=1` | Lowers the BGM to `musicVolume × duckVolume` during speech, then restores it on pause, story end, or interrupt |
| Branding | `brand=1` | Brand name and tagline, accent colour, optional logo image, photo watermark, and watermark text |
| Rundown & timing | `rundown=1` | Live story list with move/pin/remove controls, per-story hold, a global hold, and a ticker-speed slider |
| Lower-third templates | `templates=1` | Standard, Breaking, Quote, Market, Sponsor, and Minimal lower-third variants |
| Full-bleed photo | `photo=1` | The current story photo fills the stage with a slow drift and scrim while the presenter stays in front |
| QR / social card | `qr=1` | Persistent follow card with a handle, caption, and optional QR image; a decorative code is drawn when no image is supplied |
| Sponsor slot | `sponsor=1` | Timed sponsor bumper every N stories, with a preview button |
| Offline card | `offline=1` | Technical-difficulty card shown when the feed cannot load, with a preview button |
| Subtitle styles | `substyle=1` | Solid, Soft, Glass, Bold, and Minimal caption treatments |
| Look presets | `looks=1` | Breaking desk, Minimal studio, and Branded channel presets that set the scene, template, subtitle style, and accent together |

Feature settings use these additional URL parameters. They are written only
while the feature is enabled and the value differs from its default:

| Parameter | Default | Used by |
| --- | --- | --- |
| `obreak` | off | Override-desk on-air state |
| `otopic` | empty (first desk topic) | Active Override-desk topic restored on air |
| `duckVolume` | `0.18` | Music ducking multiplier (`musicVolume × duckVolume`) |
| `brandName`, `brandTag`, `accent`, `logo`, `watermarkText` | ON defaults | Branding |
| `tickerSpeed` | `90` | Rundown ticker speed (30–220 px/s) |
| `hold` | `0` | Rundown global story hold in seconds (`0` = speech length) |
| `template` | `standard` | Lower-third templates |
| `subtitleStyle` | `solid` | Subtitle styles |
| `look` | `none` | Look presets |
| `qrText`, `qrNote`, `qrImage` | `@ONNews`, `Scan for the latest headlines`, empty | QR / social card |
| `sponsorText`, `sponsorImage`, `sponsorEvery`, `sponsorDuration` | `Your brand here`, empty, `3`, `6` | Sponsor slot |
| `offlineTitle`, `offlineText` | technical-difficulty defaults | Offline card |

Per-story rundown order and holds are session state, not URL state; the feature
flag and the global speed/hold settings are URL-backed. A manual template,
subtitle, or accent change drops the selected look preset so a reload cannot
overwrite the operator's on-air choice. The breaking banner and sponsor bumper
temporarily hide the lower third and subtitles so the graphic reads as one
clean card, and the photo watermark sits below the clock rather than over it.

The **Override desk** is the only override surface. It holds up to twelve
complete topics, each with its own headline, source, summary, ticker, and
optional image or video. **On air** puts one topic on the banner, shows its
media on the wall/image screen, and reads it with the same chunker, voice, pace,
speech volume, watchdog, and music ducking as a normal story. The same card can
be re-read after an edit, and **Previous** / **Next** step through the desk.
Operator copy should be written in the selected channel's language so the
matching voice pronounces it naturally; the banner flag is localized too.

When the read for a topic ends, its media gets one enlarged moment on the
full-screen stage: a photo holds for 8 seconds, while a video plays once and
closes when it finishes. Then, if **Auto advance** is on, the override clears and
the rundown resumes with the next regular story. Closing the enlarged stage early
resumes the rundown straight away. Pause holds the hand-back too, so the override
stays on air until you press Play and the read/media moment ends; with auto
advance off the override stays on air until **Clear override**. The per-topic
**Full screen + audio** checkbox adds the video's own soundtrack to that moment;
without it the enlarged video is muted. Media is visible on the wall screen
during the read as well. Opening the stage tucks the operator panel away so the
media fills the screen; the stage auto-hides its bar after a few seconds and
closes with `Esc` or **Close**. A topic with media but no headline/summary skips
the read and goes straight to the enlarged moment. Pause/Play freezes and
resumes the photo timer or the video.

Uploaded files stay in this browser: topic text is saved in `localStorage` and
the blobs in IndexedDB, so a reload keeps the desk. `otopic` carries only the
active topic id, so a restored `obreak=1` link reopens the right card. Use
`https:` image/video URLs when the desk must travel to another machine or a
static host; the local server's CSP allows `blob:` images and `https:` media for
this.

Non-default scene, layout, placement, pace,
visibility, and audio choices are written to the URL and restored on reload, so
a saved studio URL keeps its framing, backdrop, layers, speed, and mix. The panel
opens only on a click — never on mouse movement — and stays open until you click
the studio again, click outside it, press `H`, or use the header close button.
The cursor hides when the broadcast starts and whenever the panel closes, so
incidental movement cannot reveal controls in a capture. Keyboard shortcuts:
`Space`, `N`, `G`, `A`, `T`, `S`, `M`, `H`, `C`, and `1`–`8`.

The studio loops `assets/on_news_bgm.flac` under the anchor. Music starts with
the broadcast, follows Play/Pause, and can be switched off with the
**Background music** toggle, the `M` shortcut, or `?music=0`. The two sliders
keep speech and music independent; music defaults to `0.3` and speech to `1`.
Any non-default mix is written to the URL (`music=0`, `musicVolume=0.25`,
`speechVolume=0.9`) so a copied link reproduces it. Speech-volume changes apply
from the next chunk, while music volume changes immediately.

The **Voice** picker lists the best voices for the active language and hides
near-duplicate mechanical variants. ON scores neural/natural/Google/
Microsoft voices ahead of espeak-style engines and automatically picks the
highest-scored voice the first time. A voice you choose is saved for that
language in `localStorage` (`on-studio-voices`) and restored on the next
visit; the voice URI is not added to the URL. Changing the voice during an
active story restarts that story so you hear the new voice immediately.
**Test voice** speaks a short phrase in the selected language, but only while
no story is playing.

The story headline is never truncated. The card grows to fit the full title in
Tamil or English instead of ending in an ellipsis. When the article has a
publisher photo, it is shown on the large wall screen at its original aspect
ratio — letterboxed instead of cropped, so faces and edges stay intact. The
lower-third never carries a photo, so long Tamil headlines keep their full
width. If the photo is missing, blocked, unsafe, or disabled with `?images=0`,
the screen shows a branded ON fallback with the source's initial. The wall
screen stays in the frame on phone-width previews as well, scaled down with the
next-story card; the layer toggles are the way to hide either one. With the
default lower-left card, the two graphics stay clear of each other in the wide
shot; **Centre** and **Right** card alignments lift and trim the screen
automatically. Images are optional and never delay the first headline.

Every spoken chunk is also mirrored to a subtitle band above the ticker, so
viewers can read along. Captions appear when the studio queues a speech chunk,
stay up through the short inter-chunk gap, and clear on pause, story end, or a
language change. They sit to the right of the lower-third, stay out of the
ticker, and are hidden in bare mode.

The operator panel also has three compositing toggles: **Anchor + subtitles**,
**Cards + next**, and **Image screen**. They hide only that layer and leave the
broadcast running, so a hidden layer returns with the current story when switched
back on. Green screen removes the studio set, floor, grid, watermark, and screen
glow, but keeps the image screen visible when **Image screen** is checked, so it
can be keyed as part of the graphics. The **Green + screen** preset sets this up
in one click, while **Green key** hides the cards and screen for a
presenter-only key. Use `?green=1` with `?screen=0` when the
keyer should receive only the presenter. The same choices are available as
`?anchor=0`, `?cards=0`, and `?screen=0`. On a phone or narrow preview the
operator panel becomes a full-screen, scrollable sheet and the wall screen and
next card stay available at a smaller size, so every desktop control remains
reachable.

Pause is a hard stop, not a browser-level suspend. Both engines cancel the
current audio and re-speak that sentence from its beginning when you press
Play: Ninada stops its worker stream and keeps the model warm, and device
speech avoids the unreliability of `speechSynthesis.pause()`. The saved model
cache means a pause/resume never re-downloads.

If no voice is installed for a language, the studio keeps running as a silent
visual bulletin (headlines, progress and actions still work) instead of
freezing. See **[STREAMING.md](STREAMING.md)** for OBS and Oracle Cloud setups,
audio capture, RTMP and troubleshooting.

## Next improvements for the model

The current models are rigged humanoids with ARKit blendshapes and a full finger
and leg skeleton. The following would make the biggest difference:

1. **Ship a smaller model.** `female_model.glb` is 17.8 MB (the default) and
   `male_model.glb` is 11.5 MB. Apply Draco or meshopt
   geometry compression and resize textures to 1024–2048 px (KTX2/WebP where
   supported). A 3–5 MB model loads much faster on mobile and cloud VMs.
2. **Bake a short idle and walk cycle.** Procedural legs cannot avoid a little
   foot sliding. A 2–4 second idle and a 1-second walk loop in Blender, exported
   as glTF clips, would give more natural weight transfer. The procedural system
   can keep handling gestures, lip sync and shot cuts.
3. **Add foot IK.** If the floor is visible, pin the planted foot and bend the
   knee instead of rotating both legs around the hip.
4. **Use the finger bones.** The rig has complete thumb/index/middle/ring/pinky
   chains, but they only use a static curl. Authored open-hand, point and fist
   poses would make `present`, `point` and `sporty` read much better.
5. **Add expression presets.** Beyond the smile and brow lift, a concerned brow,
   a small head tilt and an emphasis nod keyed to punctuation would make the
   reading feel less uniform.
6. **Add an LOD.** A low-poly copy for 720p streams or mobile, swapping by
   viewport size, keeps frame time predictable.
7. **Build a virtual set.** A simple desk, backdrop and studio light rig (or a
   pre-rendered background plate with the anchor keyed over it) reads more like
   a news channel than a floating presenter.
8. **Cloud voice.** The on-device studio voice is now the default and needs no
   server, but a cloud TTS can still sound more expressive on a headless
   streaming host. For a permanent YouTube channel, render stories with a
   licensed neural Indic voice ahead of time and play the audio in the page.
   The browser `speechSynthesis` path remains available as the device-voice
   fallback.

## Static deployment (GitHub Pages)

ON is designed to run as a fully static site. News comes from JSON snapshots that a scheduled GitHub Action writes into `data/`.

> Full step-by-step instructions, custom-domain setup, launch checks, limits, and troubleshooting are in **[DEPLOYMENT.md](DEPLOYMENT.md)**. The summary below is the quick path.

### 1. Push the repository to GitHub

```bash
git init
git add .
git commit -m "ON news site"
git branch -M main
git remote add origin git@github.com:<user>/<repo>.git
git push -u origin main
```

### 2. Enable Pages

In the repository, open **Settings → Pages** and set:

- **Source:** Deploy from a branch
- **Branch:** `main`, folder `/ (root)`

No build step is needed. The `.nojekyll` file at the repository root stops GitHub from running Jekyll, which would otherwise ignore some asset paths.

The site is then served from `https://<user>.github.io/<repo>/`.

### 3. Let the snapshot workflow run

`.github/workflows/update-news.yml` runs every 30 minutes (and on demand from the **Actions** tab):

1. `tools/build_snapshot.py` fetches every feed in `feeds.json`.
2. It writes one JSON file per language: `data/news-ta.json`, `news-en.json`, `news-hi.json`, `news-te.json`, `news-ml.json`, `news-kn.json`, `news-bn.json`, and `news-mr.json`.
3. It commits them with `[skip ci]`, which triggers a Pages rebuild.

Scheduled workflows only run on the default branch. Each language is written independently: if every source fails for one language, that channel keeps its previous snapshot while the other channels still publish. If no language produces a usable snapshot, the workflow exits without committing.

The front-end detects static hosting automatically (`*.github.io`, `*.pages.dev`, `?static=1`, or `<html data-mode="static">`) and skips `/api/news` entirely:

1. `data/news-<lang>.json` — the latest scheduled snapshot.
2. `data/fallback-<lang>.json` — the bundled offline briefing, used only if the snapshot is missing.

The status pill shows **Latest snapshot** instead of **Live**, and a one-time notice explains that the briefing refreshes when a new snapshot is published.

### 4. Preview static mode locally

```bash
python3 -m http.server 8081
# then open http://localhost:8081/?static=1
```

`?static=1` forces snapshot mode without waiting for a deploy. Keep `python3 server.py` on port 8080 for live development; both modes can run at the same time.

### Refresh cadence

GitHub's scheduler is best-effort and can be delayed under load, so treat 30 minutes as a floor rather than a guarantee. To change it, edit the `cron` line in `.github/workflows/update-news.yml`. Shorter intervals do not make the site realtime — for genuinely live headlines you need the RSS proxy from `server.py` or a serverless equivalent.

Two client behaviours sit on top of the 30-minute publish:

- The main reader re-fetches its snapshot every **2 minutes**, but only while the tab is visible and playback is idle (not speaking or paused).
- The studio re-fetches **after it finishes a full pass** through the loaded stories, when auto-advance is on. A long-running stream therefore picks up the next snapshot without a page reload, while a studio with `advance=0` stays on its current list until Play or a language change.

On a recognised static host, static mode never calls `/api/news`; both refreshes re-read `data/news-<lang>.json` and fall back to `data/fallback-<lang>.json` only when no snapshot is available.

A custom domain hides the `*.github.io` hostname, so the page first tries `/api/news`, gets a 404 on GitHub Pages, and then falls back to the snapshots automatically. For a zero-request fallback, use `?static=1` in links or set `data-mode="static"` on the `<html>` element.

## Device voice troubleshooting (Linux)

The default studio voice does not use system voices, so this section only applies when a channel is set to **Use device voice**. On Linux the device speech chain is `speechSynthesis → speech-dispatcher → espeak-ng`. Chromium-based browsers do **not** connect to speech-dispatcher unless they are started with a flag, which is why they often report zero voices.

Check the system engine first:

```bash
spd-say -L | grep -i tamil   # should list Tamil voices
spd-say -l ta "வணக்கம்"       # should speak aloud
```

If `spd-say` works but ON says the browser cannot see any voices:

- **Firefox** works out of the box because it talks to speech-dispatcher directly.
- **Brave / Chrome / Edge / Vivaldi** must be launched with `--enable-speech-dispatcher`. Quit the browser completely first — the flag is ignored if a process is already running — then:

  ```bash
  brave-browser --enable-speech-dispatcher http://localhost:8080
  ```

  `./start-browser.sh` does this for you. To make it permanent, add the flag to the `Exec=` line of the browser's `.desktop` entry.

Once voices appear, choose one under **Voice & pace** in the player settings.

If `spd-say` fails too, install the engine:

```bash
sudo apt install speech-dispatcher speech-dispatcher-espeak-ng espeak-ng
```

espeak-ng ships a broad set of language voices, including Tamil and English, so most channels can be tested offline with it. They sound robotic but reliable; for more natural speech, use Chrome/Edge network voices where available, or switch back to the default studio voice described above.

If Tamil sounds rushed or clipped, open the studio panel and check two things: the **Voice** picker should show a neural/natural Google or Microsoft voice before the espeak variants, and **Speech pace** should stay at **Normal · 1.0×** (the Tamil baseline then produces an effective rate of 0.9×). Choose a slower pace if the anchor still clips long words. The studio already penalises speech-dispatcher `Tamil+Name` variants, but you can still pick the plain `Tamil` voice manually. On Linux, `espeak-ng` is intelligible rather than natural; a cloud or pre-rendered neural voice is the only way to get broadcast-quality Tamil from that engine.

## Files

```text
.
├── index.html          Static UI shell
├── studio.html         Full-screen 16:9 broadcast page for streaming
├── coi-serviceworker.js  Static-hosting COOP/COEP helper (threaded WASM, one guarded reload)
├── assets/app.js       Front-end news + TTS reader
├── assets/studio.js    Studio controller (scenes, wall screen, lower-thirds, layer visibility, TTS, actions)
├── assets/anchor.js    3D anchor: lip sync, gestures, actions, locomotion
├── assets/female_model.glb  Default rigged anchor model (ARKit blendshapes)
├── assets/male_model.glb    Optional male anchor model (ARKit blendshapes)
├── assets/languages.js Language registry + UI translations
├── assets/speech-text.js Sentence/abbreviation-aware speech chunking (reader, studio, worker)
├── assets/neural-tts.js   Studio-voice bridge: worker, AudioContext scheduling, progress
├── assets/tts-worker.js   Worker: Ninada loader (CDN + vendored), CacheStorage models, IndexedDB sentence audio cache, complete-sentence PCM buffers
├── assets/vendor/ninada/  Vendored Ninada 5.1.2 engine + ONNX Runtime WASM (MIT)
├── assets/styles.css   Design system and layout
├── assets/s-class.css  "The Signal Room" S-class reader redesign (loaded after styles.css)
├── assets/studio.css   Broadcast overlay styles
├── assets/on_news_bgm.flac  Looping studio background music
├── assets/favicon.svg  Site icon
├── server.py           RSS fetch/cache/parse server (live mode, CSP + COOP/COEP)
├── feeds.json          Curated source list (8 languages)
├── data/               Snapshots + last-resort offline briefings
├── tools/build_snapshot.py    Write data/news-<lang>.json
├── tools/refresh_fallback.py  Regenerate the offline briefings
├── tools/stream.sh     Headless Xvfb + Chromium + ffmpeg → YouTube RTMP
├── STREAMING.md        OBS and Oracle Cloud streaming guide
├── DEPLOYMENT.md       GitHub Pages deployment, custom domains, and launch checklist
├── DEVELOPMENT.md      Development history, architecture, and AI handoff guide
├── .github/workflows/update-news.yml  Scheduled snapshot refresh
├── start.sh            Convenience launcher
└── start-browser.sh    Launch a browser with speech support (Linux)
```

### Adding a language

1. `assets/languages.js` — add an `ON_LANGUAGES` entry, add the code to `ON_LANGUAGE_ORDER`, and add a full `I18N` block (copy `en` and translate; missing keys fall back to English).
2. `feeds.json` — add the same code with its RSS sources.
3. The studio voice needs a Ninada model for that language. Ninada publishes 12 languages (`sa`, `en`, `hi`, `kn`, `mr`, `bn`, `ta`, `te`, `ml`, `gu`, `pa`, `or`); check `https://huggingface.co/gnumanth/ninada/tree/main/onnx` before enabling a new channel. If no model exists, the channel still works through the device voice and Ninada's Klatt fallback.
4. Nothing else: `server.py`, `build_snapshot.py`, the snapshot workflow, the language menu, and the voice picker are all registry-driven. Run `python3 tools/build_snapshot.py` to publish the new channel.

## Privacy and attribution

ON reads public RSS summaries and links every story back to its publisher. Headlines and summaries remain the property of their respective publications. Static deployments fetch feeds from GitHub's runners; visitors' browsers never fetch RSS directly. They download the resulting JSON snapshots and may load preview images from publisher CDNs (with `referrerpolicy="no-referrer"`).

The first time a visitor plays a language, their browser downloads that language's voice model (about 22–28 MB) from Hugging Face and caches it locally. Synthesised sentence audio is also cached locally in IndexedDB (`on-ninada-audio-v1`, up to 24 MB / 600 entries) so replays do not need to re-run the model. The model request carries the visitor's IP to Hugging Face; no story text or listening history is sent. The engine version check goes to jsDelivr. If you need to avoid third-party requests entirely, select **Use device voice**, or self-host the two model files and point `assets/tts-worker.js` at them.
