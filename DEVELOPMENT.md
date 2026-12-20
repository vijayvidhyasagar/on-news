# ON — Development History & Handoff Guide

> **Audience:** contributors, maintainers, and AI coding agents who need to understand how ON was built, why it works the way it does, and how to continue safely.
>
> **Status:** working prototype with a multilingual news reader, a procedural 3D anchor, a full-screen streaming studio, and both live-server and static GitHub Pages deployments.
>
> **Last updated:** 2026-12-20
>
> **Naming:** ON stands for **Open News Network**. Visible copy, channel labels, and internal identifiers all use the ON namespace: `on.lang`, `on.theme`, `on.player.preferences.v1`, `on-studio-voices`, `on.anchor.autostart`, `ON_LANGUAGES`, `ON_LANGUAGE_ORDER`, `window.__onAnchor`, `ONHandler`, and the `on-*` tooling names.

This file is the canonical development record. [README.md](README.md) explains how to use the site; [STREAMING.md](STREAMING.md) explains how to put it on YouTube. This document explains how the pieces fit together, what has already been tried, and what remains.

## Contents

- [0. How to read this document](#0-how-to-read-this-document)
- [1. Project at a glance](#1-project-at-a-glance)
- [2. Running and verifying the current build](#2-running-and-verifying-the-current-build)
- [3. Development history and checkpoints](#3-development-history-and-checkpoints)
- [4. Architecture](#4-architecture)
- [5. News pipeline and data contracts](#5-news-pipeline-and-data-contracts)
- [6. Main reader internals](#6-main-reader-internals-assetsappjs)
- [7. 3D anchor internals](#7-3d-anchor-internals-assetsanchorjs)
- [8. Studio internals](#8-studio-internals-studiohtml-assetsstudiojs-assetsstudiocss)
- [9. Deployment, security, and streaming](#9-deployment-security-and-streaming)
- [10. Decisions log](#10-decisions-log)
- [11. Known limitations](#11-known-limitations)
- [12. Testing playbook](#12-testing-playbook)
- [13. Extension guides](#13-extension-guides)
- [14. Roadmap](#14-roadmap)
- [15. Conventions and invariants](#15-conventions-and-invariants)
- [16. AI agent handoff checklist](#16-ai-agent-handoff-checklist)
- [17. Glossary](#17-glossary)

---

## 0. How to read this document

- **Sections 1–3** are the orientation and chronological history.
- **Sections 4–9** are the architecture and internals.
- **Sections 10–12** are decisions, limitations, and testing.
- **Sections 13–17** are the extension guide, roadmap, conventions, and AI handoff checklist.

Two caveats before using this as a precise audit trail:

1. **There is no Git history in the original workspace.** At the time of writing, the project directory was not a Git repository and the environment had no `git` binary. The checkpoints below were reconstructed from file modification times, the current source, and the development session record. They describe real work, but phase boundaries and early dates are approximate.
2. **Checkpoints are behavioural, not commit hashes.** Each one lists how to verify it. If you are reading this in a Git repository, map the checkpoints to commits as you like, but do not assume the IDs correspond to tags.

---

## 1. Project at a glance

| Area | Current state |
| --- | --- |
| Product | ON (Open News Network), a listen-first multilingual news site |
| Channels | 8: Tamil `ta`, English `en`, Hindi `hi`, Telugu `te`, Malayalam `ml`, Kannada `kn`, Bengali `bn`, Marathi `mr` |
| UI | Fully translated per channel; Tamil leads the language order |
| Reader | Studio voice (Ninada WASM/ONNX) by default, with device `speechSynthesis` as a per-channel fallback; chunking, voice selection, speed control, auto-advance |
| Studio voice | In-browser 24 kHz Ninada neural voice for all eight channels, female default / male optional, one cached model per language and device tier |
| 3D anchor | Selectable female (default) or male rigged avatar with ARKit blendshapes, procedural lip sync, gestures, locomotion, camera shots; runtime swaps preserve pose, speech, and placement |
| Studio | `studio.html`, a 16:9 broadcast page with selectable scenes, wall screen, lower-third, speech subtitles, ticker, LIVE bug, clock, click-only controls (including anchor model), green-screen and bare modes |
| Live backend | `server.py`, dependency-free Python RSS proxy + static server |
| Static backend | `data/news-<lang>.json` snapshots written every 30 minutes by GitHub Actions |
| Offline data | `data/fallback-<lang>.json`, used when no snapshot is available |
| 3D dependencies | three.js `0.170.0` and `GLTFLoader` from jsDelivr, imported as ES modules |
| Model | `assets/female_model.glb` (default, 17,810,184 bytes / ~17.8 MB) and `assets/male_model.glb` (11,527,588 bytes / ~11.5 MB); both share a 73-joint skeleton and ARKit blendshape names, 0 animation clips; only female has extra `earring`/`haircut` nodes |
| Build step | None. Static files, classic scripts, and native ES modules. |
| Deployment | GitHub Pages (static), or any host running `server.py` (live) |
| Streaming | OBS window capture or headless Xvfb + Chromium + ffmpeg; see `STREAMING.md` |

### What "done" means in this project

ON deliberately optimises for:

- **Zero build and zero npm dependencies.** Anyone can serve the directory with Python.
- **Graceful degradation.** No CDN, no WebGL, no voice, or no snapshot should still produce a usable page.
- **Tamil-first editorial identity**, without making the other seven channels second-class.
- **Broadcast-safe motion.** The anchor may gesture, walk, or celebrate, but should never look like a game character on air.
- **A static deployment that stays current.** GitHub Actions fetches RSS; browsers download snapshots and may load preview images from publisher CDNs, but never fetch feeds directly.

---

## 2. Running and verifying the current build

### Live mode (RSS proxy)

```bash
cd /path/to/on-news
python3 server.py
# open http://127.0.0.1:8080/
# open http://127.0.0.1:8080/studio.html
```

`PORT` and `HOST` are configurable; defaults are `8080` and `0.0.0.0`.

### Static mode (GitHub Pages behaviour)

```bash
python3 -m http.server 8081
# open http://127.0.0.1:8081/?static=1
# open http://127.0.0.1:8081/studio.html?static=1
```

Both servers can run at the same time. Static mode skips `/api/news` and reads `data/news-<lang>.json`, then `data/fallback-<lang>.json`.

### Useful URLs

| URL | Purpose |
| --- | --- |
| `/?anchorDebug=1` | Exposes `window.__onAnchor` on the start page |
| `/?static=1&anchorDebug=1` | Same, but with static snapshots |
| `/studio.html` | Full studio, autoplay off, start curtain visible |
| `/studio.html?autoplay=1&controls=0&shot=wide` | Unattended broadcast-style start |
| `/studio.html?scene=teal` | Teal studio backdrop with matching screen glow |
| `/studio.html?green=1` | Chroma-key background for OBS |
| `/studio.html?bare=1` | Presenter only, no overlays or controls |
| `/studio.html?actions=0&advance=0` | Manual, motion-free testing |
| `/studio.html?lang=ta&rate=0.9` | Language and pace-multiplier override (Tamil baseline `0.9` still applies) |
| `/studio.html?stream=1` | Capture-safe stream mode: auto-start, no stage-click panel, hidden cursor/status |
| `/studio.html?override=1&obreak=1&otopic=…` | Restores an Override-desk topic on air |
| `/studio.html?brand=1&brandName=Metro&accent=%232f80ed` | Branded top bar, watermark, and accent |
| `/studio.html?photo=1&qr=1&sponsor=1&offline=1` | Photo background, social card, sponsor bumper, and offline card |
| `/studio.html?rundown=1&tickerSpeed=150&hold=12` | Rundown editor with faster ticker and a 12-second global hold |
| `/studio.html?looks=1&look=breaking` | Breaking-desk look preset (scene, template, subtitles, accent) |

### Local environment caveats seen during development

- Headless Chromium reported **0 speech voices** and forced reduced-motion settings. Real speech and full-amplitude gestures must be checked in a normal desktop browser.
- The workspace snapshots were generated on **2026-11-15** and were stale by the time this document was written. GitHub Actions refreshes them after deployment.
- `tools/stream.sh` was syntax-checked with `bash -n` but could not be executed here because Xvfb and Chromium were not installed.
- A YouTube RTMP stream key and an Oracle Cloud instance were not available for end-to-end streaming tests.

---

## 3. Development history and checkpoints

### 3.1 Timeline

| ID | Approx. date | Theme | Outcome |
| --- | --- | --- | --- |
| C0 | on or before 2026-11-14 | Foundation | Static news UI, Python RSS server, live briefing, fallback data |
| C1 | 2026-11-14 → 2026-11-15 | Multilingual expansion | Eight channels, translated UI, per-language feeds, voices, queues |
| C2 | by 2026-11-30 | Reader hardening | Sentence chunking, voice scoring, retries, auto-advance, progress, themes |
| C3 | 2026-11-15 | Optional neural voice | In-browser MMS/VITS voice for five languages via Transformers.js |
| C4 | 2026-11-15 | Static deployment | Snapshot builder, 30-minute workflow, GitHub Pages mode |
| C5 | 2026-11-30 | 3D anchor | Lazy three.js stage, ARKit lip sync, gestures, idle life, orb fallback |
| C6 | 2026-12-01 | Anchor correctness | World-space bone aiming, framing fixes, Indic matras, autoplay CTA |
| C7 | 2026-12-01 | Motion system | Leg posing, locomotion, action library, camera shots, studio mode |
| C8 | 2026-12-01 | Broadcast studio | `studio.html`, overlays, operator controls, green/bare modes |
| C9 | 2026-12-01 | Streaming production | OBS/Oracle/YouTube guide and headless `stream.sh` |
| C10 | 2026-12-01 | Handoff | This document, cross-links, verification notes |
| C11 | 2026-12-01 → 2026-12-02 | Studio layout polish | Compact lower-third, wider presenter offset, seamless always-visible ticker |
| C12 | 2026-12-02 | Studio customisation | Full headlines, presenter size/align/level, card size/align/level |
| C13 | 2026-12-02 | Studio voice clarity | Per-language pace baseline, neural-voice scoring, voice/pace controls, test voice |
| C14 | 2026-12-03 | Playback and image reliability | Reliable pause/resume, always-visible main-page photos, studio story images |
| C15 | 2026-12-04 | Studio scenes and wall screen | Six selectable backdrops, right-side photo screen, lower-third photos removed, Firefox verification |
| C16 | 2026-12-05 | Studio action set | Four new poses, sixteen action buttons, full live action rotation, Firefox verification |
| C17 | 2026-12-05 | Captions and capture-safe controls | Uncropped wall-screen photos, speech subtitles, click-only operator panel, Firefox verification |
| C18 | 2026-12-06 | Speech continuity and live sources | Sentence-aware chunk gaps, source-prefix spacing, dead/frozen feed replacement, full feed audit |
| C19 | 2026-12-06 | Studio cycle refresh | Finish loaded stories, re-fetch snapshot/API, wait for Play when paused, static-host verification |
| C20 | 2026-12-06 | Start curtain race | Go live clicked during the first load no longer reappears dead; retry after a failed load works |
| C21 | 2026-12-06 | ON rebrand and studio entry | Visible brand is ON (Open News Network); channels are `ON` + native script; ON Studio button added to the main header |
| C22 | 2026-12-07 | Internal ON namespace | Storage keys, globals, anchor API, handler class, workflow bot, and tooling names all migrated from the old name to `on`/`ON` |
| C23 | 2026-12-07 | Studio background music and levels | Looping BGM with on/off, separate speech/music volume, keyboard toggle, and URL parameters |
| C24 | 2026-12-07 | Production and deployment audit | GitHub Pages guide, subpath/custom-domain verification, partial snapshot publishing, static-mode parity, copy and path cleanup |
| C25 | 2026-12-07 | Region-aware language selection | Geo-IP region mapping with browser/English fallback, `?lang=`/`?geo=0`, 24-hour cache, studio English default |
| C26 | 2026-12-08 | Abbreviation-aware speech chunking | Shared sentence splitter keeps `T.V.K`, initials and Indic abbreviations in one utterance; per-language reader chunk cap |
| C27 | 2026-12-08 | Studio layer visibility | Independent show/hide for anchor + subtitles, story/next cards, and image screen; `anchor=0`/`cards=0`/`screen=0` |
| C28 | 2026-12-08 → 2026-12-09 | Studio compositing and mobile controls | Green-screen keeps the image screen; grouped scrollable panel with presets; phone-safe player and studio layouts |
| C29 | 2026-12-09 | Direct studio placement | Arrange mode with draggable/resizable presenter and story-card frames, safe guides, keyboard nudging, copy link, and URL-backed offsets |
| C30 | 2026-12-10 | Expanded Arrange targets | Image screen, next card, subtitles, ticker, top bar, and watermark added to the target picker; width/height/uniform resize strategies and URL-backed placement for all eight layers |
| C31 | 2026-12-10 | Optional studio features | Twelve URL-backed features with per-feature checkboxes: stream mode, manual override, ducking, branding, rundown, lower-third templates, full-bleed photo, QR/social card, sponsor slot, offline card, subtitle styles, and look presets |
| C32 | 2026-12-11 | Spoken overrides | Manual override reads the localized breaking cue, headline, and summary with the channel voice; pause/resume, re-read, clear-to-story, and `obreak=1` restore are covered |
| C33 | 2026-12-12 | Override desk and enlarged media | Multi-topic desk with per-topic text, uploaded/remote image or video, wall-screen media, one full-screen media moment after each read, optional video sound, pause/resume, IndexedDB persistence, and `otopic` restore |
| C34 | 2026-12-15 | Default studio voice | Ninada WASM/ONNX becomes the default reader and studio engine for all eight channels, with vendored runtime, CDN auto-update, per-language Hugging Face models, worker synthesis, progress, female/male voices, and device-voice fallback |
| C35 | 2026-12-16 | Override auto-return and split operator tabs | Override desk hands back to the next regular story automatically after its read and media moment; panel split into Broadcast / Voice & audio / Studio / Override desk; legacy single-banner override removed |
| C36 | 2026-12-17 | S-class reader redesign ("The Signal Room") | New `assets/s-class.css` broadcast-observatory skin on a strict 60-30-10 palette, dark console panels in both themes, scroll-progress signal spine, bento news mosaic, default dark theme, verified across themes, breakpoints, and eight languages |
| C37 | 2026-12-17 | Production-readiness QA pass | End-to-end reader/static/edge/offline/responsive/contrast verification; settings dialog focus + Escape, 24px tap targets, AA text contrast in both themes, light hero accent and dock opacity |
| C38 | 2026-12-18 | Selectable anchor models | Female default and male avatar GLBs, runtime model swapping with state preservation, reader preference and settings select, studio Presenter select and URL restore |
| C39 | 2026-12-19 | Complete-sentence Ninada playback | Worker splits with the shared splitter, protects periods from the engine, buffers all PCM per sentence into one buffer; reader/studio keep dotted tokens intact and continuous intra-sentence audio; player lookahead flush-timer fix |
| C40 | 2026-12-19 | TTS speed on low-end devices | Threaded WASM under COOP/COEP (live headers + static COI service worker), mobile-tier `singleThread` streaming window tune, persistent Int16 sentence-audio cache in IndexedDB with LRU caps and cache-hit engine bypass |
| C41 | 2026-12-20 | Complete read audit and playback fixes | Short-sentence grouping, sentence-offset pause/resume of only the interrupted group, audible-start clause callbacks, voice-load dedupe/cancellation, studio `chunkSpeaking` progress/staging, balanced long-sentence splits, anchor render-rate cap; real-model reader/studio, all-language, reload-persistence, and 390 px layout checks |

---

### C0 — Foundation: static shell + RSS server

**Goal:** publish a listen-first news briefing without a framework, build step, or database.

**Delivered**

- `index.html` with hero, on-air panel, story list, listen queue, source filter, source health, player dock, settings panel, and footer.
- `assets/styles.css` design system with dark/light themes and responsive layout.
- `assets/app.js` classic-script reader: fetch, normalise rendering, queue, speech, storage, filters, pagination.
- `server.py`: static file server plus `/api/news` and `/api/health`, parallel feed fetching, normalisation, deduplication, per-source limits, and a short cache.
- `feeds.json` as the single source configuration.
- `data/fallback-<lang>.json` so the UI can be demonstrated without the server.
- `start.sh` and `start-browser.sh` for Linux convenience.

**Key files:** `index.html`, `assets/app.js`, `assets/styles.css`, `server.py`, `feeds.json`, `data/fallback-*.json`

**Verification**

```bash
python3 server.py
curl -s 'http://127.0.0.1:8080/api/health' | python3 -m json.tool
curl -s 'http://127.0.0.1:8080/api/news?lang=ta' | python3 -m json.tool | head -40
```

Open the start page; the top story, queue, source list, and player should render. With no network, the fallback data should still render.

**Notes**

- The server is intentionally dependency-free. Do not introduce Flask/FastAPI without a strong reason; the current design runs on a bare Python 3 install.
- Feed parsing uses `xml.etree.ElementTree`, with per-feed error isolation. One broken publisher must not take down the briefing.

---

### C1 — Eight language channels and full UI translation

**Goal:** make every channel feel native rather than an English page with translated headlines.

**Delivered**

- `assets/languages.js` became the registry for language metadata and all interface copy.
- `ON_LANGUAGES` entries for all eight codes with `nativeLabel`, `englishLabel`, `htmlLang`, `speechLang`, `voicePrefix`, and `charsPerSecond`.
- `ON_LANGUAGE_ORDER = ['ta', 'en', 'hi', 'te', 'ml', 'kn', 'bn', 'mr']`.
- Full `I18N` blocks for each language: page title, hero, player labels, queue, source-health copy, settings, warnings, toasts, footer.
- Per-language voice selection, saved per language in player preferences.
- Language switching updates the document language, UI strings, feed fetch, voice list, and anchor language.
- `window.ON_LANGUAGES` and `window.ON_LANGUAGE_ORDER` were exposed because classic-script globals are not visible to the ES-module anchor.

**Key files:** `assets/languages.js`, `assets/app.js`, `index.html`, `feeds.json`

**Verification**

1. Switch through all eight languages in the menu.
2. Confirm the page title, hero, buttons, player labels, queue, source section, and footer are in the selected language.
3. Confirm headlines and source names come from that language's feeds.
4. Confirm the voice picker lists voices for that language or shows the no-voice warning.

**Notes**

- `ta` leads the order and the studio defaults to English. The start page resolves the channel as: `?lang=` → saved manual choice → cached geo-IP → live geo-IP (state/region mapped to a channel) → browser preferred language → English. The lookup is skipped once a manual choice is saved; `?geo=0` disables it for a visit. This keeps regional visitors on their own channel without forcing Tamil on non-Tamil visitors.
- Missing translation keys fall back to English. When adding a language, copy the English block and translate every key; do not leave partial blocks.

---

### C2 — Reader hardening: chunking, voice choice, recovery

**Goal:** make long, multilingual speech reliable in real browsers.

**Delivered**

- Sentence-sized chunking via `assets/speech-text.js`: dotted initials and abbreviations (`T.V.K`, `U.S.`, `Dr.`, `p.m.`, `தி.மு.க.`) stay inside one sentence, Indic dandas are recognised, and a per-language cap (about 12 seconds, roughly 115–176 characters) avoids Chromium dropping long utterances while keeping most sentences whole. The studio uses the same splitter with its own profile limits.
- Locale-aware voice ranking (`scoreVoice`): exact language match, local voices, neural/natural names, deduplication of names like `Tamil+Adam`.
- Saved preferences in `localStorage` under `on.player.preferences.v1`: per-language rate, voice URI, and engine (`system` or `offline`), plus auto-advance.
- Retry-once behaviour when a voice fails, then a visible warning rather than silent failure or a frozen player.
- Progress tracked by character count, not by story count.
- Auto-advance, previous/next, stop, speed control, theme persistence (`on.theme`), and language persistence (`on.lang`).
- Voice-list refresh on `voiceschanged`, with a delayed retry for Chromium's initially empty list.
- Autostart attempt once per tab session (`sessionStorage['on.anchor.autostart']`), a 6.5-second watchdog, and a **Tap to hear the anchor** CTA when speech is blocked or a voice dies.
- Source filters, source-health cards, pagination (`PAGE_SIZE = 9`), and a 2-minute auto-refresh in live mode that only runs when the tab is visible and playback is idle.

**Key files:** `assets/app.js`, `index.html`

**Verification**

- Start a story, let it cross several chunks, and confirm the progress bar advances smoothly.
- Change speed mid-briefing; the next chunk should use the new rate.
- Choose a voice, reload, and confirm the choice persists for that language.
- Deny or block speech; the CTA should appear and a tap should recover.
- In live mode, leave the page idle and visible for more than two minutes and confirm the briefing refreshes; it must skip the refresh while speaking or paused.

**Notes**

- The CTA is not cosmetic. Browser autoplay policy is the main reason a news site appears "broken" on first visit.
- Do not replace chunking with one long utterance. It will regress on Chromium network voices.

---

### C3 — Optional offline neural voice

> **Historical.** This engine was replaced by Ninada in C34 and `assets/offline-tts.js` was removed. The section is kept to explain the earlier design; see C34 for current behaviour.

**Goal:** give devices with no usable system voice a natural-sounding, fully client-side option.

**Delivered**

- `assets/offline-tts.js` with lazy Transformers.js loading from jsDelivr.
- MMS VITS ONNX checkpoints for `en`, `ta`, `hi`, `bn`, `kn`; about 38 MB per language, downloaded on demand and cached by the browser.
- Per-language engine preference: `system` by default, `offline` opt-in.
- Chunked synthesis so playback can start before the whole story is rendered.
- "Preparing audio…" state and progress based on audio time.
- CSP updates in `server.py`: `wasm-unsafe-eval`, jsDelivr, Hugging Face hosts, `blob:` for audio and model textures.
- Licence warning: the MMS checkpoints are **CC-BY-NC 4.0** (non-commercial) and are not bundled with the repository.

**Key files:** `assets/offline-tts.js`, `assets/app.js`, `server.py`, `README.md`

**Verification**

- Select the offline engine for Tamil, play a story, and confirm the first chunk starts after model download.
- Reload and confirm the browser reuses its cached model files.
- Confirm Telugu, Malayalam, and Marathi show "not available yet" rather than failing silently.
- Check the browser console for CSP violations when serving through `server.py`.

**Notes**

- This is a **fallback**, not the default. System voices are free, instant, and native to the platform.
- On GitHub Pages there are no COOP/COEP headers, so Transformers.js runs single-threaded. Expect slow first playback on low-end CPUs.
- Do not bundle the checkpoints into the repository. The download size and licence make that a bad trade.

---

### C4 — Static snapshots and GitHub Pages

**Goal:** deploy the whole site without a persistent Python process.

**Delivered**

- `tools/build_snapshot.py` reuses the server's parser and writes one compact `data/news-<lang>.json` per language.
- Snapshot fields: `staticSnapshot: true`, `snapshotGeneratedAt`, plus the normal briefing payload.
- `.github/workflows/update-news.yml`: every 30 minutes and on manual dispatch; fails without committing if every source fails for a language, preserving the last good snapshot.
- Workflow commits with `[skip ci]` and `on-news-bot` identity.
- Front-end static-mode detection: `?static=1`, `*.github.io`, `*.pages.dev`, or `file:`.
- Fallback order: `/api/news` (live only) → `data/news-<lang>.json` → `data/fallback-<lang>.json`.
- Status pill switches from **Live** to **Latest snapshot**, with a one-time explanation.
- `.nojekyll` to stop GitHub from processing asset paths.

**Key files:** `tools/build_snapshot.py`, `.github/workflows/update-news.yml`, `assets/app.js`, `assets/studio.js`, `data/`, `.nojekyll`

**Verification**

```bash
python3 tools/build_snapshot.py
python3 -m http.server 8081
# open http://127.0.0.1:8081/?static=1
```

Check that the status pill says snapshot, the story count is non-zero for every language, and the network panel never calls `/api/news`.

**Snapshot counts at the last recorded build (2026-11-15T10:03Z)**

| Language | Articles | Sources (ok/total) |
| --- | ---: | ---: |
| Tamil `ta` | 70 | 5/6 |
| English `en` | 80 | 7/7 |
| Hindi `hi` | 76 | 6/6 |
| Telugu `te` | 80 | 6/6 |
| Malayalam `ml` | 52 | 4/5 |
| Kannada `kn` | 76 | 6/6 |
| Bengali `bn` | 69 | 5/5 |
| Marathi `mr` | 66 | 5/5 |

Fallback briefings contain 60 stories per language, except Malayalam at 52.

**Notes**

- GitHub's scheduler is best-effort. Thirty minutes is a floor, not a guarantee.
- Static mode is not realtime. If genuinely live headlines matter, keep the RSS proxy or replace it with a serverless equivalent.
- Snapshot generation imports `server.py` directly. Keep `build_briefing()` usable without a running HTTP server.

---

### C5 — 3D anchor integration on the start page

**Goal:** replace the abstract orb with a presenter who reads the briefing, without breaking the site when WebGL or the CDN is unavailable.

**Delivered**

- `assets/model.glb` originally served locally (superseded in C38 by `assets/female_model.glb` and `assets/male_model.glb`); three.js and `GLTFLoader` imported lazily from jsDelivr `0.170.0`.
- Anchor stage markup and CSS in `index.html` and `assets/styles.css`: canvas, loader, fallback orb, CTA chip.
- `assets/app.js` anchor bridge: lazy `import()`, mount, language sync, chunk start/sync/finish, pause/resume/stop, CTA visibility.
- Procedural life: blinking, eye saccades, breathing, sway, entrance lift, smile/brow micro-expression.
- ARKit viseme driving and gesture library, authored as world-space bone directions.
- Graceful fallback: if the CDN, WebGL, or model fails, the orb stays and the reader continues.
- Reduced-motion handling: gestures still play at half amplitude rather than disappearing.
- `?anchorDebug=1` inspection hook, inert without the query parameter.

**Key files:** `assets/anchor.js`, `assets/app.js`, `index.html`, `assets/styles.css`, `assets/female_model.glb` / `assets/male_model.glb` (originally `assets/model.glb`; superseded in C38)

**Verification**

- Load the start page, press Listen, and confirm the mouth moves while speech plays.
- Disconnect the network or block jsDelivr; the orb should remain and the briefing should still read.
- Enable reduced motion; the anchor should calm down but still gesture.
- With `?anchorDebug=1`, confirm `window.__onAnchor.snapshot().ready` becomes true.

**Model facts that shaped the implementation**

| Property | Value |
| --- | ---: |
| File size | 11,528,232 bytes (~10.99 MiB / 11.5 MB) |
| Nodes | 84 |
| Meshes | 10 |
| Skins | 1 |
| Skin joints | 73 |
| Animations | 0 |
| Materials | 10 |
| Textures / images | 15 / 15 |
| Morph targets | 29, 51, and 4 across three meshes |

The 51-target mesh contains the full ARKit face set (`jawOpen`, `mouthFunnel`, `mouthPucker`, `mouthStretchLeft/Right`, `mouthUpperUpLeft/Right`, `mouthLowerDownLeft/Right`, eye and brow shapes, and so on). The model is Ready Player Me-style, with a humanoid skeleton and complete finger chains.

**Why everything is procedural:** the GLB has zero animation clips. Any "animation" must be generated by rotating bones, blending morph targets, and moving the root in JavaScript.

---

### C6 — Anchor correctness pass

**Goal:** fix the failures that made the first anchor look broken rather than stylised.

**Problems found and fixed**

- **Bone aiming fought the bind pose.** Local-space rotations produced twisted or inverted arms. The fix was to aim bones at world-space directions while preserving each bone's bind twist; gestures are now defined as world-space vectors.
- **Framing was inconsistent across screens.** Camera height, width, and look-at values were consolidated into `SHOTS`, and `resize()` applies them consistently.
- **Indic matras were invisible to lip sync.** Consonant-only classification left Tamil, Hindi, Telugu, Malayalam, Kannada, Bengali, and Marathi mouths nearly closed. Dependent vowel signs are now classified by Unicode range into `open`, `wide`, `round`, or `rest`.
- **Autoplay failure stranded the page.** The watchdog timed out and left a "speaking" state with no sound. It now returns to a clean stopped state and shows the CTA.
- **Dead code and unused gesture paths** were removed to keep the action engine comprehensible.

**Key files:** `assets/anchor.js`

**Verification**

- In each of the eight languages, play a story and watch the mouth for open, wide, round, and closed shapes. Tamil and Bengali are the best stress tests because of their matras.
- Check the anchor is centred and fully visible at desktop, laptop, and narrow widths.
- Block autoplay and confirm the CTA appears within about 6.5 seconds and recovers on tap.

**Notes**

- World-space aiming is the single most important invariant in `anchor.js`. Reverting to naive local Euler rotations will reintroduce the twisted-arm bug.
- If you add a new language, its `charsPerSecond` value directly affects lip-sync timing. Tune it against real speech.

---

### C7 — Locomotion, actions, and camera shots

**Goal:** let the presenter walk, run, and perform broadcast-appropriate actions without baked clips, while staying on mark.

**Delivered**

- `LEG_BONES` and procedural leg posing (`UpLeg`, `Leg`, `Foot`) for walk and run.
- Root motion with smoothstep easing for locomotion; damped return to the mark for poses.
- `SHOTS` with `close`, `medium`, and `wide` framing.
- `ACTIONS`: pose actions from the gesture library and locomotion actions (`walk`, `run`, `walkIn`, `runIn`, `walkOut`, `runOut`).
- `SPEECH_GESTURES`: the subset of gestures used while reading; celebratory and stretch poses are excluded from speech.
- Auto-action scheduling in studio mode: poses while speaking, occasional walk/run between stories, every 20–44 seconds.
- Soft ground shadow that follows the root and can be hidden for chroma key.
- Public API for actions, shots, studio mode, auto-actions, green screen, reset, and state queries.
- Debug snapshot extended with action, shot, studio mode, auto-actions, root X, leg directions, and on-screen hand/foot positions.

**Key files:** `assets/anchor.js`

**Verification**

```js
const a = window.__onAnchor.api;
a.playAction('walkIn');       // should start off-screen right and finish at x = 0
a.playAction('wave');         // should return to x = 0 even if walk was interrupted
a.playAction('run');          // legs and arms should swing
a.setShot('close');           // feet leave frame
a.setShot('wide');            // feet return
a.setGreenScreen(true);       // floor shadow disappears
```

Check `window.__onAnchor.snapshot()` for `rootX`, `legs`, and `screen` positions.

**Bugs fixed during this checkpoint**

- `walkIn` and `runIn` initially started at the mark and walked away from centre. They now set `model.position.x` to `fromX` (1.15 for walk, 1.35 for run) before easing to zero.
- An interrupted walk could leave the anchor off-centre. Pose actions now set `rootX = 0` and glide back.
- Auto-actions initially included `walkIn`/`runIn`, which made the presenter teleport between stories. Auto-actions now use only in-place `walk` and `run`; entrances are reserved for the broadcast open and manual controls.

**Action table**

| Action | Type | Default duration | Behaviour |
| --- | --- | ---: | --- |
| `walk` | locomotion, in place | 2.8 s | Legs and arms swing; root stays put |
| `run` | locomotion, in place | 1.9 s | Faster, larger leg swing and knee bend |
| `walkIn` | locomotion | 2.6 s | Starts at `x = 1.15`, ends at `x = 0` |
| `runIn` | locomotion | 1.9 s | Starts at `x = 1.35`, ends at `x = 0` |
| `walkOut` | locomotion | 2.4 s | Starts at current position, ends at `x = 1.15` |
| `runOut` | locomotion | 1.7 s | Starts at current position, ends at `x = 1.35` |
| `wave` | pose | 2.8 s | Right-hand greeting |
| `point` | pose | 2.2 s | Points right toward a graphic |
| `pointLeft` | pose | 2.2 s | Points left |
| `present` | pose | 2.4 s | Both hands open toward camera |
| `sporty` | pose | 2.3 s | Both fists raised in light celebration |
| `stretch` | pose | 2.8 s | Overhead stretch |

C16 adds `waveLeft`, `weigh`, `chop`, and `explain`; see that checkpoint for the current set.

**Gesture library**

`openBoth`, `openRight`, `weigh`, `pointRight`, `pointLeft`, `chopRight`, `explainLeft`, `waveRight`, `sporty`, `stretch`, `present`. C16 adds `waveLeft`.

`SPEECH_GESTURES` excludes the wave gestures, `sporty`, and `stretch`, so the presenter does not wave or celebrate mid-sentence.

**Camera shots**

| Shot | Camera height | Frame height | Camera Y | Look Y | Use |
| --- | ---: | ---: | ---: | ---: | --- |
| `close` | 1.3 | 1.2 | 1.5 | 1.38 | Face/upper body; feet off-screen |
| `medium` | 1.78 | 1.6 | 1.4 | 1.16 | Default interview framing |
| `wide` | 2.24 | 2.05 | 1.2 | 0.98 | Full body, locomotion visible |

---

### C8 — Full-screen studio page

**Goal:** turn the anchor into a streamable news channel rather than a demo embedded in the article page.

**Delivered**

- `studio.html`: 16:9 stage with anchor, LIVE bug, language pill, clock, date, lower-third, story index, next-story card, ticker, watermark, start curtain, control panel, and status line.
- `assets/studio.css`: broadcast layout, safe margins, responsive scaling, lower-third animation, green-screen mode, bare mode, idle cursor hiding.
- `assets/studio.js`: independent news loader, language switching, anchor mount, speech flow, lower-thirds, progress, auto-advance, controls, keyboard shortcuts, URL synchronisation.
- `studioLink` footer link on the start page, translated in all eight languages.
- Studio language menu derived from `ON_LANGUAGE_ORDER`.
- Static-mode detection matching the main app, so the studio also works on GitHub Pages.
- Green-screen mode sets `#00b140`, hides the floor shadow, and removes the studio background.
- Bare mode hides all overlays and controls for a clean presenter feed.
- Operator panel with language, shot, one-click actions, auto-actions, green screen, auto-advance, pause, next, and hide.
- Auto-hiding controls after 4.5 seconds of inactivity. (C17 replaced this with a click-only panel that stays open until dismissed.)

**Key files:** `studio.html`, `assets/studio.css`, `assets/studio.js`, `assets/languages.js`, `index.html`

**Verification**

- Open `studio.html`, click **Go live**, and confirm the curtain lifts, the lower-third appears, and the first story is read.
- Switch all eight languages; the overlays and headlines should update and the ticker should rebuild.
- Use every action button; the anchor should perform it and return to a broadcast pose.
- Toggle green screen and bare mode and confirm no overlay or shadow remains.
- Press `Space`, `N`, `G`, `H`, `C`, and `1`–`8`.
- With `autoplay=1`, confirm the broadcast starts without a click when a voice exists.
- With no voices, confirm it continues as a silent visual bulletin and still advances.

**Studio URL parameters**

| Parameter | Values | Default | Effect |
| --- | --- | --- | --- |
| `lang` | `ta, en, hi, te, ml, kn, bn, mr` | `ta` | Channel |
| `shot` | `wide, medium, close` | `wide` | Camera framing |
| `anchorModel` | `female, male` | `female` | 3D presenter avatar; invalid values fall back to female and are stripped |
| `green` | `1` | off | Chroma-key background |
| `bare` | `1` | off | Presenter only |
| `autoplay` | `1` | off | Start without a click |
| `controls` | `0` | on | Never show operator panel |
| `actions` | `0` | on | Disable automatic actions |
| `advance` | `0` | on | Stop after the last story |
| `rate` | `0.6`–`1.6` | `1` | Pace multiplier; the language baseline still applies |
| `music` | `0` | on | Turn the studio background music off |
| `musicVolume` | `0`–`1` | `0.3` | Background-music level |
| `speechVolume` | `0`–`1` | `1` | Spoken-news level |
| `static` | `1` | auto | Force snapshot mode |
| `anchorDebug` | any value | off | Expose `window.__onAnchor` |

**Keyboard shortcuts**

| Key | Action |
| --- | --- |
| `Space` | Pause / resume |
| `N` or `ArrowRight` | Next story |
| `G` | Toggle green screen |
| `M` | Toggle background music |
| `H` | Hide controls |
| `C` | Show controls |
| `1`–`8` | Switch to the nth language in `ON_LANGUAGE_ORDER` |

**Studio speech flow**

1. `loadNews()` tries `/api/news` in live mode, then `data/news-<lang>.json`, then `data/fallback-<lang>.json`.
2. Stories are filtered for a title and capped at 60.
3. `showStory(index)` updates the lower-third, next card, ticker, and source tag, then calls the speech path.
4. The story is split at sentence boundaries using the language's `maxChunk` (see C13; English stays at 150, Tamil at 110).
5. Each sentence is spoken by `speakNeuralChunk()` through Ninada by default, with `speakChunkDevice()` (`speechSynthesis`) as the fallback, at the operator rate. The device path applies the language baseline and resyncs the anchor from `onboundary`; the neural path resyncs through `onStart`. Sentence-ending chunks use the full pause; chunks continuing a split long sentence use at most 45 ms.
6. If speech is unavailable or a voice fails, the studio continues in silent mode: the progress bar is driven by an estimated duration, and the story still advances.
7. There is a hard-stop watchdog at `1.8 × estimated duration + 8 seconds` to prevent a stuck story.
8. After the last story, it loops unless `advance=0`.

**Notes**

- The studio is a separate page because the article page's hero, queue, and player chrome are wrong for a broadcast. Do not try to make one page serve both layouts with CSS alone.
- The start curtain is deliberate. It gives the operator a chance to set the scene and satisfies the browser gesture requirement for audio.

---

### C9 — Streaming production guide and headless launcher

**Goal:** make it possible to run ON as a 24/7 YouTube channel, not just a local demo.

**Delivered**

- `STREAMING.md`: local studio setup, OBS real-window capture, audio routing, YouTube RTMP, Oracle Cloud free-tier setup, systemd service, performance advice, audio-quality trade-offs, troubleshooting, and a pre-live checklist.
- `tools/stream.sh`: Xvfb display, PulseAudio null sink, Chromium kiosk pointed at the studio, ffmpeg capture, and output to RTMP or a local MP4.
- Environment overrides for URL, resolution, frame rate, bitrate, display, audio sink, and output target.
- Explicit warning that **OBS Browser source (CEF) generally has no `speechSynthesis`**, so the correct approach is capturing a real browser window.

**Key files:** `STREAMING.md`, `tools/stream.sh`, `studio.html`, `studio.js`

**Verification**

```bash
bash -n tools/stream.sh
```

On a machine with Xvfb, Chromium, PulseAudio, and ffmpeg:

```bash
./tools/stream.sh
```

**Notes**

- The headless path is for a cloud VM. On a desktop, OBS window capture is simpler and gives better control.
- Audio is the hard part. `speech-dispatcher`/`espeak-ng` is reliable but robotic. For a permanent channel, use cloud TTS or pre-rendered neural audio.
- The stream key must never be committed. Pass it through an environment variable or a local file ignored by Git.

---

### C10 — Documentation and handoff

**Goal:** make the project understandable without the original session.

**Delivered**

- This file: history, architecture, decisions, limitations, tests, extension guides, roadmap, and AI checklist.
- Cross-reference from `README.md`.
- Verification notes that distinguish "tested locally" from "not testable in this environment".

**Verification**

- Every file referenced in this document exists.
- Every command in the testing section is runnable from the repository root.
- The README and STREAMING links resolve.

---

### C11 — Studio lower-third and ticker polish

**Goal:** stop the story card from covering the presenter and make the bottom ticker visibly scroll from the first moment.

**Problems found**

- The lower-third was up to `960px` wide and grew to `86vw` below 900px. At that breakpoint the anchor stage was shifted only `7%`, so the card sat across the presenter's torso and hands in the wide shot.
- The ticker was one span with `padding-left: 100%` and a `-100%` translation. The first headline started off-screen, so the strip looked empty for several seconds.
- `prefers-reduced-motion: reduce` disabled the ticker animation entirely, leaving a permanently blank strip in environments where that preference is on.

**Delivered**

- The lower-third is now `min(38vw, 720px)` wide and sits above the ticker at `clamp(70px, 8.5vh, 112px)`.
- Below 900px the card is `min(56vw, 560px)`, the summary is hidden, and the wide-shot stage offset increases to `20%`.
- The ticker is built from two identical `.ticker-segment` spans and animates to `-50%`, producing a seamless loop with the first headline visible immediately.
- `setTicker()` measures one segment and keeps the scroll at roughly 90 px/s, clamped to 28–180 seconds, so a short playlist is not too fast and 14 headlines are not unreadable.
- With reduced motion the computed duration is doubled instead of freezing. A frozen strip would hide the headlines entirely.
- `setTicker()` rebuilds the segments with `textContent` (no HTML injection) and restarts the animation for a new language or playlist.
- The ticker shows the localized loading copy while the briefing loads and the localized empty copy if every source fails, so it is never a blank strip.

**Key files:** `assets/studio.css`, `assets/studio.js`

**Verification**

- At 700×554, the wide-shot card ended at `x≈412` while the shifted stage began at `x≈140`; the presenter's body stayed clear of the card and the ticker text was visible.
- In a simulated 1920×1080 iframe, the card was `720px` wide at `x≈58`, the stage was shifted by `288px`, and the ticker track spanned the full width.
- `getAnimations()` reported the ticker as `running`; two segments existed, the transform advanced over time, and the duration reflected the measured segment width.
- Checked `wide`, `medium`, and `close`, plus the reduced-motion path.

**Notes**

- Reduced motion is still respected by slowing the ticker, not by removing it. This is a deliberate broadcast trade-off: the ticker carries information, so a blank strip is worse than slow motion.
- The card is designed for the lower-left safe area. Custom overlays should not be placed there.

---

### C12 — Full headlines and layout customisation

**Goal:** never hide part of a headline, and give the operator control over the presenter and story-card framing without editing CSS.

**Problems found**

- `.lt-headline` used `display: -webkit-box` with `-webkit-line-clamp: 2` and `overflow: hidden`, so long Tamil and English titles ended in an ellipsis.
- Presenter framing and card placement were fixed constants. Changing the card to a different safe area required editing `studio.css`.
- There was no way to reposition the presenter for a intro, a guest, or a full-width card.

**Delivered**

- The headline no longer clamps or truncates. The card grows downward-to-upward as needed and keeps the complete title; `overflow-wrap: anywhere` prevents long unbroken strings from overflowing horizontally.
- Operator controls for presenter size (`small` 85%, `medium` 100%, `large` 115%), alignment (`left`, `center`, `right`), and height (`low`, `normal`, `high`).
- Operator controls for the story card: size (`compact`, `standard`, `wide`), alignment (`left`, `center`, `right`), and height (`low`, `normal`, `high`).
- Layout is applied as `data-*` attributes on `<body>`: `data-model-size`, `data-model-align`, `data-model-level`, `data-card-size`, `data-card-align`, `data-card-level`.
- Presenter customisation is CSS-only on `.studio-stage .anchor-canvas`: `--model-scale`, `--model-x`, and `--model-y`, with `transform-origin: 50% 100%`. The anchor's own root motion, shot transform, and action code are untouched.
- Card customisation uses `--card-width`, `--card-x`, and `--card-bottom` on `.studio-lower-third`, so the visibility transition still works and the card can be left/centre/right aligned.
- New URL parameters (`modelSize`, `modelAlign`, `modelLevel`, `cardSize`, `cardAlign`, `cardLevel`) are persisted by `syncUrl()` when they differ from the defaults, and restored on reload.
- Responsive variants keep each card size and level usable below 900px instead of letting the desktop rule win through specificity.

**Key files:** `studio.html`, `assets/studio.js`, `assets/studio.css`, `README.md`, `STREAMING.md`

**Verification**

- At 1920×1080 with the stage shifted `288px` by the wide shot:
  - default card: `720px` wide at `x≈58`.
  - centre card: `x≈600` (`(1920 − 720) / 2`).
  - right card: `x≈1142` (`1920 − 58 − 720`).
  - compact card: `560px` wide; wide card: `920px` wide.
  - card level moved the bottom edge as expected while staying above the ticker.
- At 700×554 (responsive path): standard `392px`, compact `294px`, wide `504px`; left/centre/right and low/high all stayed inside the 700px frame and above the ticker at `y≈516`.
- Presenter matrix checks: `large` produced `scale(1.15)`, `small` produced `scale(0.85)`, and left/right/low/high produced the expected signed translations.
- A long Tamil headline rendered all lines: `clientHeight === scrollHeight`, `-webkit-line-clamp: none`, `overflow: visible`.
- Reloading a URL with non-default layout parameters restored both the body data attributes and the select values.
- No console errors in live or static mode.

**Notes**

- The card is allowed to grow tall to show the full title. This is deliberate: broadcast readability wins over a fixed card height. Extremely long titles can reach the upper third of the frame; shorten the source headline at the feed level if that becomes a problem.
- The presenter transform scales the whole canvas, not the 3D model. That keeps the anchor API unchanged, but in the `close` shot a very large scale can crop the top of the head. Use `medium` or a lower model level for tight shots.
- Layout choices are operator preferences, not editorial state, so they are not persisted to `localStorage`; the URL is the source of truth.

---

### C13 — Clearer studio speech, especially Tamil

**Goal:** make Tamil sound clear and unhurried in the studio, give the other Indic channels a suitable voice, and leave English behaviour unchanged.

**Problems found**

- The studio used one global `state.rate` and always `pitch: 1`. Tamil inherited the English pace and used the same 140-character chunks, which made long Tamil words and final syllables sound rushed or clipped.
- `pickVoice()` gave neural voices only a small bonus, and the result was invisible to the operator. There was no way to choose or test a better voice.
- speech-dispatcher exposes many `Tamil+Name` pitch presets, all backed by the same robotic espeak engine, and one could win the ranking.
- Voice choice was not remembered, so every reload could silently fall back to a worse engine.

**Delivered**

- `SPEECH_PROFILES` in `assets/studio.js` defines a per-language `baseline` rate, `pitch`, inter-chunk `pause`, `maxChunk`, and a localized test phrase.
- `speechRate()` returns `clamp(state.rate × baseline, 0.6, 1.6)`. `state.rate` remains the operator multiplier, so `?rate=0.8` on Tamil gives an effective `0.72`. The same effective rate is used for the utterance, the duration estimate, and the anchor's lip-sync timing.
- Default effective rates: Tamil `0.9`, Malayalam `0.88`, Hindi `0.92`, Telugu/Kannada/Bengali/Marathi `0.9`, English `1.0`.
- Maximum chunk length is per language: Tamil `110`, Malayalam `105`, Telugu/Kannada/Bengali/Marathi `115`, Hindi `120`, English `150`. A `pause` timer runs after sentence-ending chunks, so engines do not clip the start of the next sentence; chunks that continue the same long sentence use a much shorter gap (45 ms max).
- `scoreVoice()` strongly prefers neural/natural/premium/enhanced/wavenet/Siri names, then Google and Microsoft/Azure, then known Indic voice names. It penalises `espeak`, `robot`, `compact`, `festival`, `pico`, and speech-dispatcher `+` variants.
- `voicesForLanguage()` filters to the active locale, sorts by score, and deduplicates near-identical names, capped at 16 options. `resolveVoice()` prefers the saved `voiceURI` for that language, then the top-scored voice.
- Voice choices are saved per language in `localStorage` under `on-studio-voices` (for example `{"ta":"ta-google"}`). The URL intentionally does not carry a voice URI.
- New operator controls: **Voice**, **Speech pace** (`0.8`–`1.3` multipliers; a custom `?rate=` value is added to the list), and **Test voice**.
- Changing the voice while an unpaused story is active calls `showStory(state.index)`, so the story restarts immediately with the new voice. **Test voice** refuses while a story is active and asks the operator to wait.
- Voice resolution is no longer gated on news fetching. Startup runs `refreshVoices()` concurrently with `loadNews()`, and `switchLanguage()` resolves the new channel's voice before fetching its feed. The picker updates even when the feed request is slow or fails; previously the voice stayed `null` until the fetch completed. The start curtain also restores its normal prompt when moving from a silent channel to one with a voice.
- `syncUrl()` persists a non-default pace multiplier as `rate` (for example `rate=0.80`) and removes it at the default.

**Key files:** `assets/studio.js`, `studio.html`, `assets/studio.css`, `README.md`, `STREAMING.md`

**Verification**

- Mocked `speechSynthesis.getVoices()` with 13 voices (Tamil, English, all Indic channels, plus an unrelated Japanese voice) and loaded the live studio at `http://127.0.0.1:8080/`.
- Tamil ranked `Microsoft Valluvar Online (Natural)` above `Google தமிழ்`, plain `Tamil (India)`, and `Tamil+Adam`, and the picker listed only Tamil voices. English ranked `Microsoft Heera` above Google UK; Hindi selected `Microsoft Swara`; the remaining channels selected their only matching voice.
- **Test voice** produced these effective rates with pace at `1.0`: Tamil `0.9`, English `1.0`, Hindi `0.92`, Telugu `0.9`, Malayalam `0.88`, Kannada `0.9`, Bengali `0.9`, Marathi `0.9`; pitch stayed `1` and the locale was correct for every channel.
- Selecting pace `0.8` wrote `rate=0.80` to the URL. Reload restored the `0.8` select value, the saved Tamil voice, and a Tamil test utterance at `0.72`.
- Changing the voice during an active Tamil story restarted it from the first chunk with the new `voiceURI`; `localStorage` updated to `{"ta":"ta-basic"}`.
- The no-voice path still shows `No voice for this language`, disables the picker, and keeps the bulletin running silently.
- No console errors in live mode.

**Notes**

- **Real audible Tamil was not verified in this environment.** Headless Chromium reports `voiceCount: 0`, and the ranking/pace checks used a mocked `speechSynthesis`. The code improves the odds and the cadence, but it cannot manufacture a neural voice: on a Linux box with only espeak-ng, Tamil remains intelligible rather than natural.
- Keep `state.rate` as a multiplier. Do not bake the baseline into the URL or the pace select, or switching languages will carry the wrong effective speed.
- Do not raise the English baseline or its chunk size; English was explicitly left at its previous behaviour.
- The studio still uses system `speechSynthesis`. The optional 38 MB MMS neural voice remains a main-reader feature; wiring it into the studio would add a long first-chunk delay to a live broadcast.
- Saved voice URIs are specific to a browser profile and OS. A different machine falls back to the best-scored local voice.
- `Tamil+Adam` and similar variants are all espeak pitch presets. The `+` penalty pushes them down, but if that is the only Tamil voice installed, no front-end change can make it sound neural.

---

### C14 — Reliable pause, visible photos, studio story images

**Goal:** make pause actually stop speech in both readers, show article photos on the main page without hovering, and bring publisher images into the studio lower-third without risking the broadcast.

**Problems found**

- Both readers called `speechSynthesis.pause()`. Several engines keep speaking after that call, and others never recover on `resume()`. The UI said "Paused" while audio continued.
- On the main page, `.media-fallback` was absolutely positioned while the `<img>` was a static element. The fallback painted above the photo. Hovering a card applied `transform: scale()`, which created a stacking context and made the photo appear, so the bug looked like a hover-only image.
- Card images also use `loading="lazy"`, so they stay unloaded until the card nears the viewport. That is normal, but it made the stacking bug harder to see during a quick check.
- The studio lower-third had no image element, even though every article already carried an `image` URL from the feed parser.

**Delivered**

- `assets/app.js`
  - `pausePlayback()` now records progress, hard-cancels the utterance, bumps `state.token`, clears the start watchdog, and leaves `chunkIndex`/`chunkCharsBefore` intact. `speechSynthesis.pause()` is no longer called.
  - `resumePlayback()` re-speaks the current chunk through `speakChunk()` with a fresh token. The offline neural voice keeps native audio pause/resume because it is reliable.
  - `speakOfflineChunk()` no longer starts prepared audio when the operator paused while synthesis was still running.
- `assets/studio.js`
  - `togglePause()` uses the same hard-cancel/restart approach. It preserves `chunkIndex`, clears the chunk and watchdog timers, and re-speaks the interrupted chunk on Play.
  - `renderStoryImage()` validates the URL with `safeUrl()` (http/https only), swaps the image, and hides a broken image so the source monogram remains visible.
  - `state.images`, the `ctrlImages` toggle, and `?images=0` control the panel. Toggling re-renders the current story and updates the URL.
  - The pre-start preview now calls `renderStory()`, so the first photo appears behind the start curtain too.
- `assets/styles.css`
  - Lead and card photos are `position: relative; z-index: 1`; the fallback is `z-index: 0`; the bottom gradient is `z-index: 2`; source and time badges are `z-index: 3`. Photos no longer depend on hover to become visible.
- `studio.html` / `assets/studio.css`
  - New `.lt-media` panel between the copy and the story number, with `ltImage` and a monogram fallback.
  - The panel uses a clamped width (`104px`–`190px`) and hides below `640px`, plus on compact cards below `1200px`, so long Tamil headlines keep the left safe area.

**Verification**

- Mocked `speechSynthesis` with a 3-second utterance and loaded temporary live test pages.
- Studio: pause made no new utterance for 1.4 s, `speechSynthesis.pause()` was never called, `cancel()` ran, and Play re-spoke the same chunk text.
- Main reader: the same test showed `is-speaking` removed on pause, no new utterance while paused, and the same chunk restarted on resume.
- Main page, Tamil lead: image loaded at `1200×720`, `elementFromPoint` at the photo centre returned `IMG`, fallback `z-index 0`, photo `z-index 1`. A card photo loaded at `1600×900` and sat above its fallback.
- Studio live: `1200×720` photo rendered in `.lt-media`; toggling **Story images** hid it and wrote `images=0`, toggling back restored it. A deliberately broken URL left the panel visible with the monogram and no uncaught exception.
- Studio static (`?static=1`): `240×134` snapshot photo rendered; no console errors.
- At a 1000 px preview width the lower-third stayed readable; the image hid on compact cards and at phone width. The panel is hidden at `≤640px` and on compact cards at `≤1200px`.

**Notes**

- Pause restarts the interrupted chunk from its beginning. A few words may repeat; no words are skipped. This is the trade-off for engines that cannot pause reliably.
- Publisher images are optional. A missing, blocked, or non-https image shows the monogram and never stops the bulletin.
- Real audible speech was still not available in this environment; the pause checks used a mocked engine. The hard-cancel path is engine-independent, but audible quality remains a local voice concern.
- `images=0` is written only when the panel is disabled. The default URL stays short.

**Key files:** `assets/app.js`, `assets/studio.js`, `assets/styles.css`, `assets/studio.css`, `studio.html`, `README.md`, `STREAMING.md`

---

### C15 — Studio scenes and right-side wall screen

**Goal:** make the studio set feel like a real broadcast studio by adding several attractive, selectable backdrops and a large wall screen on the right, and move publisher photos out of the lower-third so long headlines keep their full width.

**Problems found**

- The studio had one fixed navy backdrop. The operator could change the presenter and card but not the room, so every saved URL looked the same.
- The C14 lower-third photo panel competed with the headline for width and read like a card thumbnail rather than a broadcast image. It also disappeared on compact and narrow cards, so the article photo was often lost.
- The wide-shot presenter offset pushed the anchor to the right third (`translateX(15%)`), exactly where a right-side screen needed to live.
- The `NEXT` card occupied the upper-right corner, which would collide with the new screen.

**Delivered**

- `assets/studio.js`
  - Added `SCENES`/`SCENE_LABELS`, `state.scene`, and `?scene=` parsing with `newsroom` as the default and an invalid-value fallback.
  - Added the `ctrlScene` select, `applyChrome()` dataset write, and `syncUrl()` persistence (the default is omitted, so a plain URL stays short).
  - Replaced `renderStoryImage()` with `renderStoryScreen(story, index)`. It fills the screen source, story index, source initial, and photo; it clears the photo when images are off and keeps the branded fallback visible while loading or after a failure.
  - The **Wall screen photos** toggle and `?images=0` now control the wall screen, not the lower-third. Toggling re-renders the current story and updates the URL.
  - The pre-start preview also fills the screen, so the first photo is ready behind the start curtain.
- `studio.html`
  - Added `.studio-wall-screen` after `.studio-room` and before the presenter stage: bezel, panel, LIVE/source/index chrome, media area, branded fallback (source initial, ON wordmark, LIVE NEWS caption), scan lines, glass glare, and footer.
  - Added the **Scene** select with Newsroom, Amber desk, Teal studio, Midnight, Crimson, and Graphite.
  - Removed the lower-third `.lt-media` figure and its image/monogram IDs.
- `assets/studio.css`
  - Added scene variables (`--room-bg`, `--glow-a`, `--glow-b`, `--floor-bg`, `--grid-line`, `--scene-accent`, `--scene-accent-soft`) and six `body[data-scene]` palettes. The room gradient, practical lights, floor bounce, wall grid, and screen glow all read from those variables.
  - Added the wall-screen bezel/panel/chrome/media/fallback/scan/glare/footer styling. The screen sits behind the presenter: room `z-index: 0`, screen `1`, stage `2`, vignette `3`, with the existing overlays above that.
  - Changed the wide-shot offset to `translateX(-6%)` (and `-10%` at `≤900px`) so the presenter sits between the lower-third and the screen. The offset returns to `0` at `≤640px`, where the screen was hidden at the time (superseded by C28: the screen now scales down and stays visible).
  - Moved the `NEXT` card to the upper-left, under the brand, so it does not collide with the screen.
  - Hid the wall screen in green-screen and bare modes, and removed the lower-third image styles.
- Documentation: `README.md`, `STREAMING.md`, and this checkpoint.

**Verification**

Firefox 160.0 (headless) was driven through the Marionette protocol against the live server and against `?static=1`. This replaced the earlier Chromium checks for this feature.

- **Scenes:** all six options changed `body.dataset.scene`, the computed `.studio-room` gradient, the screen-glow colour, and `?scene=` in the URL. The default and an invalid `?scene=bogus` both fell back to `newsroom`; reloading a saved `scene=teal` URL restored Teal.
- **Wall screen:** at `1920×1080` the screen rendered at roughly `748×421` on the right (`x≈1102`) with the photo visible. The lower-third rendered on the left (`right≈778`), so the two graphics did not overlap horizontally. The lower-third contained no `<img>`; the only article image was inside the wall screen.
- **Images off / broken:** `?images=0` and the **Wall screen photos** toggle hid the photo, removed `has-photo`, kept the branded ON fallback visible, and wrote `images=0`. Toggling back restored the photo and removed `images=0`. An English story with a missing/broken Guardian image showed the branded fallback with a `T` monogram instead of a broken-image icon.
- **Live and static:** the live `/api/news` path and `?static=1` both populated the screen source, index, and photo. A live Tamil story rendered a `280px`-wide publisher photo on the screen.
- **Pause/resume:** the control changed to **Play** on pause and back to **Pause** on resume without losing the screen or story.
- **Language:** switching to English updated the document language, lower-third, screen source, and story text; the missing Guardian photo exercised the fallback path.
- **Modes and layout:** green-screen mode set the screen to `display: none`; bare mode hid both the screen and lower-third. At `900×600` the screen stayed visible at `306×172` and the lower-third stayed left of it; at `640×480` the screen was hidden and the wide-shot offset returned to `0`.
- **Card alignment:** the default `left` card clears the screen horizontally. With `cardAlign=center` or `right`, the screen lifts to `clamp(96px, 10.5vh, 148px)` and trims to `clamp(300px, 34vw, 680px)` so it stays under the clock and above the card. At `1920×1080` the lifted screen ended at `y≈472` while even the raised card began at `y≈508`; the standard and raised right/centre layouts no longer overlapped. Extreme `cardSize=compact&cardLevel=high` combinations at short viewports still overlap vertically, but the card paints above the screen (`z-index 5` vs `1`), so the headline always stays readable and the card simply covers the screen's lower edge.
- **Layers:** computed z-indexes were room `0`, screen `1`, stage `2`, vignette `3`. The presenter therefore renders in front of the screen, as intended.
- **Console/network:** the studio CSS, JS, language registry, anchor, snapshots, and model all returned `200`/`304`; Firefox's content-console output showed no studio errors during the scene, image, pause, language, mode, and responsive runs. (A deliberate `console.error` was used once to confirm the logging path worked.)

**Notes**

- This supersedes the C14 lower-third image panel. C14 remains the record of the pause and main-page photo work; the `.lt-media` markup and styles no longer exist.
- The screen is intentionally behind the presenter. In `medium` and `close` shots the presenter can overlap the left edge of the screen; the article image and chrome remain readable, and the wide shot is the cleanest framing for a photo-led story.
- The screen is tuned for the default lower-left card. Centre and right card alignments lift and trim it automatically; a very tall compact-and-raised card can still cover its lower edge. Prefer the default card layout for photo-led bulletins.
- C17 later changes the photo fit from `cover` to `contain`, so the full source frame is visible and the branded fallback hides while a photo is displayed.
- `images=0` now means "branded screen fallback", not "hide the lower-third thumbnail". The default URL is unchanged.
- Scene names are validated in one place (`SCENES`); adding a scene needs one option in `studio.html`, one entry in `SCENES`/`SCENE_LABELS`, and one CSS block.
- Real audible speech remains untestable in this environment. The pause/language checks used the real page state, but headless Firefox has no useful installed voices.
- OBS capture, real RTMP, and the offline MMS voice remain outside this checkpoint.

**Key files:** `assets/studio.js`, `assets/studio.css`, `studio.html`, `README.md`, `STREAMING.md`

---

### C16 — Broader action set and live rotation

**Goal:** give the presenter more broadcast-appropriate gestures and make the live bulletin deliberately use the whole set instead of a small handful of story-transition poses.

**Problems found**

- The gesture library already contained `weigh`, `chopRight`, and `explainLeft`, but they were only reachable through the random speech layer; the operator had no buttons for them.
- The live transition picked from `walk`, `present`, `point`, and `sporty` only. `wave`, `pointLeft`, and `stretch` depended on random auto-actions, so an operator could watch a long bulletin without seeing them.
- The random auto-action scheduler could fire while a manual pose was still running and replace it.
- `finishStory()` played a transition action and `showStory()` immediately played a second one, so two poses competed around every story change.

**Delivered**

- `assets/anchor.js`
  - Added a mirrored `waveLeft` gesture and wired its hand travel alongside `waveRight`.
  - Added four actions: `waveLeft`, `weigh`, `chop`, and `explain`.
  - Excluded both wave gestures from `SPEECH_GESTURES`, so the presenter does not greet mid-sentence by accident.
  - Expanded the random auto-action pose pool to all ten non-entrance poses.
  - Auto-actions now wait for the current action to finish (`!action`) instead of interrupting a manual or transition pose.
- `assets/studio.js`
  - `ACTION_LABELS` now exposes sixteen buttons: walk, run, wave, wave left, point, point left, present, weigh, explain, chop, sporty, stretch, walk in, walk out, run in, run out.
  - Added `LIVE_ACTIONS`, a fixed broadcast-safe rotation: present, point, point left, weigh, explain, chop, wave, wave left, walk, sporty, stretch, run.
  - `nextLiveAction()` advances one entry per story transition and filters out walk/run in the `close` shot.
  - `finishStory()` uses that rotation; the duplicate pose call was removed from `showStory()`.
  - `state.liveActionIndex` resets on a fresh broadcast, so every run starts with the same opening rhythm.
- Documentation: `README.md`, `STREAMING.md`, and this checkpoint.

**Verification**

Firefox 160.0 (headless) was driven through Marionette against `?static=1&autoplay=1&anchorDebug=1`.

- **Buttons:** the panel rendered sixteen action buttons in the expected order. Clicking each one produced the matching `snapshot().action` for all sixteen names, including the four new poses and all four entrances/exits. `resetPosition()` returned `rootX` to `0`.
- **New poses:** `weigh` opened both palms, `explain` led with the left hand, `chop` used the right-hand emphasis, and `waveLeft` raised and waved the left hand. Screenshots were checked at 1600×900 and 1920×1080.
- **Live rotation:** browser speech was mocked to end each chunk immediately, then every `playAction` call was recorded. In `wide`, thirteen calls appeared in order: `walkIn`, then `present`, `point`, `pointLeft`, `weigh`, `explain`, `chop`, `wave`, `waveLeft`, `walk`, `sporty`, `stretch`, `run`. In `close`, eleven calls appeared and neither `walk` nor `run` was present.
- **Panel fit:** at 1920×1080 the open panel was `1500×240`; at 900×600 it was `846×420`, with no horizontal or vertical overflow. The action row wrapped to two lines.
- **No console errors** appeared during the button, pose, rotation, or layout checks.

**Notes**

- The rotation excludes `walkIn`/`runIn`/`walkOut`/`runOut`; those remain manual buttons plus the opening `walkIn`, so the presenter never teleports between stories.
- `?actions=0` still disables both the story-transition rotation and the anchor's random auto-actions.
- A new broadcast-safe action needs three additions: an `ACTIONS` entry in `anchor.js`, an `ACTION_LABELS` row in `studio.js`, and (if it should appear live) an entry in `LIVE_ACTIONS`.
- The `close` shot deliberately drops locomotion; use `wide` or `medium` to see the complete rotation.
- Real audible speech quality remains untestable here; the live-rotation check mocked `speechSynthesis.speak` so the story timeline could be exercised quickly.

**Key files:** `assets/anchor.js`, `assets/studio.js`, `README.md`, `STREAMING.md`

---

### C17 — Uncropped screen photos, speech subtitles, and click-only controls

**Goal:** keep the whole publisher photo visible on the wall screen, caption the anchor's speech, and stop ordinary mouse movement from revealing the operator panel during a live capture.

**Problems found**

- `.screen-image` used `object-fit: cover`. Wide studio screens cropped portrait and square article photos, cutting off faces and edges.
- Speech was split into chunks for lip sync, but the chunks were invisible. A viewer could hear a sentence and not see it, and there was no fallback for noisy rooms or muted playback.
- A document-level `mousemove` listener called `showControls()` on every movement. Moving a mouse near the studio during a recording revealed the operator panel. The panel also auto-hid after 4.5 seconds even while an operator was using it, because the old reveal loop was what kept resetting the timer.

**Delivered**

- `assets/studio.css`
  - `.screen-image` now uses `object-fit: contain` with centred positioning and a dark matte, preserving the source aspect ratio.
  - When a photo loads, `.studio-wall-screen.has-photo` hides the branded fallback and darkens `.screen-media`, so letterbox bars stay black instead of showing the ON glyph.
  - Added `.studio-subtitle`: a rounded, blurred caption band above the ticker, right-aligned so it clears the lower-left card. It fades in and out and never receives pointer events.
  - The watermark fades out while a caption is visible, and the subtitle is hidden in bare mode.
  - At `≤900px` the caption narrows; at `≤640px` it becomes a right-hand column so it stays clear of the card while the wall screen was hidden at the time (superseded by C28: the screen now remains visible and scaled down).
- `studio.html`
  - Added `<p class="studio-subtitle" id="studioSubtitle">` between the ticker and the watermark.
  - Changed the controls hint from "Move the mouse for controls" to "Click the studio for controls".
- `assets/studio.js`
  - Added `showSubtitle()` and `hideSubtitle()`.
  - `speakChunk()` shows each chunk when it is queued (and again on `onstart`); the caption remains through the inter-chunk gap.
  - `finishStory()`, `cancelSpeech()`, pause, and language changes clear it.
  - `testVoice()` captions its sample phrase.
  - Silent or failed speech still captions the current chunk so the visual bulletin stays useful.
  - Replaced the `mousemove` reveal with a document `click` toggle. Clicks inside `#studioControls`, the start curtain, links, buttons, selects, inputs, textareas, and labels are ignored, so form controls keep their own behaviour.
  - `showControls()` now forces a reflow and adds `is-open` immediately; it no longer schedules an auto-hide, so the panel stays up until dismissed.
- Documentation: `README.md`, `STREAMING.md`, and this checkpoint.

**Verification**

Firefox 160.0 (headless) was driven through Marionette against `?static=1&autoplay=1&anchorDebug=1`.

- **Aspect ratio:** a `240×134` article photo in a `720×326` screen computed `object-fit: contain`, so the content was letterboxed with side bars rather than stretched or cropped. A synthetic `300×900` portrait image rendered as a tall centred strip with dark bars on both sides. The branded fallback had `opacity: 0` while `has-photo` was set.
- **Fallback:** `?images=0` kept `has-photo` off, hid the `<img>`, and left the branded fallback fully visible (`opacity: 1`, glyph shown).
- **Subtitles:** with mocked speech, the caption text changed from the headline chunk to the description chunk as the story advanced. Pause removed `is-visible`; Play restored it when the interrupted chunk restarted. Story end and language switch clear it.
- **Click-only controls:** repeated `mousemove` events left the panel hidden. A click on the studio opened it (`hidden=false`, `is-open`), a click on a label inside the panel kept it open, and a second studio click hid it. `C` and `H` still opened and closed it. The old 4.5-second auto-hide no longer fires while the panel is in use.
- **Responsive layout:** at `1920×1080` the caption sat at the right of the card (`x≈982`, card right `≈778`); at `900×600` it was `x≈549` against card right `≈531`; at `640×480` it became a right column (`x≈397`, card right `≈378`). No caption/card overlap in the default layout, and the caption stayed above the ticker.
- **Bare mode:** the subtitle, controls, and wall screen all computed `display: none`.
- **No console errors** appeared during the image, caption, control, or responsive checks.

**Notes**

- Captions are chunk-level, matching the lip-sync timeline. There is no per-word highlight or translation step; the text is the same language being spoken.
- `object-fit: contain` intentionally leaves letterbox bars on mismatched aspect ratios. Hiding the fallback when `has-photo` is set is what keeps those bars clean.
- The panel is now persistent by design. Click the studio again, click outside the panel, or press `H` to close it; `C` reopens it.
- The phone layout uses a narrow right-hand caption column. It is a preview-oriented compromise because the lower-third is wide at that breakpoint and the wall screen was hidden at the time (superseded by C28: the wall screen now scales down and stays visible).

**Key files:** `assets/studio.css`, `assets/studio.js`, `studio.html`, `README.md`, `STREAMING.md`

---

### C18 — Speech continuity and live-source audit

**Goal:** make sure a spoken story reaches the end of every sentence without an audible mid-sentence break, and confirm every configured feed is still live and current.

**Problems found**

- Studio chunks always waited the full per-language `pause` (90–180 ms), even when a long sentence had been split only to stay under the engine's safe chunk size. That made a single sentence sound like several sentences.
- The reader prefixed the source name without a space (`From The Hindu.PM Modi…`). The chunker corrected it before speaking, but the raw speech text and progress calculation were inconsistent.
- Titles ending in punctuation plus a quote (for example `…చేశానేమో!"`) received an extra period. The sentence splitter then dropped that period, so one non-whitespace character could disappear from the spoken text.
- The chunker fell back to a hard cut at the character limit when it could not find a space in the first 40 characters. That could split a long word across two utterances.
- `mathrubhumi` pointed at `/rss/news.xml`, which now returns `404`.
- `puthiyathalaimurai` used a FeedBurner URL frozen at **2015**.
- `oneindia-bengali` and `oneindia-marathi` returned valid XML but their newest stories were from October and November 2026; the publisher's own site also showed stale dates.

**Delivered**

- `assets/studio.js`
  - `onend` now checks whether the chunk ended a sentence. Sentence-ending chunks keep the full language `pause`; chunks that continue a split long sentence use at most **45 ms**, so the sentence flows instead of sounding finished.
  - `storyText()` no longer adds a second period when the headline already ends with punctuation and a quote.
  - `splitChunks()` preserves punctuation after closing quotes and, when the limit is reached, moves to the next word boundary instead of cutting through a word.
- `assets/app.js`
  - `articleSpeechText()` now inserts a space between the source prefix and the story body, and uses the same headline punctuation guard.
  - The reader's speech splitter gets the same punctuation and word-boundary fixes.
- `feeds.json`
  - Mathrubhumi → `https://www.mathrubhumi.com/rss/news` (current, 14 stories).
  - Puthiyathalaimurai → `https://www.puthiyathalaimurai.com/feed` (current, replaces the 2015 FeedBurner feed).
  - Bengali OneIndia → Google News বাংলা (current; the OneIndia site itself was stale).
  - Marathi OneIndia → Pudhari (current).
- Documentation: this checkpoint and the TTS notes in `README.md`.

**Verification**

- **Chunk completeness:** every live article in all eight languages was passed through the real `storyText()`/`splitChunks()` (studio) and the reader's speech splitter. Across all languages there were **0 empty chunks, 0 character losses, 0 word splits, and 0 missing final sentence marks**; no chunk exceeded its configured limit.
- **Queue continuity:** the reader was driven with a mocked `speechSynthesis`; all **3 expected chunks** for the test story were spoken once, in order, through the final sentence.
- **Punctuation regression:** a Telugu headline ending in `…!"` produced `…!` plus the next sentence, with no dropped character and no doubled period.
- **Sentence endings:** the studio now uses the full pause only after `.!?…`; long-sentence continuations use a 45 ms gap.
- **Feed audit:** all 46 feeds returned readable stories after the replacements. The 8 language APIs reported current articles with no stale flag.
- **Firefox 160.0:** no console errors during the chunk and playback checks.

**Notes**

- A long sentence is still split when it exceeds the safe chunk size. That is deliberate: Chromium can drop long utterances. The difference is that the split is now almost gapless, while real sentence boundaries keep the clearer cadence.
- Feed freshness is checked at snapshot/live fetch time. A publisher can still go stale later; `sources[].ok` and `stale` in the API are the runtime signals.

**Key files:** `assets/studio.js`, `assets/app.js`, `feeds.json`, `README.md`

---

### C19 — Studio cycle refresh

**Goal:** a studio left running for hours should finish the stories it has loaded, then pick up the newest published snapshot and start the next cycle without a page reload — including on GitHub Pages, where there is no backend.

**Behaviour**

- Refresh runs only when the last loaded story ends (or is skipped past) **and** auto-advance is on. With `?advance=0` the studio still stops at the end of the list, as before.
- Static mode re-reads `data/news-<lang>.json` (then `data/fallback-<lang>.json`). Live mode re-reads `/api/news?lang=<lang>` and only falls back to snapshots if the API fails.
- If the refresh finishes while the operator has paused, or while auto-advance was switched off during the fetch, the new list is loaded and `state.resumeAdvance` is set; **Play** starts the new cycle.
- If the refresh fails or returns nothing usable, the current list keeps looping. A working live/snapshot list is never replaced by the older offline fallback.
- `state.refreshing` blocks duplicate refreshes. If the language changes mid-fetch, the response is discarded (`'superseded'`) so a stale language can never start speaking.

**Implementation**

- `fetchNews(language = state.lang)` now takes the language explicitly, so a refresh can detect that the channel changed while it was fetching.
- `applyStoryPayload(result)` centralises filtering, the 60-story cap, source label, index reset, and ticker rebuild for both initial loads and refreshes.
- `loadNews()` is now a thin wrapper around `fetchNews()` + `applyStoryPayload()`.
- `refreshCycle()` returns `applied`, `superseded`, `busy`, or `failed`.
- `nextStory()` is `async`; at the end of the list it awaits `refreshCycle()` and only wraps the old list when the refresh failed.

**Verification (Firefox 160.0)**

- **Static refresh:** a test server returned a marker headline on the second `data/news-ta.json` request. The studio played/skipped all 60 loaded stories, made exactly **one** extra snapshot request, rebuilt the ticker, and showed the marker as story `01`. Three extra Next presses during the fetch produced no duplicate request.
- **Paused refresh:** with a delayed response, pressing Space during the fetch loaded the new list but left the play button on **Play** and the index at `60`. Pressing Play advanced to the marker story `01`.
- **Language race:** a delayed Tamil refresh was started, then the operator switched to English. The English list loaded and the late Tamil marker never appeared.
- **Live refresh:** the same end-of-cycle action produced exactly one extra `/api/news?lang=ta` request, no snapshot request, and restarted at `01`.
- **No regressions:** static mode still made zero `/api/news` calls; Python/shell/JSON/HTML/CSS preflight passed.

**Notes**

- GitHub Pages still publishes snapshots every 30 minutes; the studio can only pick up a snapshot that has already been committed and deployed. A cycle shorter than the publish interval simply reloads the same list.
- The main reader is unchanged: it still polls every 2 minutes while idle and visible.

**Key files:** `assets/studio.js`, `README.md`

---

### C20 — Start curtain race

**Symptom:** occasionally the **Go live** curtain came back after it had already faded, and clicking the button again did nothing.

**Root cause**

- `init()` awaited the first news request, then ran `els.start.classList.remove('is-hidden')` in its non-autoplay branch.
- If the operator clicked **Go live** before that request finished, `beginBroadcast()` had already set `state.started = true` and hidden the curtain. When the first request resolved, `init()` re-showed the curtain anyway.
- The button was then dead: `beginBroadcast()` begins with `if (state.started) return;`.

**Fix**

- `init()` only shows the curtain when `!state.started`.
- `beginBroadcast()` treats a click after start as "make sure the curtain is hidden" instead of returning silently.
- The first news request is stored in `state.bootLoad`; a start click joins that promise rather than racing a second fetch. This also removes a case where one load could fail and wipe the list the other had just loaded.
- `init()` clears `state.bootLoad` once the request settles.
- The failed-load path still sets `state.started = false` and restores the curtain, so the operator can retry.

**Verification (Firefox 160.0)**

- Delayed first snapshot + immediate click: curtain stayed hidden after the load settled.
- Normal click after load, and `?autoplay=1`: both started at story `01`.
- First snapshot and fallback forced to fail: the curtain returned, and a second click retried and started successfully.
- Cycle-refresh, paused-refresh, language-race, and live-refresh tests still pass.

**Key files:** `assets/studio.js`

---

### C21 — ON rebrand and studio entry

**Goal:** rename the public site to **ON (Open News Network)** without breaking saved preferences or existing deployments, and make the studio reachable from the main page.

**Changes**

- Public titles, meta descriptions, header brand, footer, player labels, and source fallbacks now use ON.
- Channel names are `ON` plus the language in its own script: `ON தமிழ்`, `ON English`, `ON हिन्दी`, `ON తెలుగు`, `ON മലയാളം`, `ON ಕನ್ನಡ`, `ON বাংলা`, `ON मराठी`.
- Added a prominent **ON Studio** link in the main header, with a compact 375px layout that hides the secondary English label and keeps all header controls on one row.
- Studio wordmarks, ticker label, watermark, start card, wall-screen fallback, source fallbacks, page titles, and voice-test phrases now use ON.
- This checkpoint covered visible copy only; C22 migrates the internal namespace (storage keys, globals, anchor API, handler class, and tooling names) to ON.
- The server's public metadata now reports `ONNews/1.0` and `/api/health` returns `service: "on-news"`.

**Verification (Firefox 160.0)**

- Main page: title, brand, tagline, footer, sources text, player region, and the ON Studio link all render correctly in English and Tamil.
- All eight language-menu options show the ON prefix and the native script.
- Clicking the header button reaches `studio.html`; the studio title, brand, language pill, ticker, watermark, start card, and wall-screen fallback all use ON.
- English and Tamil studio chrome both pass, and the start curtain still starts and hides correctly.
- True 375px viewport: no horizontal overflow, ON Studio remains visible, and the compact language toggle shows only `ON தமிழ்`.
- Cycle-refresh, paused-refresh, language-race, and start-retry tests still pass; Python/shell/JSON/HTML/CSS preflight passes.

**Key files:** `index.html`, `studio.html`, `assets/languages.js`, `assets/app.js`, `assets/studio.js`, `assets/styles.css`, `assets/studio.css`, `server.py`, `README.md`, `STREAMING.md`

---

### C22 — Internal ON namespace

**Goal:** finish the rename so nothing in the project uses the old name, including code identifiers, storage keys, the debug API, the server class, CI identity, and tooling names.

**Changes**

- `ON_LANGUAGES` and `ON_LANGUAGE_ORDER` now replace the earlier prefixed globals in `assets/languages.js`, `assets/app.js`, `assets/studio.js`, and `assets/anchor.js`, including the `window`/`globalThis` bridges.
- Storage keys now live under `on.lang`, `on.theme`, `on.player.preferences.v1`, `on-studio-voices`, and `on.anchor.autostart` (sessionStorage).
- The debug API is `window.__onAnchor`, and the anchor-ready event is `on:anchor-ready`.
- The server request handler class is `ONHandler`.
- The CI commit identity is `on-news-bot`.
- Tooling uses the `on_studio` null sink, the `[on-stream]` log prefix, and `/tmp/on-*` logs/profile.
- Docs and streaming examples updated to the `on` namespace.

**Behaviour note:** renaming the storage keys resets language, theme, voice, and autostart preferences once, because the old keys are no longer read. The rename is intentional and no legacy migration is kept.

**Verification**

- A case-insensitive search for the old project name over the repository (excluding `data/` and `.git/`) returns no matches.
- Python compiles, shell syntax checks, JSON parses, and HTML IDs/asset references are intact.
- Firefox: main page and studio still load, switch languages, start the broadcast, and refresh at the end of a cycle with the new globals and storage keys.

**Key files:** `assets/languages.js`, `assets/app.js`, `assets/studio.js`, `assets/anchor.js`, `server.py`, `tools/stream.sh`, `.github/workflows/update-news.yml`, `README.md`, `DEVELOPMENT.md`, `STREAMING.md`

---

### C23 — Studio background music and levels

**Goal:** add a studio music bed and independent speech/music volume control, exposed both in the operator panel and through the URL.

**Changes**

- `studio.html` loads `assets/on_news_bgm.flac` in a hidden looping `<audio>` with `preload="none"`, so the 16 MB file is fetched only when the broadcast starts.
- State gained `music` (on by default), `musicVolume` (default `0.3`), and `speechVolume` (default `1`). `volumeParam()` reads a true `0` from the URL instead of treating it as missing.
- Speech uses `utterance.volume = state.speechVolume` for both stories and the voice check. Music volume is applied directly to the audio element.
- `syncBgm()` starts/pauses the bed with broadcast state: it plays only while `started && !paused && music`. Play/Pause, story end, and end-of-cycle pause all keep the two in sync. A document click retries playback when autoplay blocked the initial start.
- Operator panel adds **Speech volume**, **Music volume**, and a **Background music** toggle. `M` toggles music from the keyboard; the hint line lists it.
- `syncUrl()` writes `music=0`, `musicVolume=<0–1>`, and `speechVolume=<0–1>` only when they differ from the defaults.
- README, STREAMING, and the parameter tables document the new controls.

**Behaviour notes**

- Music follows Play/Pause rather than running independently, so a paused broadcast is silent apart from any UI feedback.
- Speech-volume changes take effect from the next chunk (the Web Speech API cannot change a live utterance); music-volume changes are immediate.
- In `autoplay=1` mode the browser may still block audio until the first click; the click handler retries the music bed.

**Verification (Firefox 160.0, headless)**

- With `?music=0`, the audio element stays paused; with music on, **Go live** starts it and the volume matches the slider.
- Moving each slider updates the element/utterance volume, the percentage label, and the URL; `0` is preserved as `0`, not dropped.
- `M` and the panel toggle pause/resume the bed, and Play/Pause pauses/resumes it with the broadcast.
- Reloading a URL with `musicVolume=0.15&speechVolume=0.8` restores both sliders and the audio level.

**Key files:** `studio.html`, `assets/studio.js`, `assets/studio.css`, `assets/on_news_bgm.flac`, `README.md`, `DEVELOPMENT.md`, `STREAMING.md`

---

### C24 — Production and deployment audit

**Goal:** verify the whole build on a static host, fix deployment risks, and document GitHub Pages end to end.

**Changes**

- Added `DEPLOYMENT.md`: branch deployment, snapshot workflow, custom domains, limits, caching, launch checklist, troubleshooting, rollback, and alternative static hosts.
- `tools/build_snapshot.py` now writes each language independently. A language where every source fails keeps its previous snapshot while healthy channels still publish; a per-language exception no longer aborts the run. The script exits non-zero only when no language produced a usable snapshot.
- `.github/workflows/update-news.yml` gained a 15-minute job timeout.
- `assets/studio.js` recognises `<html data-mode="static">` in addition to the existing `?static=1`, `*.github.io`, `*.pages.dev`, and `file:` checks, matching `assets/app.js`.
- Replaced the remaining “bilingual” footer/comment copy with “multilingual” and removed the old project folder name from the development guide.
- README now links the deployment guide, documents partial snapshot publishing and the custom-domain API fallback, and reflects the CDN-loaded optional modules.

**Verification**

- Static preflight: all 8 `news-*.json` and 8 `fallback-*.json` files parse, every snapshot has matching `language`/`articleCount`, unique article IDs, and only known `sourceId`s; all HTML `src`/`href` targets exist; no duplicate IDs; no root-absolute asset paths.
- Firefox, static mode: all 8 channels render on the main page and the studio; source filters, load-more, settings, theme toggle, player dock, and the operator panel work.
- Firefox, live mode: `/api/news` returns 80 English stories from 7/7 sources; invalid language returns 400; `/api/health` reports `on-news`; language switching and the studio audio path work.
- Simulated GitHub Pages project path (`/on/`): every asset and data file loads through relative URLs; no root-absolute requests.
- Simulated custom domain without an API (`/api/news` → 404): the main page and studio fall back to snapshots and render.
- Audio: BGM starts with the broadcast, pauses/resumes with Play/Pause, follows the `M` key and panel toggle, and preserves `music=0` and true-zero volumes. Speech and music sliders update labels and URL independently.
- Layout: no horizontal overflow at 1600×900 or 390×844; the operator panel fits both.
- No page errors or unhandled rejections were captured during the interaction runs.

**Known limits**

- GitHub Pages cannot set custom security headers, so the local server's CSP/HSTS-style headers do not apply in production.
- The 16 MB FLAC is fine for the current footprint but is the largest per-session bandwidth cost; transcode to Opus/MP3 if studio traffic grows.
- This workspace has no `git` binary, so the audit changes remain uncommitted.

**Key files:** `DEPLOYMENT.md`, `README.md`, `DEVELOPMENT.md`, `tools/build_snapshot.py`, `.github/workflows/update-news.yml`, `assets/studio.js`, `index.html`, `assets/styles.css`

---

### C25 — Region-aware language selection

**Goal:** a first-time visitor lands on the channel for their region (Tamil Nadu → Tamil, Kerala → Malayalam, and so on) without overriding a manual choice, and the studio defaults to English.

**Changes**

- `assets/app.js` resolves the reader language in this order: `?lang=` → saved `on.lang` → 24-hour geo cache (`on.geo.lang`) → live `ipwho.is` lookup → browser language → English.
- The region map covers Indian states/UTs that have a supported channel, plus Sri Lanka → Tamil and Bangladesh → Bengali. Unsupported states/regions fall through to the browser language, then English.
- The lookup is capped at 1.5 seconds, sends `no-referrer`, and is skipped when a manual choice exists or `?geo=0` is present. A manual pick during an in-flight lookup sets `manualLanguageChoice` and wins.
- Auto-detected languages are not persisted as a manual choice; only an explicit click (or an existing saved key) is. `?lang=` applies to the current visit.
- The main reader now accepts `?lang=` for links and testing.
- `assets/studio.js` defaults to English instead of Tamil when `?lang=` is absent.
- `server.py` CSP `connect-src` allows `https://ipwho.is` so live mode can perform the lookup.
- README, DEPLOYMENT, and the decision table document the chain, mapping, privacy, and opt-out.

**Verification**

- Region mapping verified for TN/PY, TG/AP, KA, KL/LD, WB/TR/AN, MH, UP/DL, LK, BD, US/CA, and Punjab (no match).
- Mocked `ipwho.is` end to end for every mapped region: the page switched channel, wrote the 24-hour cache, and produced no page errors.
- Verified `?lang=` override (not persisted), `?geo=0` (no request, no cache), fresh vs stale cache, saved-choice override, failed request, the 1.5-second timeout, and a manual click during an in-flight lookup.
- Studio verified to open on English and switch with `?lang=ta`.
- The sandbox browser has no external network, so the live `ipwho.is` request could not be exercised directly. The endpoint's CORS header (`access-control-allow-origin: *`) and response shape were confirmed with `curl`, and the full flow was exercised with a mocked response.

**Key files:** `assets/app.js`, `assets/studio.js`, `server.py`, `README.md`, `DEPLOYMENT.md`, `DEVELOPMENT.md`

---

### C26 — Abbreviation-aware speech chunking

**Goal:** stop the reader from pausing inside a single sentence when the text contains dotted initials or abbreviations, and keep complete sentences in one utterance where the engine allows it.

**Changes**

- Added `assets/speech-text.js`, a shared splitter loaded by both `index.html` and `studio.html`.
- It keeps dotted initials and abbreviations in one sentence: `T.V.K`, `U.S.`, `M.K. Stalin`, `C. Sadanandan`, `Dr.`, `p.m.`, `Ph.D`, and Indic forms such as `தி.மு.க.` and `श्री.`.
- It recognises `.`, `!`, `?`, `…`, `।`, `॥`, `。`, `！`, and `？` as sentence ends, plus trailing quotes/brackets.
- A full stop before a lowercase continuation is treated as mid-sentence, which catches `T.V.K can ...` and dialogue tags such as `"Really?" she asked`.
- The reader's cap is now per-language, targeting about 12 seconds (`speechChunkLimit()` in `app.js`, roughly 115–176 characters). Long sentences are split at the comma/semicolon in the second half of the window, otherwise at a word boundary.
- The studio's `splitChunks()` now delegates to the same helper while keeping its per-language profile limits.
- README and this guide describe the new behaviour.

**Verification**

- Unit-tested sentence splitting for `Party T.V.K can combine their fags together.`, `BJP MP C. Sadanandan ...`, `A. P. J. Abdul Kalam ...`, `M. K. Stalin ...`, `The U.S. Army ...`, `He met Dr. Rao at 5 p.m. yesterday.`, `3.5 lakh`, `No. 5`, `example.com`, `info@example.com`, Hindi/Bengali dandas, `திரு.`, `க. ராமன்`, and `தி.மு.க.`/`பா.ஜ.க.`.
- Verified the full `T.V.K` sentence and `Dr. Rao ... p.m.` stay in a single chunk, short sentences still merge, and an over-long sentence splits without losing words.
- Mocked `speechSynthesis.speak` on the real English and Tamil feeds: the first story's `BJP MP C. Sadanandan ...` title was spoken in one chunk, and long descriptions split at a comma.
- Both pages load the helper with no page errors; the studio returns the same chunk for the `T.V.K` example.

**Key files:** `assets/speech-text.js`, `assets/app.js`, `assets/studio.js`, `index.html`, `studio.html`, `README.md`, `DEVELOPMENT.md`

---

### C27 — Studio layer visibility

**Goal:** let an operator composite the broadcast like a vision mixer: hide or show the anchor with subtitles, the story cards with the next card, and the image screen independently, without stopping the show.

**Changes**

- Added three checkboxes to the studio panel: **Anchor + subtitles**, **Cards + next**, and **Image screen**.
- `assets/studio.js` keeps the layer state and applies body classes (`is-anchor-hidden`, `is-cards-hidden`, `is-screen-hidden`); the scene, speech, timers, and story progress keep running while a layer is hidden.
- `assets/studio.css` hides the corresponding elements: `.studio-stage` + `.studio-subtitle`, `.studio-lower-third` + `.studio-next`, and `.studio-wall-screen`.
- New URL parameters `anchor=0`, `cards=0`, and `screen=0` mirror the toggles and are written back by `syncUrl()`, so a saved studio link restores the same compositing.
- Keyboard shortcuts: `A` anchor, `T` cards, `S` screen.
- README documents the controls, URL parameters, and shortcut additions.

**Verification**

- Toggled each layer on and off while a story was playing: the hidden layer disappeared, speech and progress continued, and switching it back showed the current story immediately.
- Verified URL round-trip for `?anchor=0`, `?cards=0`, and `?screen=0`, including combinations with `?green=1` and `?images=0`.
- Confirmed checkbox state, keyboard shortcuts, and panel hint stay in sync.
- Checked 1600×900 and 390×844: hiding a layer does not shift the stage or the remaining overlays, and the taller control panel scrolls inside its own height on short previews instead of overflowing.

**Key files:** `studio.html`, `assets/studio.js`, `assets/studio.css`, `README.md`, `DEVELOPMENT.md`, `DEPLOYMENT.md`

---

### C28 — Studio compositing and mobile controls

**Goal:** keep the image screen visible in green-screen mode when the operator wants graphics keyed with the presenter, make the operator panel easier to scan, and ensure every desktop control is reachable on a phone.

**Changes**

- Green-screen styling no longer hides `.studio-wall-screen`; it hides the room, floor, grid, vignette, watermark, and `.screen-glow` only. The **Image screen** toggle and `?screen=` still control the screen itself, including while green is on.
- `studio.html` rebuilds the panel into a fixed header (`ctrlHead`, `ctrlClose`) plus a scroll body (`ctrlScroll`) with sections: Quick presets, Broadcast, Voice & audio, Presenter, Story graphics, Playback.
- Added preset buttons (`data-preset`): **Full studio**, **Graphics only**, **Presenter only**, **Green key**, **Green + screen**, and **Reset layout**. Presets change layers/backdrop only; they never stop the story, language, audio mix, or current action.
- `assets/studio.js` adds `applyGreenState()`, `setGreenScreen()`, `LAYER_PRESETS`, `applyPreset()`, and `resetLayout()`. The green checkbox and `G` shortcut share the same path, and all layer toggles stay in sync with URL state.
- `assets/studio.css` gives the panel a column layout, section grid, and card styling. At ≤900px the panel narrows and uses two columns; at ≤640px it becomes a near-full-screen scrollable sheet with safe-area padding. The wall screen and next card now stay visible at small sizes instead of being hidden.
- `assets/styles.css` exposes the main-page player tools at ≤860px instead of hiding them, keeps the timing visible at narrower desktop widths, and at ≤620px uses a two-row dock so timing, speed, stop, and settings remain reachable. The settings popover is height-limited to stay inside the viewport, with safe-area offsets for the dock and toasts.

**Verification**

- Studio, 1600×900: green screen on with **Image screen** checked kept the wall screen at `display:block` (624×351); `?green=1&screen=0` hid it; toggling the checkbox hid/showed it live.
- Presets: Full studio, Graphics only, Presenter only, Green key, and Green + screen produced the expected layer classes, body flags, and URL parameters; Reset layout restored shot/scene/model/card defaults; the header close button hid the panel.
- Studio, 500×758 / 500×560 / 390×844: the panel opened at viewport bounds, `ctrlScroll` scrolled from top to the hint, no horizontal overflow, and the wall screen plus next card remained visible at reduced sizes.
- Main page, 500×758 / 800×900 / 900×800: player tools were visible, speed/stop/settings/timing reachable, settings popover fully inside the viewport, and the language menu stayed on-screen with all 8 options.
- Regression: `test_studio_layers.py` and `test_speech_sweep.py` pass with no failures, including green-screen layer combinations, speech continuity, and abbreviation-aware chunking.

**Key files:** `studio.html`, `assets/studio.js`, `assets/studio.css`, `assets/styles.css`, `README.md`, `DEVELOPMENT.md`, `DEPLOYMENT.md`, `STREAMING.md`

---

### C29 — Direct studio placement

**Goal:** let the operator position and resize the presenter and story graphic directly on the stage, with every value shareable through the URL, without scaling or cropping the story text.

**Changes**

- `studio.html` adds an **Arrange** section with **Arrange on stage**, **Reset placement**, **Copy studio link**, and a live readout. It also adds the hidden `layoutEditor` overlay (presenter/card frames plus four corner handles each), safe-area guides, and the floating `layoutToolbar` with Presenter/Story-card chips, Guides, Reset, Copy link, Done, and a keyboard hint.
- `assets/studio.js` adds `numberParam()` and placement fields `modelX`, `modelY`, `modelScale`, `cardX`, `cardY`, `cardScale`, plus `arranging`, `arrangeTarget`, and `guides`. `applyPlacement()` writes additive CSS variables (`--model-dx`, `--model-dy`, `--model-zoom`, `--card-dx`, `--card-dy`, `--card-zoom`) on the body. `positionEditorFrames()` derives the presenter frame from the stage rect, shot/framing presets, and placement values, and tracks the story card from its live bounding rect.
- Pointer drag moves the selected target in stage percentages (presenter) or viewport units (card). Corner handles resize the presenter based on the pointer's distance from the frame centre, and change the story card's width multiplier while keeping the opposite edge still. Arrow keys nudge by 1 (0.2 with `Alt`), `Shift`+arrow resizes, `Esc` exits, and `Done` returns to the normal studio. `setArrangeMode()` hides the operator panel, removes `is-idle`, hides the panel with CSS, and polls the card rect every 220ms while editing so reflow/transition changes keep the frame aligned.
- `applyLayout()` calls `applyPlacement()`; `resetPlacement()` clears only free offsets; `resetLayout()` clears them too. `syncUrl()` writes each placement value only when it differs from its default (`0`, `0`, `1`, `0`, `0`, `1`). `copyStudioLink()` uses the Clipboard API with a selection fallback.
- `assets/studio.css` layers the offsets over the existing `--model-x/-y/-scale` and `--card-x/-bottom/-width` presets. The story card uses `width: calc(var(--card-width) * var(--card-zoom))`, so resizing reflows text; the presenter uses `translate(...) scale(...)` with the added offsets. Arrange mode disables the transform transition for instant dragging, keeps the cursor visible, and provides desktop/mobile toolbar and 22px touch handles.
- Documentation is updated across `README.md`, `STREAMING.md`, and `DEPLOYMENT.md`.

**Verification**

- Desktop, 1440×900: entered Arrange from the panel, both frames aligned with the rendered presenter and lower-third, and the panel/editor swapped cleanly. Dragging the card 40px right and 20px down wrote `cardX=2.78&cardY=2.46`; resizing from the south-east handle to 122% wrote `cardScale=1.22` and the card reflowed from 342px to 263px tall with no clipped content. Presenter corner resizing grew the zoom to 111% from the south-east and 129% from the north-west, and dragging back in shrank it again; arrow nudging added `modelX=3&modelY=2`, `Shift`+arrow raised `modelScale` to 1.13.
- URL round-trip: reloading the copied URL restored all six placement values and the same card width/position. Reset placement removed the six parameters and restored the style variables to their defaults; Reset layout also restored shot/scene/preset defaults.
- Layers and composites: hiding the card hid its frame, hiding the anchor hid the presenter frame, and both returned when shown again. `?green=1&screen=1` kept the screen visible and `screen=0` hid it while placement parameters were active.
- Mobile, 500×674: the arrange toolbar fitted at 484px wide with two compact rows, frames tracked their graphics, `cardX=8&cardY=-1.48` was written by a 40px right/10px up drag, touch handles were 22px, and Done restored the hidden panel/cursor state.
- No console/runtime errors observed; existing presets, layer toggles, speech, music, and green-screen paths were unchanged.

**Key files:** `studio.html`, `assets/studio.js`, `assets/studio.css`, `README.md`, `DEVELOPMENT.md`, `DEPLOYMENT.md`, `STREAMING.md`

---

### C30 — Expanded Arrange targets

**Goal:** make every practical broadcast overlay directly movable and resizable, including the image screen, next card, and subtitles, while keeping all placement values shareable through the URL and preserving text reflow.

**Changes**

- `studio.html` replaces the two Presenter/Story-card toolbar chips with a compact `layoutTargetSelect` covering presenter, story card, image screen, next card, subtitles, ticker, top bar, and watermark. It adds `screenFrame`, `nextFrame`, `subtitleFrame`, `tickerFrame`, `topbarFrame`, and `watermarkFrame` to the editor. The ticker exposes only its top handles and the top bar only its bottom handles so neither row puts handles off-screen. The top bar, ticker, and watermark receive stable ids.
- `assets/studio.js` adds `ARRANGE_META`/`ARRANGE_ORDER` and state fields `screenX/Y/Scale`, `nextX/Y/Scale`, `subtitleX/Y/Scale`, `tickerX/Y/Scale`, `topbarX/Y/Scale`, and `watermarkX/Y/Scale`, each read through `numberParam()`. `targetElement()`/`targetFrame()` map each target to its live element and editor frame.
- `applyPlacement()` now writes one `--<target>-dx`, `--<target>-dy`, and `--<target>-zoom` triple per target. `positionEditorFrames()` keeps the presenter's stage-derived frame and measures every other target from its rendered bounding rect, so reflow, scale, and translation are all reflected.
- Resize strategies: presenter, top bar, and watermark use centre-distance uniform scaling; story card, image screen, next card, and subtitles change width with opposite-edge anchoring; ticker changes height from its top edge. Arrow nudging, `Shift`+arrow resizing, `Alt` fine steps, drag/resize, and `resetPlacement()` are generalized over all eight targets. `syncUrl()` writes every placement parameter and omits defaults (`0`, `0`, `1`).
- `assets/studio.css` adds additive `translate`/`scale`/width/height variables for the six new layers. Width-based targets keep their text reflowing; subtitle zoom multiplies both max-width and font-size. During Arrange, hidden layers (including the lower third), empty subtitles, and empty next-card titles are revealed with editing placeholders; entry transforms and transitions are disabled so the frame hugs the final on-stream position. On phones the subtitle uses a zoomable width instead of `width:auto`, the toolbar becomes two rows with a full-width target picker, and selecting **Top bar** drops the toolbar below the top-bar frame so it remains touch-draggable.
- Documentation is updated across `README.md`, `STREAMING.md`, `DEPLOYMENT.md`, and this checkpoint.

**Verification**

- Desktop, 1440×900: all eight frames appeared and tracked their graphics. Each new target moved and resized through synthetic pointer events and wrote its own URL parameters; representative results included `screenX=6.81&screenY=1.97&screenScale=1.13`, `nextScale=1.2`, `subtitleScale=1.11`, `tickerScale=2.32`, `topbarScale=1.1`, and `watermarkScale=3`. Reloading the copied URL restored every CSS variable exactly.
- Reflow: widening the subtitles left `scrollHeight === clientHeight` (88px) with no horizontal overflow; widening the next card increased its width from 346px to 511px while keeping the existing two-line clamp. No text was transformed or cropped by the placement layer.
- Arranging with cards/screen hidden revealed all eight frames and overlays for editing, then **Done**/`Esc` restored the hidden on-air layers. Green screen, presets, layer toggles, speech, music, and URL visibility parameters still passed regression checks. **Reset placement** cleared all 24 placement parameters; **Reset layout** also restored shot/scene defaults.
- Mobile, 500px-wide preview: the target picker and actions fitted in two toolbar rows, all eight frames remained reachable, every new parameter survived a URL round-trip, and there was no horizontal document overflow.

**Key files:** `studio.html`, `assets/studio.js`, `assets/studio.css`, `README.md`, `DEVELOPMENT.md`, `DEPLOYMENT.md`, `STREAMING.md`

### C31 — Optional studio features

**Goal:** add the practical studio capabilities that were previously only ideas — a capture-safe stream mode, manual breaking override, music ducking, branding, a rundown/timing panel, presentation templates, full-bleed photos, QR/social, sponsor slots, an offline card, subtitle styles, and combined look presets — without changing the default broadcast or breaking existing studio URLs.

**Changes**

- `assets/studio.js` adds `FEATURE_KEYS`/`FEATURE_PARAMS`, `state.features`, `feature(name)`, `setFeature()`, `applyFeatures()`, and `syncFeatureControls()`. All twelve flags are URL-backed (`stream`, `override`, `duck`, `brand`, `rundown`, `templates`, `photo`, `qr`, `sponsor`, `offline`, `substyle`, `looks`) and default off, so an existing link opens the original studio. `textParam()` and `hexParam()` join the existing `numberParam()`/`volumeParam()` helpers; all feature settings are restored from and written to `syncUrl()` only when non-default.
- The feature engine is centralized in `applyFeatures()`, which toggles `is-feature-<key>` body classes and calls `applyBrand()`, `applyTemplates()`, `applySubtitleStyle()`, `applyPhotoMode()`, `applySocial()`, `applySponsorCard()`, `applyOfflineCard()`, `applyOverride()`, and `renderRundown()`.
- **Stream mode:** `feature('stream')` auto-starts the broadcast, hides the start curtain, cursor, and status line, and makes a stage click ignore the panel; the `C` shortcut still opens it. `showControls()`/`hideControls()` also track `is-controls-open`.
- **Manual override:** `setBreaking()`, `applyOverride()`, `fillOverride()`, `obreak`, and the push/clear controls cancel speech, cancel advance and sponsor timers, mirror the headline/source/summary into the lower third, replace the ticker, and restore the current story when cleared. The on-air bar sits above the ticker so it does not cover the presenter's face; lower third, subtitles, and next card hide while it is visible.
- **Ducking:** `effectiveMusicVolume()` returns `musicVolume × duckVolume` while `state.ducking` is true. `setDucking()` is called from `startSpeech()`, pause/resume, `finishStory()`, `cancelSpeech()`, and voice checks, so the bed follows the speech lifecycle without changing the operator's music setting.
- **Branding:** `applyBrand()` writes the name/tagline, optional logo (with fallback to the animated mark), watermark, photo watermark, and offline mark, and sets `--accent`/`--accent-deep` from a validated hex value.
- **Rundown/timing:** `renderRundown()` builds rows with move-up/down, pin, remove, and per-story hold inputs. `storyHold`/`hold` sets a global hold; per-story `_hold` is session-only. `tickerSpeed` drives `setTicker()` (30–220 px/s). Sponsor insertion calls `maybeShowSponsor()` from `finishStory()`.
- **Templates and subtitles:** `applyTemplates()` writes `body.dataset.ltTemplate` and the tag label; `applySubtitleStyle()` writes `body.dataset.subtitleStyle`. Six lower-third variants and five subtitle treatments live in CSS.
- **Photo, social, sponsor, offline:** `setPhotoSource()` feeds the full-bleed layer from the same story image as the wall screen; the CSS hides it in green-screen, bare, Arrange, or image-hidden modes. `applySocial()` fills the handle/note and either uses `qrImage` or shows the decorative QR grid. `applySponsorCard()`/`maybeShowSponsor()` handle the timed bumper; `previewSponsor()` and `previewOffline()` expose the panel previews. `setOfflineCard()` is driven by a failed `loadNews()` and cleared on recovery.
- **Look presets:** `LOOK_PRESETS` combine scene, template, subtitle style, accent, and the needed feature flags. `applyLook()` applies them; `clearLookOverride()` runs on a manual template, subtitle, or accent change so a reload cannot re-apply an old `look=` over the operator's edit.
- `studio.html` adds the **Features** group and feature sections (override, rundown, branding, lower-third/subtitles, QR/social, sponsor, offline, look), the new overlay markup (`studioPhoto`, `studioBreaking`, `studioSocial`, `studioSponsor`, `studioOffline`), and brand hooks (`brandName`, `brandTag`, `brandLogo`, `photoBrand`, `watermarkText`).
- `assets/studio.css` adds the feature overlays, template/subtitle variants, stream-mode rules, panel inputs/rundown rows, photo drift, and mobile layout. Breaking and sponsor graphics hide lower third/subtitles, the mobile QR card sits above the subtitle, and the photo watermark sits below the clock.

**Verification**

- A 33-check Firefox suite (`/tmp/opencode/verify_c31.py`) passed after the work: twelve checkboxes, every flag in the URL, stream auto-start/click safety/`C`, override push/clear/mirroring, brand name/tag/watermark/accent, template/tag, subtitle style, QR/sponsor/offline previews and copy, rundown rows and reorder, photo mode, look presets, URL round-trip, mobile panel geometry, and zero runtime errors.
- Real speech/BGM measurement: base music `0.30`; during speech with `duck=1` it dropped to `0.054` (`0.30 × 0.18`); pause restored `0.30`; resume dropped again; `duck=0` stayed at `0.30`; toggling at runtime changed it immediately.
- Sponsor insertion was exercised through the normal `finishStory()` path by stubbing the speech engine to finish instantly: `sponsorEvery=1` showed the bumper between stories, `sponsorEvery=3` kept the first two transitions clean, and pausing during the bumper kept the next story waiting until Play.
- A simulated feed failure showed the offline card only with `offline=1`; reloading a working feed cleared it. `offline=0` showed no card.
- Screenshots at 1440×900 and 500×674 confirmed the breaking bar clears the presenter's face, the sponsor bumper reads as one card, the mobile QR card clears the subtitle, the photo watermark clears the clock, and the mobile panel fits with all twelve checkboxes.
- Arrange/regression suite (`/tmp/opencode/verify_expand.py`) passed 25/25 after the feature work: eight frames, drag/resize, text reflow, URL round-trip, hidden-layer editing, preset restore, green screen, layer toggles, and mobile toolbar layout.

**Key files:** `studio.html`, `assets/studio.js`, `assets/studio.css`, `README.md`, `DEVELOPMENT.md`, `DEPLOYMENT.md`, `STREAMING.md`

### C32 — Spoken manual overrides

**Goal:** make the manual override a full broadcast item, not just a graphic: read the operator's breaking headline and summary with the active channel voice, across all eight languages, while keeping pause/resume, clear, reload restore, and the story rundown coherent.

**Changes**

- `UI` gains a localized `breaking` cue for every channel (`Breaking news`, `அவசரச் செய்தி`, `ब्रेकिंग न्यूज़`, `బ్రేకింగ్ న్యూస్`, `ബ്രേക്കിംഗ് ന്യൂസ്`, `ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್`, `ব্রেকিং নিউজ`, `ब्रेकिंग न्यूज`). The banner flag and the spoken intro both use it, and `.breaking-flag` no longer wraps on phones.
- `overrideSpeechText()` builds the bulletin text from the cue, `ohead`, and `osummary`; `speakOverride()` stages it through the normal chunker, voice, pace, speech volume, watchdog, anchor gestures, and BGM ducking. If the operator supplied no headline or summary, the banner is intentionally silent.
- `state.overrideSpeaking` routes chunk completion to `finishOverrideSpeech()` instead of `finishStory()`: the override marks itself read, restores music, and deliberately does not advance or start a sponsor. `updateProgress()` uses `finishActiveSpeech()` for both silent and watchdog completion.
- `setBreaking(true)` and a second **Push override** start (or restart) the read, so edited copy can be re-announced without waiting for a new story. Pushing while paused stages the banner and Play reads it; clearing while paused calls `prepareStorySpeech()` so Play starts the current story from the top.
- `setFeature('override', false)` stops override speech and restores the current story or stages it for Play. `skipStory()` ignores Next while the override owns the air. `beginBroadcast()` reads a restored `obreak=1` instead of starting story 0, and `switchLanguage()` re-reads the override with the new channel voice. A voice change during override speech restarts the read with the selected voice.

**Verification**

- `/tmp/opencode/verify_override_tts.py`: **57/57** checks. All eight languages produced utterances tagged `ta-IN`, `en-IN`, `hi-IN`, `te-IN`, `ml-IN`, `kn-IN`, `bn-IN`, and `mr-IN` containing the localized cue, headline, and summary; the banner stayed on air with no story advance.
- Mid-broadcast push, second-push re-read, clear-to-normal-speech, pause/resume chunk restart, feature disable, and `stream=1` + `obreak=1` auto-read all passed. Disabling the feature removed the banner and resumed the story; the restored stream link read the override without a click.
- Real-engine check: `speechSynthesis.speaking` was true during the override, BGM dropped `0.30 → 0.054`, pause stopped speech and restored `0.30`, and Play produced another ducked utterance.
- `/tmp/opencode/verify_regression.py`: **18/18** checks covering URL round-trip/reload, branding, QR, sponsor and offline previews, sponsor insertion, offline failure card, look-preset ownership, normal broadcast startup, and the eight-target Arrange picker.
- Screenshots at 1440×900 and 500×674 with English, Hindi, and Tamil copy confirmed the localized flag fits, the banner stays above the ticker, and the panel hint reads correctly.

**Key files:** `assets/studio.js`, `assets/studio.css`, `studio.html`, `README.md`, `DEVELOPMENT.md`, `DEPLOYMENT.md`, `STREAMING.md`

### C33 — Override desk and enlarged media moments

**Goal:** extend the manual override from one quick banner into a small breaking desk: several complete topics, each with text and optional media, read through the normal speech pipeline, with the topic's image or video shown on the wall screen during the read and once on the enlarged screen after it.

**Changes**

- The operator panel gains **Studio** and **Override desk** tabs. Both panes live in the same panel and use `display: contents` so existing layout and mobile CSS keep working; the existing Manual override checkbox still controls the whole feature.
- Topic shape: `{ id, headline, source, summary, ticker, image, imageRemote, imageName, hasImage, video, videoRemote, videoName, hasVideo, fullscreen }`. The desk holds up to `TOPIC_LIMIT = 12` topics; `TOPIC_MEDIA_HOLD = 8000` and `TOPIC_MEDIA_DELAY = 600` control the post-read photo and the beat before it.
- Text is serialized to `localStorage` under `on-studio-override-topics`. Uploaded blobs are written to IndexedDB (`on-studio-override-media`) with `URL.createObjectURL` at runtime; remote `https:` URLs are sanitized by `safeUrl()`, while `safeMediaUrl()` additionally permits runtime `blob:` sources. Cleared media revokes its object URL and deletes the stored blob.
- `speakOverride()` no longer treats a full-screen video as a replacement for the read. Every topic goes through `overrideSpeechText()`, `splitChunks()`, the selected voice, pace, volume, watchdog, anchor gestures, and BGM ducking. A topic with no headline/summary still marks itself read and presents its media immediately.
- `finishOverrideSpeech()` calls `scheduleTopicMediaAfterSpeech()`, which waits `TOPIC_MEDIA_DELAY` and then calls `presentTopicMediaAfterSpeech()`. `state.mediaPresentedTopicId` guards the one presentation per read, so watchdog/chunk/manual completion cannot replay it; `resetTopicMediaPresentation()` clears the guard when a read starts, allowing an explicit **Re-read** to present again.
- `showTopicMediaStage()` handles both media kinds. Photos use `<img id="videoStageImage">` with `object-fit: contain`; videos use `<video id="videoStagePlayer">` and `player.muted = !topic.fullscreen`, so **Full screen + audio** adds the soundtrack rather than skipping the read. Photos schedule `TOPIC_MEDIA_HOLD`; videos close on `ended`. Videos get one muted fallback if audible autoplay is blocked, keeping native controls reachable for unmuting. Opening the stage calls `hideControls()` when the panel is open, so the media fills the screen and its Close button is not buried under the panel. `clearStatus()` dismisses the operator toast at the same moment, so no "topic on air" notice sits over the media; later errors still re-show a status.
- `setStageVideoSound()` owns runtime sound changes for the enlarged video: it sets `muted`/`defaultMuted`, resumes playback if unmuting paused it, and on a blocked audible attempt falls back to muted playback with the native controls and a status message, so the one-play moment never freezes.
- `hideVideoStage()` is now the shared teardown for both kinds: it clears the photo timer, the pending presentation timer, media sources, and the `is-video-stage` body class, then restores BGM through `syncBgm()`. `togglePause()` branches by `state.mediaStageMode`: video pause/play, or an exact remaining-time freeze/resume for the photo hold. The stage bar auto-hides after 3.2 s; `Esc`, **Close**, clearing the override, removing the topic, and switching topics dismiss it.
- `renderTopicScreen()` gives topic video priority over image on the wall screen and respects the existing **Image screen** layer toggle. `active topic id` travels as `otopic` only while the override is live; `obreak=1` restores that card and its media after **Go live** (or automatically with `stream=1`).
- Local `server.py` CSP was corrected for the new sources: `img-src 'self' data: https: blob:` and `media-src 'self' blob: https:`. The static build needs no change; on GitHub Pages the uploaded blobs are browser-local and remote media should use `https:` URLs.

**Verification**

- `/tmp/opencode/verify_topic_desk.py`: **44/44** checks. Desk tabs, add/reorder/remove, wall image and video during the read, the enlarged photo (7.9 s observed hold), no self-replay, re-read, Pause holding the photo for 9 s and Play finishing the remaining time, enlarged video muted by default and with sound under the checkbox, one play per read, media-only topics, `otopic` restore, legacy override with no media stage, CSP strings, and a 500 px phone layout without horizontal overflow.
- `/tmp/opencode/verify_override_regression.py`: **14/14** checks covering the legacy quick override (banner, Pause/Play, no advance, Clear-to-story), normal story advance, `stream=1` + `obreak=1` auto-read, the disabled audio checkbox without video, and video priority when a topic has both media.
- Production-readiness browser audit: **85/85** checks across 1440×900, 820×600, and 500×674. Covers console/CSP/resource cleanliness, panel fit and scrolling, long text/URL wrapping, 12-topic cap, image and video stages, unobstructed Close, video self-close, the post-read stage timing, the 8-second photo hold, desk persistence, the panel tucking away when the stage opens, and no operator toast over the media.
- Lifecycle regression with trusted clicks: **15/15** checks. Legacy override push/clear remains media-free, reorder works, wall media and `otopic` restore work, and **Full screen + audio** plays the enlarged video with sound; blocked audible autoplay keeps muted playback alive rather than freezing.
- Headless Firefox 160 was driven through Marionette using temporary local test assets; the audible-autoplay fallback was exercised with a long video.

**Key files:** `assets/studio.js`, `assets/studio.css`, `studio.html`, `server.py`, `README.md`, `DEVELOPMENT.md`, `DEPLOYMENT.md`, `STREAMING.md`

---

### C34 — Default in-browser studio voice (Ninada)

**Goal:** replace the browser's `speechSynthesis` default with a natural 24 kHz neural voice that runs entirely in the page, covers every channel, and never depends on which system voices a device happens to have installed.

**Delivered**

- **Engine:** [Ninada](https://github.com/hemanth/ninada) 5.1.2 (MIT), a VITS model with a `HiFi-GAN v1` studio vocoder and a distilled `c8c8_384 iSTFTNet` mobile vocoder, executed by ONNX Runtime Web (WASM). It supports the eight ON channels (`en, ta, hi, te, ml, kn, bn, mr`) plus Sanskrit and three other Indic scripts ON does not expose.
- **Vendored runtime:** `assets/vendor/ninada/ninada.mjs`, `LICENSE`, `VENDORED.md`, and `assets/vendor/ninada/ort/` (`ort.wasm.min.mjs`, `ort-wasm-simd-threaded.mjs`, `ort-wasm-simd-threaded.wasm`). The page never needs a CDN to speak.
- **Auto-update with local fallback:** `assets/tts-worker.js` asks `https://data.jsdelivr.com/v1/packages/npm/ninada/resolved?specifier=latest` for the newest version and imports `https://cdn.jsdelivr.net/npm/ninada@<version>/+esm` when reachable; otherwise it imports the vendored module. The model files are version-independent.
- **Models:** fetched from `https://huggingface.co/gnumanth/ninada` on first play per language and cached in CacheStorage (`on-ninada-models-v1`). Keys are `onnx[/_mobile]/{lang}.onnx` (male) and `onnx[/_mobile]/{lang}_female.onnx`; the studio tier is about 27.93 MiB, the mobile tier about 21.68 MiB.
- **Device tiers:** mobile when the user agent is mobile, `navigator.deviceMemory <= 4`, or `hardwareConcurrency <= 4`; otherwise studio. `?voiceTier=studio` or `?voiceTier=mobile` overrides the guess.
- **Worker synthesis:** inference runs in `assets/neural-tts.js` → `Worker('assets/tts-worker.js', { type: 'module' })`, so studio animation and ticker never block. The worker streams `Float32Array` PCM with `clauseIndex`/`clauseCount` metadata, honours `rate`, supports cancellation, and keeps a two-entry voice cache. ORT is passed in explicitly (`ort.env.wasm.wasmPaths` points at the vendored folder); bare module resolution of `onnxruntime-web` does not work in the browser.
- **Playback bridge:** `assets/neural-tts.js` owns one main-thread `AudioContext`, schedules chunks with an 8-second lookahead, exposes `progress`/`ready`/`clause` callbacks, and bounds `resume()` to 1.5 seconds so a blocked context returns `not-allowed` instead of hanging forever. It also exposes `stop()`, `dispose()`, and `voiceTier()`.
- **Fallback chain:** if the model cannot load, the worker uses Ninada's zero-dependency Klatt synthesizer; if the engine cannot run, the page uses the device voice. Neither failure leaves the channel silent or frozen.
- **Reader (`assets/app.js`):** prefs migrate once to version 2, where `engines[lang]` defaults to `ninada`; the device voice is still available. New `state.neural` bookkeeping, `neuralEnabled()`, `playbackAvailable()`, `speakNeuralArticle()`, a renamed `speakChunkSystem()`, neural pause/resume/stop, a Female/Male voice picker plus **Use device voice** / **Use studio voice**, a neural test voice, and boot-time `initNeuralVoice()`. Auto-start is skipped when Ninada is active because the `AudioContext` needs a gesture.
- **Studio (`assets/studio.js`):** `state.engine` (default `ninada`, `?engine=system` overrides), `state.neuralVoice` persisted under `on-studio-neural-voice`, `neuralActive()`, per-sentence `speakNeuralChunk()` with a device-voice fallback, pause/cancel, a voice picker that lists **ON Studio · Female/Male** before device voices, download progress in the status line, and a click/Play retry when the audio context was blocked. `initNeural()` runs before the voice list so the picker is correct on first paint.
- **i18n:** `assets/languages.js` gained `voiceFemale`, `voiceMale`, `studioVoiceHint`, `neuralPreparingMb`, `neuralPreparingCached`, `neuralReady`, `neuralFallback`, and `neuralFallbackSystem`, and the old "offline voice" strings were rewritten as studio-voice copy in all eight languages.
- **CSP:** `server.py` now allows `https://data.jsdelivr.com` in `connect-src` alongside jsDelivr, Hugging Face hosts, `blob:`, and `'wasm-unsafe-eval'`.

**Measured performance**

- Mobile tier on a 2-core AMD A4-4350B: roughly 2.3–2.8× real time.
- Studio tier on the same machine: roughly 7.9× real time.
- Threads stay unavailable because static hosts send no COOP/COEP; a same-origin COI iframe did not become cross-origin isolated either, so the worker stays single-threaded.

**Verification**

- Headless Firefox: worker synthesis with both the vendored and CDN engines; mobile-tier model download with progress; all eight languages boot with the correct Female/Male options and translated copy; reader download → Reading → pause/resume → next story; studio download → "ON Studio voice · Female · 22 MB" → pause/resume → Female→Male → Telugu channel; and the enlarged topic image still opens after override speech.
- The audible path was exercised with an injected fake `AudioContext`, because headless Firefox cannot resume a real one. Real-device audibility should still be spot-checked before a live show.

**Key files:** `assets/neural-tts.js`, `assets/tts-worker.js`, `assets/vendor/ninada/`, `assets/app.js`, `assets/studio.js`, `assets/languages.js`, `index.html`, `studio.html`, `server.py`, `README.md`, `STREAMING.md`, `DEPLOYMENT.md`, `DEVELOPMENT.md`

**Notes**

- This supersedes the MMS/Transformers.js voice in C3. The old engine and its non-commercial checkpoints were removed.
- The first play in a language downloads its model; the UI must always show progress so a cold start does not look like a freeze.
- Keep the device voice reachable. It is the only option on browsers without WASM/Web Audio and the simplest way to avoid third-party downloads.

---

### C35 — Override auto-return and split operator tabs

**Goal:** let a finished override hand the broadcast back to the normal rundown on its own, and make the operator panel easier to scan by giving language and voice their own tabs. The separate Override desk had made the legacy single-banner controls in the Studio tab redundant, so they were removed as well.

**Delivered**

- **Automatic return:** after an override topic finishes reading and its one enlarged media moment ends, `maybeResumeAfterOverride()` clears the override with `setBreaking(false, { resume: false, status: 'Override complete — resuming the rundown' })` and calls `nextStory()` to continue with the next regular story. It is gated on `state.autoAdvance`, `state.started`, and `!state.paused`.
- **Media-aware timing:** the return waits for the enlarged stage (`state.videoStageActive` / `state.mediaPresentTimer`) instead of cutting a photo or video short. Photos hold for `TOPIC_MEDIA_HOLD` (8 s), videos end on `onended`, and closing the stage with `Esc`/ **Close** returns immediately. Topics without media use a short `1800 ms` fallback timer; a topic with media that fails to display still returns rather than lingering.
- **State and helpers:** new `state.overrideReturnPending` and `state.overrideReturnTimer`, plus `cancelOverrideReturn()`, `maybeResumeAfterOverride()`, `scheduleOverrideReturn()`, and `finishMediaStage()`. Starting a new read, clearing by hand, pausing, turning **Auto advance** off, or disabling the override feature cancels a pending return. Play resumes a return that was held by a pause.
- **`setBreaking` options:** `setBreaking(active, options = {})` gained `options.resume` and `options.status`. A manual **Clear override** keeps `resume` unset and re-reads the interrupted story; the automatic return passes `resume: false` so it advances instead of repeating.
- **Four operator tabs:** the panel now has **Broadcast | Voice & audio | Studio | Override desk**, with **Broadcast** active by default. **Broadcast** holds the channel language, shot, scene, and green screen; **Voice & audio** holds the studio/device voice, speech pace, speech and music volume, **Test voice**, and background music. The **Studio** tab keeps presets, features, rundown, branding, graphics, arrange, and playback. Tabs wrap on narrow screens (`flex-wrap: wrap`) and `setControlTab()` drives all four panes generically.
- **Legacy override removal:** deleted the Studio tab's **Manual override** section (`ctrlBreaking`, `ctrlOverrideHeadline`, `ctrlOverrideSource`, `ctrlOverrideSummary`, `ctrlOverrideTicker`, `ctrlPushOverride`, `ctrlClearOverride`), the `featOverride` feature checkbox, the `state.overrideHeadline`/`overrideSource`/`overrideSummary`/`overrideTicker` values, `legacyOverride()`, `hasLegacyOverrideCopy()`, and the `ohead`/`osource`/`osummary`/`oticker` URL parameters. `activeOverride()` now falls back to `emptyOverride()`, and `activateTopic()` still enables `override=1` automatically the first time a card goes on air.
- **Copy:** the Override desk hint and the stage labels describe the automatic hand-back, and the panel's default tab puts the language selector in front of the operator.
- **Docs:** `README.md`, `STREAMING.md`, and `DEPLOYMENT.md` were updated for the tabs, the desk-only override, the auto-return, and the removed URL parameters; the deployment checklist now verifies the hand-back and the split tabs.

**Verification**

- Headless Firefox (`/tmp/opencode/marionette.py`) on the local `server.py` (CSP on): all four tabs render with **Broadcast** active, `ctrlLang` and the voice picker appear in their own panes, the legacy fields are absent, and the console is clean.
- Auto-return exercised through a fake `AudioContext` on a static server: a no-media topic returned after its read, a photo topic held the stage ~8 seconds before returning, a video topic returned when the clip ended, and an early **Close** returned immediately. Every case advanced to the story that was **Next** before the override.
- Gating: pausing mid-override kept it on air until Play; turning **Auto advance** off kept it on air until it was re-enabled; re-enabling continued the hand-back. After returning, the URL had `override=1` but no `obreak`, `ohead`, or other legacy parameters.
- All eight languages still switch from the **Broadcast** tab with localized headlines and voices, and a 500 px-wide window keeps the four tabs on one row with no horizontal overflow.

**Key files:** `studio.html`, `assets/studio.js`, `assets/studio.css`, `README.md`, `STREAMING.md`, `DEPLOYMENT.md`, `DEVELOPMENT.md`

**Notes**

- Keep `resume: false` for the automatic path. The manual **Clear override** is the only place that should re-read the interrupted story.
- Media-stage closes must call `finishMediaStage()`, not `hideVideoStage()`, so the return fires. Re-reads and clears still use `hideVideoStage()` directly so a new read cannot end itself.
- There is no `git` binary in this environment, so C35 is uncommitted; no Chrome/Chromium or Node is installed, so browser verification uses headless Firefox.

---

### C36 — S-class reader redesign: "The Signal Room"

**Goal:** replace the warm-editorial reader look with a distinctive, high-craft broadcast-observatory interface that strictly obeys the 60-30-10 colour rule, keeps every existing reader feature and JS hook intact, and stays legible in both themes and all eight languages.

**Delivered**

- **New stylesheet `assets/s-class.css`** (~3,160 lines) loaded right after `assets/styles.css`, so the reader is restyled without rewriting the legacy sheet. Legacy tokens (`--bg`, `--surface`, `--ink`, `--accent`, `--saffron`, `--green`, …) are remapped to the new `--sc-*` palette at `html[data-theme], html[data-theme][data-lang]` specificity, so existing components and language blocks pick up the new colours. Fonts are only declared on `:root`, leaving the existing Tamil `Noto Serif/Sans Tamil` overrides in `styles.css` in charge.
- **Palette (60-30-10):**
  - Dark theme — 60% dominant Void Navy `#05080f`; 30% Carbon Slate panels `#0c1322` / `#111c32` / `#182746`; 10% Volt Lime accent `#d7ff3f` with near-black accent ink `#0a1100`. Ink is warm ivory `#f5f2e9`.
  - Light theme — 60% Bone Paper `#f4f0e6`; 30% Warm Linen panels `#fbf8f1` / `#e9e2d4` / `#ddd4c2`; 10% Vermilion accent `#ff4a1c` with dark accent ink `#140a06` (chosen for WCAG contrast on vermilion). Ink is `#101218`.
  - Accent is reserved for primary CTAs, live signals, focus rings, active filters, playing states, and small editorial marks. Console surfaces (on-air portal, queue, closing card, player dock, settings popover) share fixed dark `--sc-console-*` tokens in both themes so they read as one continuous broadcast instrument.
- **Signature visuals:**
  - Fixed left **signal spine** on ≥1200px (`#spineFill` scroll-progress bar, `ON · SIGNAL` vertical label, mini equalizer that animates while speaking), alongside the existing grid/ambient page wash.
  - **Hero:** outlined ghost "ON" watermark, accent-dot eyebrow pill, telemetry strip (`.hero-meta`), pill CTAs.
  - **On-air portal:** rotating conic aurora, scanlines, grid stage behind the anchor/orb, accent-bar glass copy panel.
  - **Ticker:** dark scanning ribbon with an accent LIVE pill.
  - **Lead card:** masked gradient border with an accent flare, inset rounded media, ghost "01" index, accent kicker pill, accent Listen pill that flips to ink when playing.
  - **Queue console:** dark glass panel with accent count badge and accent current-row marker.
  - **Bento news grid:** every 5th card spans two columns as a horizontal story; CSS-counter ghost numbers; inset rounded media; accent playing outline.
  - **Filters:** pill chips with accent active state.
  - **Sources:** sticky intro, cards with giant ghost counts and an accent hover line.
  - **Closing panel:** striped console card with giant outlined "ON" and an accent CTA.
  - **Player dock:** dark glass with accent progress, squircle wave tile, accent play button with pulsing speaking ring; settings popover is dark-themed and sits above the dock (`.player-dock` keeps `overflow: visible`).
- **Theme default:** `index.html` now starts with `data-theme="dark"` and theme-color `#05080f`; `app.js` defaults to `'dark'` when no `on.theme` is saved and updates the meta theme-color to `#05080f` / `#f4f0e6`. Theme toggle, persistence, and light theme are unchanged.
- **Scroll state:** `app.js` gained `els.spineFill` and `updateScrollState()`, which toggles the header `is-scrolled` class and scales the spine fill by scroll progress (bound to scroll + resize, run once at start).
- **Responsive + language:** dedicated overrides at 1180 / 1080 / 860 / 720 / 620 / 480 / 390px and a prefers-reduced-motion block inside `s-class.css`. Tamil-specific line-height/letter-spacing adjustments cover hero, lead, on-air, closing, and featured card titles. No new translatable copy was added — only decorative `ON`, `ON · SIGNAL`, and `01`.
- **Bug fixes found while verifying:** ≤620px on-air card keeps `align-items: stretch` and the stage full-width (it had collapsed to 2px); desktop on-air card min-heights trimmed (548px / 1080: 520px, stage 290 / 272) so the English hero clears the fixed dock at 900px height; featured-card ghost number softened with title padding; ≤390px header/studio/lang controls compacted with `white-space: nowrap` so 320px stays on one row; `.hero { align-items: start }` so tall Tamil titles do not push the portal under the dock.

**Verification**

- Headless Firefox via Marionette (`/tmp/opencode/marionette.py`) against live `server.py` (`?static=1`) and a temporary same-origin iframe harness on port 8091 for true sub-500px CSS widths (Firefox clamps real window width to 500px).
- Desktop 1440: dark and light (clicked `#themeBtn`) — no horizontal overflow, correct body/token/meta colours, lead/queue/grid/sources/closing/footer render properly, scroll spine `scaleY(0.369)` at 1600px and header `is-scrolled` toggles.
- Interactions: source filter works (BBC World → 11 stories from 1 source, all restores); simulated playing state flips lead pill to ink, shows dock speaking ring, and accents the dock border; desktop settings popover `[869,133,1309,712]` sits above the dock (top 718) and hit-tests inside; theme toggle persists `on.theme`; language menu switches to Tamil with `Noto Serif Tamil` and localized copy.
- Tablet 820: single-column hero, 2-column on-air grid (stage 281×236), vertical lead, full-width queue, 2-column news grid, no overflow.
- Mobile harness: 390px and 320px no horizontal overflow; header fits (right edge 378 at 390, 308 at 320); 390 settings popover `[52,67,492,637]` is fully in view.
- All eight languages (`en, ta, hi, te, ml, kn, bn, mr`) at 390px: no overflow, header right 378, stage 340×250; Tamil 1440 hero 92px / 390 hero 46.8px in `Noto Serif Tamil`; light and Malayalam 390 screenshots reviewed.
- Server log: all assets 200, zero 404s.

**Key files:** `assets/s-class.css` (new), `index.html`, `assets/app.js`, `README.md`, `DEVELOPMENT.md`

**Notes**

- Keep new reader overrides in `s-class.css` rather than editing `styles.css`; the legacy sheet remains the base and the two cascade in that order.
- `assets/styles.css` was left unchanged.
- There is no `git` binary in this environment, so C36 is uncommitted; no Chrome/Chromium or Node is installed, so browser verification uses headless Firefox. Sub-500px widths need the iframe harness because Firefox enforces a 500px minimum window width.

### C37 — Production-readiness QA pass

**Goal:** verify the reader end to end before a production push, fix any real bugs, and confirm accessibility, responsive behaviour, offline/error states, and server hygiene.

**Fixed**

- **Settings dialog accessibility (`index.html`, `assets/app.js`):** `#settingsBtn` now declares `aria-controls="playerSettings"`; the popover is a labelled `role="dialog"` (`#settingsHeading`); opening moves focus to `#closeSettingsBtn`; closing via the close button, outside click, or `Escape` returns focus to `#settingsBtn` when focus was inside; `Escape` closes the settings popover.
- **24px tap targets (`assets/s-class.css`):** `.read-link` and `.footer-link` gained `min-height: 24px`; `.card-title a` gained `padding-block: 2px` (keeps the three-line clamp intact, no inline-block); `.ticker-refresh` is at least 24px square when the label collapses to its icon at ≤620px.
- **WCAG AA text contrast (`assets/s-class.css`):** dark `--sc-muted-2` → `#838a9f` and light `--sc-muted-2` → `#675f53`; light `--sc-spine-ink` alpha 0.62; light `.hero-title em` uses `--sc-accent-deep`; `.listen-pill .card-duration` opacity 0.85; queue numbers/times and player kicker/timing use `--sc-console-muted` with `.timing-sep` at full opacity; filter chip counts at full opacity (active badge tint 8%); source card counts use `--sc-muted-2` with `--sc-accent-deep` hover; closing-card eyebrow uses 78% console ink over its accent glow; light-theme player dock opacity 96% so accent state text passes over Bone Paper. The 176–191 visible text nodes per theme (including the open settings popover) now all clear AA (4.5:1 normal, 3:1 large).

**Verified**

- Static checks: `py_compile` for `server.py` and tools; `bash -n` for shell scripts; valid `data/*.json`; `feeds.json` 8 languages; no duplicate ids, inline scripts/handlers, missing `alt`, unbalanced tags, or CSS `url()` refs.
- Server/API: live `/api/news` returns articles for all 8 languages with full source counts; `/api/health` 200; invalid language 400; `OPTIONS /api/news` 204; missing path 404; CSP, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, API CORS/no-store headers present.
- Desktop E2E (174 checks): render, DOM/a11y audit, load more, filters, 8 languages via menu, theme toggle + reload persistence, settings position/focus/Escape/outside click, preferences, engine switch, fake-speech player flow (play/pause/resume/next/prev/auto-advance/card listen/speed/keyboard/stop), refresh, 3D anchor, scroll spine/header state, `?lang=` override, zero page console errors.
- Static-mode E2E (33 checks): snapshot load/toast/status, all 8 languages, direct `?lang=ml`, geo cache fresh/expired and manual-language precedence, zero console errors.
- Edge/offline E2E (27 checks): complete outage error state + retry + Hindi localization; offline fallback preview/toast/refresh/Tamil localization/static fallback; partial source outage status "7 of 8 feeds live", failed source card/chip/tooltip, empty-state filter, recovery.
- Responsive E2E (284 checks): real Firefox widths 1440→500 and iframe-harness widths 480/414/390/375/360/320 with 844/667/568 heights — no horizontal overflow, header/hero/dock fit, grid/hero/lead breakpoints, settings popover scroll reachability, language menu fit, tap targets ≥24px, all 8 languages at 390 and 320, light theme at 390/320.
- Contrast audit: 191 visible text nodes per theme → 0 below AA; `studio.html` loads with active anchor canvas, no overflow, no console issues.

**Key files:** `assets/app.js`, `assets/s-class.css`, `index.html`, `DEVELOPMENT.md`

**Notes**

- Verification was headless Firefox + Marionette only; sub-500px widths use a temp same-origin iframe harness. No Chrome/Chromium, Node, or `git` is available here, so changes remain uncommitted.
- Headless Firefox does not advance CSS transitions/animations without page activity; theme/chip colour checks freeze transitions before reading computed styles.

### C38 — Selectable female/male anchor models

**Goal:** add a female and a male 3D presenter and let operators switch between them without reloading; use the female avatar by default (matching the default female studio voice) and expose the choice in both the reader settings and the studio operator panel.

**Added and changed**

- **Anchor model registry and runtime swaps (`assets/anchor.js`):** replaced the single `assets/model.glb` URL with `DEFAULT_MODEL = 'female'` and `MODEL_URLS` (`assets/female_model.glb`, `assets/male_model.glb`). `mountAnchor({ model, fallbackModel })` accepts an initial selection and an optional fallback; the reader and studio pass `female` as the fallback when a saved/URL `male` model is requested. If an initial non-default model fails and a fallback is given, mount loads the fallback within the same renderer and reports the active model through `getModel()`; without a fallback it rejects and the caller keeps the orb/audio-only fallback. Exported `setModel(name)` swaps the live avatar and `getModel()` reports the active model, both also on the mounted API. Both GLBs share the same 73-joint skeleton and ARKit morph-target names (only female has extra `earring`/`haircut` nodes). A swap keeps the current avatar visible and animating while the next GLB loads, then atomically activates it: bones and morph entries are rebound, root x/y, scale, shadow, green-screen state, speech/action/gesture targets, and current morph weights are preserved. Old geometry, materials, and textures are disposed; stale requests are disposed via a request token; a failed load leaves the active model untouched. `setModel()` before readiness records a pending selection applied after the initial mount. The loading overlay is used only for the initial mount, not runtime swaps.
- **Reader selector and persistence (`index.html`, `assets/app.js`, `assets/languages.js`):** the settings popover gained a localized **3D anchor** select (`#anchorModelSelect`) with **Female** / **Male** options. The choice is stored as `anchorModel` in `on.player.preferences.v1`, restored into `state.anchorModel`, passed to `mountAnchor({ model })`, and updated in place with `setModel()`. Fresh readers default to `female`. Runtime swaps await `setModel()` and are request-token guarded; a failed swap (or a failed saved/initial male model after falling back to female) reverts state, persisted preference, and the select to the active model and shows the localized `anchorModelFailed` toast. A selection made while the initial mount is still loading is remembered and reconciled once the anchor is ready, so the latest choice wins without leaving a stale select/preference. `applyLanguage()` keeps the label, option text, and failure toast localized via `anchorModel`, `voiceFemale` / `voiceMale`, and `anchorModelFailed`: en `3D anchor`, ta `3D வாசிப்பாளர்`, hi `3D एंकर`, te `3D యాంకర్`, ml `3D അവതാരകൻ`, kn `3D ಆಂಕರ್`, bn `3D অ্যাঙ্কর`, mr `3D अँकर`.
- **Studio control and URL state (`studio.html`, `assets/studio.js`):** the **Presenter** section gained **Anchor model** (`#ctrlAnchorModel`, Female/Male). `state.anchorModel` defaults to `female`; URL key `anchorModel` is written only when `male`, restored on load (and passed to the initial `mountAnchor`), invalid values fall back to `female` and are stripped, and `resetLayout()` restores `female` and clears the parameter. Changing the select awaits `setModel()`, updates the URL, and reports `Anchor model: Female` / `Anchor model: Male`; a failed load reverts the control/URL to the active model and reports `Could not load that anchor model`. Swaps are request-token guarded, so rapid toggles settle on the last choice. Initial `anchorModel=male` with a missing male GLB falls back to female, clears the parameter, and reports `Male anchor model unavailable — using Female`; a selection made while the initial mount is loading is reconciled after mount and reverts on failure. Reset-layout swaps run with `announce: false` so neither success nor failure can overwrite `Layout reset`. The studio panel itself stays English by design.

**Production-readiness QA fixes (2026-12-18):** fault-injection browser QA found and fixed three failure-path gaps before the production push: (1) the reader performed runtime swaps fire-and-forget, so a failed male load left the select/preference on `male` while the active anchor stayed female, and a reload then lost the anchor hook to the orb fallback; (2) selecting a model while a slow initial GLB was still loading left reader/studio select, preference/URL, or studio status claiming the failed model; (3) `studio.html?...&anchorModel=male` with the male GLB 404 left studio controls/URL on male while showing the audio-only fallback. The fixes await and token-guard every swap and initial reconciliation, revert persisted/UI state on failure, add the localized `anchorModelFailed` reader toast, and use the new initial-mount `fallbackModel: 'female'` path so a missing male GLB degrades to the female presenter instead of losing the 3D anchor.

**Verified**

- **Reader (headless Firefox 162 + Marionette, plain static server):** fresh load requested only `female_model.glb`, with `getModel()` and the select both `female`, canvas visible and loader hidden. Settings popover showed `3D anchor` with Female/Male options, and fit inside the desktop viewport and a 390×844 mobile iframe viewport; selecting male there persisted `anchorModel: 'male'`. Switching female↔male while speaking with a held `present`/`weigh` gesture preserved `speaking`, `gesture`, `rootX`, all 21 snapshot morphs, and arm direction continuity (LeftHand deltas 0.001–0.035, well under the 0.12 threshold). Preferences saved `anchorModel: 'male'`; reload requested only `male_model.glb` and opened with Male selected; `anchorModel: 'robot'` in storage fell back to female and loaded only `female_model.glb`. All eight language switches preserved the active male model and updated the label/options to the expected translations.
- **Studio (same setup):** fresh load requested only `female_model.glb`; the Presenter select had Female/Male options and was visible/on-screen after pressing `C` and opening the Studio tab. Green screen, `shot=medium`, `modelSize=large`, and `modelAlign=right` survived female→male→female swaps while speech and the held `weigh` gesture continued (LeftHand delta 0.017–0.035). Selecting Male loaded `male_model.glb`, wrote `anchorModel=male`, showed `Anchor model: Male`, and coexisted with layout params. Rapid toggles settled on the final selection. **Reset layout** while on male asynchronously swapped back to female, cleared `anchorModel` and layout params, restored `body.dataset.modelSize = 'medium'`, `center` alignment, `wide` shot, and kept status `Layout reset` after a deliberately delayed 1.5 s swap. Fresh navigation with `anchorModel=male` requested only `male_model.glb`; `anchorModel=robot` fell back to female, loaded only `female_model.glb`, and stripped the param.
- **Fault injection / races (`FaultServer` + headless Firefox):** with `male_model.glb` returning 404, a runtime reader switch stayed on female, reverted select/preference to `female`, kept speech/gesture with no console errors, and a subsequent reload loaded the 3D anchor on female. A stored male preference with male 404 requested `male_model.glb` once, fell back to `female_model.glb`, persisted female, and showed the localized toast. With `female_model.glb` delayed 2.5 s, selecting male during the initial load and then failing male settled on female with select/preference/status/URL consistent in both reader and studio. Studio runtime male 404 reverted select/URL/status to female; initial URL `anchorModel=male` with male 404 loaded female, cleared the param, and showed `Male anchor model unavailable — using Female`. Rapid toggles with a delayed male GLB settled on the last choice in both pages. When both GLBs 404, the reader kept the orb fallback cleanly and the studio reported `3D anchor unavailable — audio-only broadcast.` with no uncaught JS errors.
- **Localization/mobile/live:** all eight `I18N` blocks contain non-empty `anchorModel`, `voiceFemale`, `voiceMale`, and `anchorModelFailed` values that match the rendered reader UI; Tamil failure showed the Tamil failure toast. The 390×844 iframe settings popover stayed inside the viewport with no horizontal overflow, its select was 328×42 px and reachable, and switching to male worked from inside the iframe. Live `server.py` served CSP/nosniff headers, `/api/health`, 80-article `/api/news?lang=en`, the reader with 9 rendered cards and hook refresh, and studio model switching with no late JS errors. Both `female_model.glb` (17,810,184 B) and `male_model.glb` (11,527,588 B) returned 200 `model/gltf-binary`; `model.glb` returned 404; scripts and HTML returned expected 200s on both static and live servers. The earlier `verify_studio_final.py` suite also passed unchanged.
- **Verification artifacts (outside repo):** `/tmp/opencode/verify_faults.py` (11 fault/race scenarios), `/tmp/opencode/verify_full_qa.py` (static/live/language/mobile/live API checks), `/tmp/opencode/verify_studio_final.py` (unchanged studio suite), and `/tmp/opencode/studio-controls-presenter.png` (live-start panel capture).

**Key files:** `assets/anchor.js`, `assets/app.js`, `assets/studio.js`, `assets/languages.js`, `index.html`, `studio.html`, `assets/female_model.glb`, `assets/male_model.glb`, `DEVELOPMENT.md`

**Notes**

- `assets/model.glb` was removed; the two replacements are `assets/female_model.glb` (17,810,184 bytes, ~17.8 MB) and `assets/male_model.glb` (11,527,588 bytes, ~11.5 MB). Their redistribution rights remain separate from the code licence.
- There is no `git` binary, Node, Chrome/Chromium, or real voice environment here, so changes remain uncommitted and verification is limited to headless Firefox in static mode. Real audio/TTS, OBS capture, and physical mobile devices were not re-tested in this checkpoint.

---

### C39 — Complete-sentence Ninada playback and dotted-token protection

**Goal:** make the default Ninada voice read each sentence as one continuous utterance instead of isolated 0.4–0.8 s streaming windows, and keep dotted tokens such as `T.V.K`, `U.S.`, `Dr.` and `p.m.` intact inside that sentence.

**Root causes found by probing the real engine and worker**

- Ninada's internal sentence/clause splitter treats periods in dotted tokens as boundaries, so `T.V.K` could become separate fragments (`T. V. K`) and clauses. The page chunkers already used `assets/speech-text.js`, but the worker sent raw text straight to `voice.stream()`, bypassing that protection.
- The worker forwarded every engine streaming window immediately. On this 2-core AMD A4-4350B, mobile WASM synthesis runs around 2.4–3.1× slower than real time and studio around 6.4–7.7×, so each ~0.4–0.8 s window arrived every ~1–3 s and playback ran dry after every window — perceived as word-by-word gaps.
- `assets/neural-tts.js` only re-armed its flush interval when scheduling was blocked, not when a worker `done` arrived while chunks still sat behind the 8-second lookahead; queued audio could stall.

**Changed**

- **Shared splitting inside the worker (`assets/tts-worker.js`):** imports `./speech-text.js` (the helper exports on `globalThis` when `window` is absent, so it works in a module worker). `splitSentences()` cleans whitespace and delegates to `ONSpeechText.splitSentences()`, with a safe fallback.
- **Period protection for the engine (`assets/tts-worker.js`):** `protectSentenceForEngine()` replaces every `.` with Ninada's `\uE000` marker. The engine runs its own splitting and restores the marker to `.` afterwards, so the model receives the complete original sentence as one block while commas/clause punctuation stay available to the engine as a safety valve for unusually long text.
- **Per-sentence synthesis and PCM merge (`assets/tts-worker.js`):** `handleSpeak()` iterates sentences, calls `voice.stream()` on each protected sentence with `maxClauseChars` sized to the whole sentence (clamped 220–480 so very long sentences still fall back to the engine splitter), copies each PCM window (the engine may reuse its buffer), concatenates them with `concatPcm()`, and posts one transferred `Float32Array` per complete sentence with `index`, `clauseIndex`, `clauseCount`. Mobile tier sets `mobileWasmStreaming: true` (smaller low-memory streaming buckets; measured about 2.4× instead of 3.1× on the test machine). The private `_monolithicVocoder` shortcut is deliberately not used.
- **Player scheduling fix (`assets/neural-tts.js`):** `pump()` now calls `armFlush(job)` whenever `pendingChunks` remain, including after the worker has posted `done`, so sentence buffers queued behind the 8 s lookahead are still scheduled as earlier audio plays. Completion still requires `workerDone` and no active sources.
- **Reader/studio integration unchanged in shape:** the reader still sends the remaining article as one job; `onClause` maps sentence positions onto its existing chunks so the progress bar and anchor still advance, and `onClause` fires once per complete sentence buffer. The studio still calls `speak()` once per studio chunk and keeps its inter-chunk pause; any multiple sentences inside a chunk are queued contiguously and the promise resolves after them. Dotted tokens remain inside one sentence both in page chunking and in the engine input.
- **Docs:** README and this guide describe the complete-sentence buffering, protected periods, playback-start tradeoff and slower-than-realtime sentence pauses.

**Decisions and limitations**

- **No extra startup prebuffer was added.** On this test machine synthesis is slower than playback, so a finite cushion only delays when playback catches up; buffering the whole article would delay start by minutes. Within a sentence playback is now continuous; pauses between sentences can remain on machines slower than real time while the next complete sentence renders. On hardware that synthesises faster than real time, the 8-second lookahead keeps successive sentences contiguous.
- Playback now starts only after the first complete sentence is synthesized instead of after the first streaming window. This is the cost of guaranteeing no gaps inside a sentence; short news titles keep the initial wait modest.
- The engine still splits some dialogue around `!`/`?` before a closing quote and can normalise the space (`"Really?" she asked.` → block text `"Really? " she asked.`; `"Watch out!" she shouted.` splits into two internal blocks). Because the worker merges all PCM from a sentence into one buffer before posting, there is no playback gap for it.
- Audible output and OBS capture remain untested here (no audio device, real voice, OBS, Node, Chrome/Chromium or git).

**Verification**

- **Shared splitter:** `_speech_test.html` (with UTF-8 meta) passed sentence/chunk assertions for dotted tokens (`T.V.K`, `U.S.`, `U.K.`, `Dr.`, `p.m.`, `a.m.`, `Ph.D`, `M.K.`, `தி.மு.க.`, `பா.ஜ.க.`, `श्री.`), decimals, domains, initials, Tamil/Hindi dandas and all 1,062 bundled news/fallback articles across eight languages: **0 failures**.
- **Protected engine splitting (`_engine_split_test.html`):** `buildStudioSentenceBlocks()` and `splitProsodicClauses()` returned every dotted token, decimal, domain, Tamil/Hindi abbreviation and long sentence as one intact block with the original periods restored; dialogue edge cases noted above were the only exceptions and merge without gaps in playback.
- **Real worker + mobile model (`_worker_probe.html`, vendored engine 5.1.2):** `Party T.V.K can win. Dr. Rao left at 5 p.m.` produced exactly two complete-sentence buffers (`1.90 s`, `2.39 s`; `clauseCount: 2`), scheduled back to back by the fake audio context, with `OK=true`.
- **Player timer (`_player_sched_test.html`):** 12 s + 5 s + 5 s chunks posted together scheduled at `0.05`, `12.06`, `17.07` (contiguous), all three `onClause` events fired, promise resolved, `OK=true`.
- **Live `server.py` CSP end-to-end:** a page-spawned module worker against `http://127.0.0.1:8081/index.html` imported `speech-text.js`, the vendored engine and ORT under CSP, downloaded the mobile model with progress, posted `engine`/`ready`/`done`, and produced two complete-sentence buffers (`1.87 s`, `2.34 s`; `ok: true`).
- **Reader/studio pages (static 8097 + live 8081):** both pages completed boot with 9 reader cards or current studio headline, `ONSpeechText` present, Neural Female/Male options listed (`ON Studio · Female/Male` in studio), female anchor canvas active with loader hidden, anchor Female/Male selectors present, and no error toasts (static reader showed only the expected saved-briefing notice).
- **Benchmarks (same 2-core AMD A4-4350B):** mobile default 3.12× real time, mobile `mobileWasmStreaming` 2.42×; studio default 7.67×, studio `mobileWasmStreaming` 6.36×; monolithic flags measured for comparison only (mobile 1.91×, studio 4.53×) and not enabled.

**Key files:** `assets/tts-worker.js`, `assets/neural-tts.js`, `assets/speech-text.js`, `assets/app.js`, `assets/studio.js`, `README.md`, `DEVELOPMENT.md`

**Notes**

- Temporary verification pages (`_split_test.html`, `_ninada_probe.html`, `_ninada_bench.html`, `_worker_probe.html`, `_engine_split_test.html`, `_player_sched_test.html`, `_speech_test.html`) were created at the project root during testing and removed afterwards; helper scripts and downloaded model files live under `/tmp/opencode`.
- Changes remain uncommitted (no git available).

---

### C40 — TTS speed on low-end devices (no Rust)

**Goal:** make the existing Ninada studio voice faster on low-end/older devices without changing model selection or breaking static GitHub Pages or live `server.py`. Rust migration was explicitly rejected: browser JS wrappers are not the bottleneck, the Python server does not run TTS, and Rust/WASM would face the same browser threading, SIMD and model-op constraints.

**Changed**

- **Cross-origin isolation on the live server (`server.py`):** all responses now send `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: credentialless`. This unlocks `SharedArrayBuffer`, so `assets/tts-worker.js` already runs ONNX Runtime Web with its threaded WASM build (up to 4 threads; 2 on the test 2-core machine). `credentialless` was chosen over `require-corp` because publisher images do not send CORP; cross-origin no-cors images still load without credentials, and Hugging Face / jsDelivr CORS fetches still work.
- **Static-hosting isolation (`coi-serviceworker.js`, script tags in `index.html` and `studio.html`):** GitHub Pages cannot set response headers. A same-origin service worker adds COOP/COEP/CORP to same-origin GET responses and claims clients; the page script registers it and reloads once. The reload is guarded by `sessionStorage['on-coi-reload-attempted']` (cleared when isolation succeeds) so a browser that cannot apply headers through a service worker falls back to single-threaded WASM instead of reloading forever. On live `server.py`, `window.crossOriginIsolated` is already true, so the script does nothing and no service worker is registered. Cross-origin requests are never intercepted.
- **Mobile-tier engine tune (`assets/tts-worker.js`):** when `tier === 'mobile'`, `voice.stream()` now passes `singleThread: true` alongside `mobileWasmStreaming: true`. In Ninada this selects the wider single-threaded vocoder steady bucket; it does not change which model or which device tier is selected. Desktop/studio tier options are unchanged.
- **Persistent sentence audio cache (`assets/tts-worker.js`):** synthesised neural PCM is stored as 16-bit mono samples in IndexedDB database `on-ninada-audio-v1` (`audio` and `meta` stores), keyed by `v1|lang|gender|tier|rate|sentence`. Meta records carry size, sample rate, output tier, engine version/source and timestamps. The cache is capped at 24 MB / 600 entries and pruned least-recently-used (oldest `lastUsedAt`) on overflow; hits touch `lastUsedAt`. Klatt fallback output (`klatt_zero_dep` or `entry.fallback`) is never cached. When every sentence in a job is cached, the worker posts `engine`/`ready` metadata from the cache record and streams cached chunks without importing the engine, loading ONNX Runtime, downloading the model or creating a session. In a mixed job, cached sentences are replayed from Int16 and only missing sentences are synthesised and saved; the existing `engine`/`ready`/`chunk`/`done` contract and `clauseIndex`/`clauseCount` fields are unchanged, so `assets/neural-tts.js` needed no changes. Cache writes happen before the Float32 buffer is transferred and failures are ignored (private mode/full quota still plays audio).
- **Model tiers unchanged:** `assets/neural-tts.js` `voiceTier()` still selects mobile for mobile UA / `deviceMemory <= 4` / `cores <= 4`, studio otherwise, and `?voiceTier=` still overrides. Both female and male model choices remain selectable and untouched.
- **Docs:** README TTS section, files list, privacy note, this checkpoint, decisions and limitations updated.

**Measured on the test machine (2-core AMD A4-4350B, mobile model, real worker)**

- Baseline benchmark text (12 sentences, ~11 s audio): no COI / 1 thread ~2.41× real time; COI / 1 thread ~2.34×; COI / 2 threads ~1.86×; COI / 2 threads + engine `singleThread: true` ~1.76×; no COI / 1 thread + `singleThread: true` ~2.19×. The `singleThread` tune is therefore a small win even without COI and a further win with threads.
- Worker probe (`_perf_probe.html`, two dotted-token sentences, fresh worker each run): cold synthesis + cache write ~14.5 s (no COI) / ~12.8 s (COI, 2 threads) with model and engine loading; a new worker replaying the same sentences from IndexedDB posted both chunks in ~65–75 ms (first chunk ~59–67 ms), emitted cached engine/ready metadata with no progress or model events, and matched the original PCM within 16-bit quantisation (max difference ~3.2e-5). Mixed job replayed the cached sentence and synthesised/cached only the new sentence.
- Cache eviction probe (30 synthetic 1 MB meta entries + one real ~55 KB sentence): LRU prune removed the five oldest entries and left 26 entries / 25,054,912 bytes, under the 24 MiB cap, with matching `audio`/`meta` counts and the new sentence kept.
- Cached player probe (two seeded cached sentences, fake `AudioContext`, real `neural-tts.js` + worker): `speak()` resolved in ~125 ms with `cancelled: false`, `fallback: false`, one `onStart`, one `onReady`, and two `onClause` events (`index 0/1`, `count 2`).

**Verification**

- `python3 -m py_compile server.py tools/build_snapshot.py tools/refresh_fallback.py`, `bash -n start.sh start-browser.sh tools/stream.sh`, and all `data/*.json` parse passed.
- Live `server.py` (port 8082): `index.html` and `coi-serviceworker.js` returned COOP `same-origin`, COEP `credentialless`, the existing CSP and security headers; `/api/health` returned 200. Headless Firefox loaded the live reader with `crossOriginIsolated === true`, `SharedArrayBuffer` available, 9 cards, neural female/male options and no service-worker registration or error toasts.
- Static `python3 -m http.server` (port 8097): headless Firefox loaded `index.html`; `coi-serviceworker.js` registered, reloaded the page once (`navigation.type === "reload"`), reported `crossOriginIsolated === true`, `SharedArrayBuffer` available, service-worker controller present, 9 cards, and the reload guard cleared after success. A blob worker created from the page also saw `crossOriginIsolated === true` and `SharedArrayBuffer`. A Wikimedia cross-origin image loaded under COI (`credentialless`). `studio.html` also became isolated and loaded its headline.
- Real worker probes served by the non-COI test server (`8098`) and COI test server (`8091`, matching `server.py` headers) exhausted the cold/warm/mixed cache cases above; the worker accepted `singleThread` for the mobile tier and produced complete sentence buffers with dotted tokens intact.

**Decisions and limitations**

- **Rust rejected.** Browser JS wrappers are not the hot path, Python does not run TTS, and a Rust/WASM port would still face the same browser threading/SIMD/model-op constraints.
- **WebGPU not enabled or verified.** Headless Firefox 162 here reports `navigator.gpu === false`, so WebGPU could not be exercised; the engine's existing WebGPU path remains available to capable desktop browsers through Ninada, but ON selects WASM. Full server-side pre-rendering was not added because there is no native ONNX Runtime/model rendering pipeline in this environment and it would require a larger architecture/storage/lipsync change.
- **Isolation is best-effort.** Live mode always sends COOP/COEP; static mode depends on service workers and COEP `credentialless` support (HTTPS or localhost). Unsupported browsers simply stay single-threaded with the engine `singleThread` tune. Cross-origin publisher images still depend on their own availability; baseline publisher images did not load in this test environment even without COI, so only a Wikimedia image and Hugging Face CORS fetch were verified under `credentialless`.
- **Cache trade-offs.** Sentence audio is local to the browser profile, uses Int16 (inaudible quantisation, half the space), persists across reloads, and can be evicted by the browser or cleared with site data. It is keyed by text/voice/tier/rate so a different rate or voice misses; engine version updates do not invalidate old cached audio. Cached full-article replay skips the engine/model entirely; first synthesis still needs the model and is still slower than real time on the test machine. Cache writes are fire-and-forget and never block playback.
- Audible output, real voice devices, OBS capture, Chrome/Chromium, Node, and physical mobile devices remain untested here (no audio device, OBS, Node or Chrome in this environment).

**Key files:** `server.py`, `coi-serviceworker.js`, `index.html`, `studio.html`, `assets/tts-worker.js`, `README.md`, `DEVELOPMENT.md`

**Notes**

- Temporary verification pages created during this checkpoint (`_thread_bench.html`, `_perf_probe.html`, `_evict_probe.html`, `_cached_player_probe.html`) were removed afterwards; helper test servers and the downloaded model files live under `/tmp/opencode` and were stopped/left outside the repo.
- Changes remain uncommitted (no git available).

### C41 — Complete read audit and playback fixes

**Goal:** exercise the complete reading path in both the reader and the studio — real neural synthesis, full-article playback, pause/resume, speed, voice/language switches, cached replay, UI state, and phone-width layout — and fix every bug, lag, performance issue, or glitch found, while keeping both models, automatic/`?voiceTier=` selection, female/male voices, static GitHub Pages, and live `server.py` unchanged.

**Bugs and friction fixed**

- **Opening one-second clip followed by silence.** Many briefings start with a very short sentence (for example “From The Hindu.”) that produced a single ~1 s buffer while the next sentence was still synthesising, so playback stopped almost immediately on slower machines. `assets/tts-worker.js` `groupSentencesForSpeech(sentences, source)` now groups a sentence of 48 characters or fewer with the following sentence while the combined group stays within 220 characters, and sends one continuous PCM buffer per group. Audio inside the group is gapless; cache keys include the grouped text.
- **Pause/resume repeated or skipped speech.** `onClause` used to fire when a buffer was queued (up to 8 seconds before it was audible), and the reader only knew coarse chunk indices, so pausing could resume from a chunk boundary unrelated to the sentence actually heard. The worker now attaches `sentence` and `sentenceOffset` to every `chunk`; `assets/neural-tts.js` delivers them with `onClause` only when the scheduled buffer actually starts, using a timer based on `when - ctx.currentTime`, and clears pending clause timers on stop/finish/fail. `assets/app.js` tracks the absolute position in `speechText` (`neuralResumeOffset`, `neuralCursor`, `neuralSentence`, `neuralAnchorSentence`, `chunkIndexAtOffset()`), maps it to the coarse progress chunk, gives the anchor the actual audible sentence group, and on Pause/Play resumes from the beginning of the interrupted group instead of the whole story or a later sentence. Offsets reset in `startArticle`, `finishArticle`, `handleSpeechFailure`, and `stopSpeech` and are preserved across pause. The dead `anchorChunkIndex` field was removed.
- **Duplicate voice downloads/creation.** Concurrent voice requests for the same `lang:gender:tier` now share one promise (`voiceLoads`), cancellation is checked before creating an ONNX session, and a waiter retries once if a cancelled owner's shared load rejects with `'cancelled'` (for example, pause during initial model download followed by Play).
- **Studio progress advancing before audio exists.** `assets/studio.js` now tracks `state.chunkSpeaking`, so the progress bar and hard-stop watchdog only advance while a chunk is actually producing audio, not while the model downloads or between chunks. Pausing during the initial ~1.1 s opening beat now stages the first story without starting speech; Play then starts it cleanly.
- **Long-sentence split tails.** `assets/speech-text.js` `splitLongBuffer` uses a soft ceiling (`max + min(20, round(max * 0.12))`) and balances the split when the remainder would be a tiny tail, so chunks do not end with a stray word.
- **Anchor render-rate cap.** `assets/anchor.js` gained `setRenderRate(fps)` (0 = uncapped/idle, 10 while the neural voice loads, 30 while speaking), applied on mount as well as on reader/studio transitions, so a software/low-end GPU does not render at full speed while WASM synthesis competes for CPU. `?anchorDebug=1` exposes `renderRate` and `renderCount` in the snapshot.
- **Documentation:** README TTS/speech-cache/pause-resume sections updated to match the grouped worker messages, audit timings, render throttling, and staged studio behavior.

**Measured and verified**

- **Synthetic reader matrix (recording fake `AudioContext`, seeded sentence-group cache, `log.speed = 1`):** pass. Pause during group 0 reset to `Paused`/0%/0:00 and Play replayed both groups `[2.0, 2.4] s`; pause during group 1 replayed only `[2.4] s`; speed change while speaking showed “The new speed will apply from the next story.”, raised UI to `1.2×`, did not interrupt current audio, and the next story used rate-1.2 cache; voice switch mid-play showed the same notice with no interruption; Stop reset label/progress/time and disabled Stop; previous story used male cache; **Use device voice** with a stubbed `speechSynthesis` spoke all chunks with no neural sources; Auto-next advanced article 0 → article 1 at `1.2×`; zero console errors.
- **Real model, reader (mobile model via test server, 2-core AMD A4-4350B, real worker + IndexedDB):** pause during initial model load held `Paused`, 0 sources, 0% progress, Stop enabled; Play resumed and produced the first real buffer after ~34.8 s. Full playback finished in ~73.5 s with two real buffers: 9.37 s (RMS 0.0986, peak 0.5181) and 11.13 s (RMS 0.1029, peak 0.5694), ended cleanly at `Briefing finished`/100%. Replaying the same story scheduled both cached buffers in 0.58 s and finished in 5.21 s under the fake context's 4× speed; IndexedDB held 2 entries of 449,664 and 534,144 bytes; zero errors.
- **Reload persistence (`t_persist.py`, real navigation in one Firefox profile):** first run (synthetic seeded cache) scheduled in 160 ms and finished in 2.01 s; after a full page reload, replay scheduled both buffers in 298 ms and finished 100% in 2.16 s with matching durations and 2 IndexedDB entries; zero errors.
- **All eight language channels (ta, en, hi, te, ml, kn, bn, mr):** language menu selection and localized rendering/headings/labels passed, the shared splitter produced the expected sentence/group counts (for example 3 sentences → 2 groups), cached playback scheduled all groups, pause stopped them and Play replayed all groups, playback reached 100%, and every page reported zero console errors.
- **Real model, studio (mobile model, `?rate=1`, autoplay suppressed):** pause during the initial ~1.1 s staging window held `Paused` with 0 sources, 0 audio events, 0% progress, and hidden subtitles; Play resumed and produced the first buffer after ~33.0 s; the story completed in ~76.4 s with two real buffers of 8.33 s (RMS 0.1004, peak 0.5742) and 10.93 s (RMS 0.0976, peak 0.5656), `Story complete`, 100%, 2 cache entries; zero errors.
- **Phone-width layout (390 × 844 same-origin iframe, because headless Firefox clamps direct `SetWindowRect` to 500 × 758):** reader had no horizontal overflow, the dock and its controls fit inside the viewport, the settings panel and controls fit, and the playing state still fit (Prev/Next are intentionally hidden at ≤390 px by existing CSS). Studio start overlay and Go live button fit inside the viewport, the overlay hid on start, and Play/Pause updated the status. Zero errors.
- **Final static checks and smoke test (after the last source edit):** `python3 -m py_compile` passed for `server.py` and `tools/*.py`; `bash -n` passed for `start.sh`, `start-browser.sh`, and `tools/stream.sh`; all 17 JSON files (`data/*.json` + `feeds.json`) parsed. Headless Firefox loaded the current reader (cached two-group story: scheduled both buffers in 154 ms, Paused stopped both with 0% progress, Play replayed both groups, finished at 100%/`Briefing finished`, Stop disabled after finish) and studio (localized headline, Go live hid the curtain, Play/Pause set `Paused`/`Play`); zero console errors on both pages. Browser execution was the JS syntax check (no Node or standalone JS parser in this environment).

**Limitations**

- **No audible output.** The environment has no audio device and headless Firefox never resolves `AudioContext.resume()`, so real synthesis was verified through PCM buffer statistics (sample counts, RMS, peak, durations) and a recording fake `AudioContext` that preserves the worker's real message/scheduling contract. Headphones or speakers were not used.
- **Browser coverage.** Chrome/Chromium, Node.js, Python `onnxruntime`/NumPy, and WebGPU are unavailable here; only headless Firefox with the vendored engine was exercised. OBS/YouTube ingest and physical mobile devices remain untested.
- **Headless render timing is not representative.** Software compositing of the 3D anchor dominates the test machine (synthesis ran ~3.4–3.7× real time with the anchor visible versus ~2.0× with the anchor/UI hidden), and the headless render loop stayed around 3–4 fps regardless of the cap. `setRenderRate` is therefore an API-verified optimisation for real GPUs/low-end devices, not a measured speed-up in this headless environment.
- **Timing harness caveat.** The fake `AudioContext` scales context time by its `speed` multiplier while `onClause` timers use real time, so pause/resume timing assertions use `speed = 1`; real-time checks were run with 4× only to shorten playback waits.
- Real-world Wi-Fi/model-download variance, audio hardware glitches, and screen-reader behavior were not tested.
- Changes remain uncommitted (no git repository or binary in the workspace).

**Key files:** `assets/tts-worker.js`, `assets/neural-tts.js`, `assets/app.js`, `assets/studio.js`, `assets/anchor.js`, `assets/speech-text.js`, `README.md`, `DEVELOPMENT.md`

**Notes**

- Temporary test pages, harnesses, models, and test servers under `/tmp/opencode` were removed/stopped after verification; nothing test-only remains in the project folder.

---

## 4. Architecture

### 4.1 High-level shape

```text
                         ┌──────────────────────────────┐
                         │        GitHub Actions        │
                         │  every 30 min (best effort)  │
                         └──────────────┬───────────────┘
                                        │ tools/build_snapshot.py
                                        ▼
                    ┌─────────────────────────────────────┐
                    │ data/news-<lang>.json  (snapshots)  │
                    │ data/fallback-<lang>.json (offline) │
                    └──────────────┬──────────────────────┘
                                   │
        ┌──────────────────────────┴──────────────────────────┐
        │                                                     │
        ▼                                                     ▼
┌─────────────────┐                                  ┌─────────────────┐
│   index.html    │                                  │   studio.html   │
│  assets/app.js  │                                  │ assets/studio.js│
│ assets/styles   │                                  │ assets/studio.css│
└────────┬────────┘                                  └────────┬────────┘
         │                                                    │
         │ lazy import                                        │ lazy import
         ▼                                                    ▼
┌──────────────────────────────────────────────────────────────────────┐
│                          assets/anchor.js                            │
│  three.js + GLTFLoader (CDN) → assets/female_model.glb (default)     │
│                                assets/male_model.glb (optional)      │
│  lip sync · gestures · locomotion · shots · model swaps · debug API  │
└──────────────────────────────────────────────────────────────────────┘

         │ default speech (lazy import + worker)
         ▼
┌──────────────────────────────────────────────────────────────────────┐
│  assets/neural-tts.js  →  Worker(assets/tts-worker.js)                │
│  Ninada (CDN latest + vendored) + ONNX Runtime WASM                   │
│  models: huggingface.co/gnumanth/ninada (cached per language/tier)    │
│  device voice fallback: speechSynthesis                               │
└──────────────────────────────────────────────────────────────────────┘

Live mode only:
browser → server.py → feeds.json → publisher RSS
        ← /api/news normalised JSON
```

### 4.2 Runtime modes

| Mode | Trigger | News source | Speech | Use |
| --- | --- | --- | --- | --- |
| Live | `python3 server.py` | `/api/news` | Studio voice; device fallback | Local development, self-hosting |
| Static | GitHub Pages, `?static=1`, `file:` | `data/news-<lang>.json` → fallback | Studio voice; device fallback | Public deployment |
| Silent | No engine and no voices, or speech failure | Same as above | None, visual only | Headless or restricted browsers |
| Offline anchor | CDN/WebGL/model failure | Same as above | Still works | Low-end devices, blocked CDNs |

### 4.3 File responsibilities

| File | Responsibility | Notes |
| --- | --- | --- |
| `index.html` | Start-page shell | Hero, on-air panel, stories, queue, sources, player, settings, anchor stage |
| `studio.html` | Broadcast shell | 16:9 stage, wall screen, overlays, start curtain, controls |
| `coi-serviceworker.js` | Static-hosting cross-origin isolation | Adds COOP/COEP/CORP to same-origin GETs, claims clients, reloads once with a `sessionStorage` guard; no-op when `crossOriginIsolated` is already true |
| `assets/app.js` | Main reader | RSS fetch, rendering, queue, TTS, sentence-offset pause/resume, preferences, anchor bridge |
| `assets/studio.js` | Broadcast controller | News load, scenes, wall screen, lower-thirds, layer visibility, optional feature engine, TTS with `chunkSpeaking` progress/watchdog gating and staged pause, actions, keyboard, URL state |
| `assets/anchor.js` | 3D presenter | Model load, lip sync, gestures, actions, shots, render-rate cap (`setRenderRate`), public API |
| `assets/languages.js` | Registry + translations | Eight language entries, eight full `I18N` blocks, order |
| `assets/speech-text.js` | Speech text segmentation | Sentence/abbreviation-aware splitting shared by the reader, studio and speech worker; soft-ceiling, tail-balanced long-sentence splits |
| `assets/neural-tts.js` | Studio-voice bridge | Worker lifecycle, `AudioContext` scheduling with 8 s lookahead, complete-sentence-group queue, audible-start progress/ready/clause callbacks carrying `sentence`/`sentenceOffset`, bounded resume |
| `assets/tts-worker.js` | Speech worker | Ninada loader (CDN + vendored), ORT setup, CacheStorage model download, Klatt fallback, period protection, short-sentence grouping into PCM buffers with sentence/offset metadata, mobile-tier `singleThread` window tune, deduped/cancellable voice loads, and the IndexedDB grouped-audio cache with LRU pruning and all-cached engine bypass |
| `assets/vendor/ninada/` | Vendored speech engine | Ninada 5.1.2 module, ONNX Runtime WASM, licence and provenance note |
| `assets/styles.css` | Start-page design system | Themes, layout, player, anchor stage, responsive rules |
| `assets/s-class.css` | "The Signal Room" S-class reader skin | Loaded after `styles.css`; 60-30-10 `--sc-*` tokens, console panels, spine, bento grid, responsive + language overrides |
| `assets/studio.css` | Broadcast styling | Scenes, wall screen, overlays, feature layers, templates/subtitle styles, green/bare modes, safe margins |
| `assets/female_model.glb` | Default avatar asset | ARKit blendshapes, 73 joints, no clips; extra `earring`/`haircut` nodes |
| `assets/male_model.glb` | Optional male avatar asset | ARKit blendshapes, 73 joints, no clips; shared skeleton names |
| `assets/favicon.svg` | Brand mark | Also used in README |
| `server.py` | Live server | Static files, RSS fetch/normalise/cache, health, CSP, COOP/COEP isolation headers |
| `feeds.json` | Source configuration | Per-language feed lists and accents |
| `data/news-*.json` | Live snapshots | Written by Actions |
| `data/fallback-*.json` | Last-resort briefings | Committed, hand-refreshable |
| `tools/build_snapshot.py` | Snapshot builder | Imports `server.py` |
| `tools/refresh_fallback.py` | Fallback refresher | Requires a running server |
| `tools/stream.sh` | Headless streamer | Xvfb + PulseAudio + Chromium + ffmpeg |
| `.github/workflows/update-news.yml` | Scheduled refresh | 30-minute cron, manual dispatch |
| `start.sh` | Local launcher | `python3 server.py` |
| `start-browser.sh` | Speech-capable browser | Adds `--enable-speech-dispatcher` |
| `STREAMING.md` | Streaming guide | OBS, Oracle, YouTube, troubleshooting |
| `README.md` | User-facing docs | Features, API, deployment, voice support |

### 4.4 Script loading

| Page | Scripts |
| --- | --- |
| `index.html` | `coi-serviceworker.js` classic (isolation helper), then `languages.js`, `speech-text.js`, and `app.js`, all `defer`, classic scripts |
| `studio.html` | `coi-serviceworker.js` classic, then `languages.js` and `speech-text.js` classic, `studio.js` as `type="module"` |

`coi-serviceworker.js` runs before the page scripts. On a static host it registers the service worker and may reload the tab once; on `server.py` the page is already isolated, so it returns immediately and registers nothing. `anchor.js` is never loaded by a `<script>` tag. It is dynamically imported by `app.js` or `studio.js`, so a CDN failure cannot block first paint.

---

## 5. News pipeline and data contracts

### 5.1 `feeds.json`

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

Current source counts: Tamil 6, English 7, Hindi 6, Telugu 6, Malayalam 5, Kannada 6, Bengali 5, Marathi 5.

Optional feed flags:

- `useDescription: false` suppresses noisy aggregator summaries (useful for Google News).
- Source `id` should be stable; it is used in de-duplication and health reporting.

### 5.2 Server constants

```python
CACHE_TTL = 150              # seconds
FETCH_TIMEOUT = 12           # seconds per feed
MAX_FEED_BYTES = 3_500_000   # 3.5 MB
PER_SOURCE_LIMIT = 14        # max stories kept from one feed
TOTAL_LIMIT = 80             # max stories in one briefing
```

Feeds are fetched in parallel with a `ThreadPoolExecutor`. Each source reports `ok`, `count`, `latencyMs`, and `error`, so the UI can show source health rather than hiding partial failure.

### 5.3 `GET /api/news?lang=<code>`

- Supported codes: `ta, en, hi, te, ml, kn, bn, mr`.
- Any other code returns `400` with the supported list.
- `&refresh=1` bypasses the 150-second cache.
- Cache states in the response: `hit`, `miss`, or `stale`.
- `stale: true` is set when all feeds fail but a previous payload is available.

Response shape:

```json
{
  "language": "ta",
  "generatedAt": "2026-11-15T10:03:23+00:00",
  "articleCount": 70,
  "sourceCount": 6,
  "okSourceCount": 5,
  "stale": false,
  "cache": "miss",
  "cacheAgeSeconds": 0,
  "articles": [
    {
      "id": "5e9d0a9c282067de",
      "title": "…",
      "description": "…",
      "link": "https://…",
      "image": "https://…",
      "publishedAt": "2026-11-15T09:58:00+00:00",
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

### 5.4 `GET /api/health`

Returns a small JSON payload describing server status and cache entries. Use it for uptime checks and smoke tests.

### 5.5 Snapshots

`tools/build_snapshot.py`:

1. Imports `server.py`.
2. Loads `feeds.json`.
3. Calls `server.build_briefing(language)` for each language.
4. Adds `staticSnapshot: true` and `snapshotGeneratedAt`.
5. Writes compact UTF-8 JSON to `data/news-<lang>.json`.
6. Exits non-zero if every source failed for a language, so the workflow does not replace a good snapshot with an empty one.

### 5.6 Front-end source selection

Both `app.js` and `studio.js` follow the same order:

```text
if not static:
    try /api/news?lang=<lang>
if that fails or is skipped:
    try data/news-<lang>.json
if that fails:
    try data/fallback-<lang>.json
if that fails:
    show an empty state, never an infinite loader
```

The main app paginates at 9 stories per page. The studio uses up to 60 stories for the run.

---

## 6. Main reader internals (`assets/app.js`)

### 6.1 State and storage

| Key | Purpose |
| --- | --- |
| `on.lang` | Last selected language |
| `on.theme` | `light` or `dark` |
| `on.player.preferences.v1` | Per-language rate, voice URI, engine, `neuralVoice`, `anchorModel` (`female`/`male`), and `autoNext` |
| `on.anchor.autostart` (sessionStorage) | Ensures the anchor autostart is attempted once per tab |

`readStorage` and `writeStorage` are defensive: private mode or disabled storage must not break the page.

### 6.2 Rendering

- Top story, page of stories, listen queue, source filters, source-health cards, ticker, and source section.
- Every user-visible string goes through `data-i18n`, `data-i18n-html`, or `data-i18n-aria`.
- Language switching re-renders labels, story text, queue, sources, and the anchor language.
- The theme follows the saved preference or the OS preference.

### 6.3 Speech path

```text
articleSpeechText(article)
  → splitSpeechChunks() → ONSpeechText.splitChunks() at sentence boundaries,
    per-language limit (about 115–176 characters / 12 seconds)

  default (Ninada):
    speakNeuralArticle()
      → import assets/neural-tts.js → Worker assets/tts-worker.js
      → download/cache the language model (progress callbacks)
      → speak the text from neuralResumeOffset as one job
      → worker splits sentences, groups short sentences (≤48 chars with the
        next while the group stays ≤220 chars), protects periods, buffers each
        group's PCM, and attaches sentence text + sentenceOffset
      → onStart → anchor.startChunk({ text: first sentence group, lang, rate })
      → onClause (when each group is actually audible, carrying sentence +
        sentenceOffset) → update neuralCursor/neuralResumeOffset, map offset
        to chunkIndexAtOffset(), and anchor.finishChunk/startChunk(sentence)
      → finish → anchor.finishChunk(); mark progress; auto-advance
      → pause keeps neuralResumeOffset; Play resumes from that group's start

  device fallback (speechSynthesis):
    for each chunk:
      SpeechSynthesisUtterance
      voice = best match for language
      anchor.startChunk({ text, lang, rate })
      onboundary → anchor.syncChar(charIndex)
      onend → anchor.finishChunk(); next chunk
      onerror → retry once, then warn or fall back
```

- Progress is character-based, so it stays meaningful across chunks. Ninada delivers one continuous PCM buffer per sentence group. Each `chunk` message carries `clauseIndex`/`clauseCount` plus the group's `sentence` text and `sentenceOffset` into the normalised job text; `assets/neural-tts.js` fires `onClause` from a timer tied to the buffer's scheduled `when`, so the reader's progress position and the anchor advance when audio actually starts, not up to 8 seconds early when it is queued. The worker removes periods from the engine's sight until after its own splitter, so dotted tokens stay inside one complete sentence.
- `state.neuralResumeOffset` is the absolute offset in `state.speechText` of the group currently audible; `onClause` updates it and maps it to the coarse progress chunk via `chunkIndexAtOffset()`. `state.neuralSentence`/`state.neuralAnchorSentence` hold the actual group text so the 3D anchor and lip sync follow the audible sentence. Pause preserves the offset and Play restarts the job at that offset (replaying only the interrupted group); offsets reset in `startArticle`, `finishArticle`, `handleSpeechFailure`, and `stopSpeech`.
- Because `chunk` messages can be queued behind the 8-second lookahead, `assets/neural-tts.js` arms its flush timer whenever chunks remain even after worker `done`, and clears pending clause timers on stop/wait failure/completion.
- The device path is entered by **Use device voice**, a device-voice pick, or `?engine=system`; a Ninada failure also falls through to it. Device speech is still chunk-at-a-time with boundary sync.
- Synthesised neural sentence groups are cached in IndexedDB (`on-ninada-audio-v1`, Int16 PCM, 24 MB / 600-entry LRU). An all-cached job posts cached engine/ready metadata and streams the stored PCM without loading the engine, runtime or model; a mixed job replays cached groups and only synthesises the missing ones. Klatt fallback audio is never cached.
- The anchor receives the same sentence-group text, so its mouth timeline matches the speech rather than approximating from the whole story; while the neural voice loads it renders at a 10 fps cap, 30 fps while speaking, and uncapped when idle.

### 6.4 Autoplay and recovery

- Autostart is attempted once per tab session.
- A 6.5-second watchdog checks whether speech actually began.
- If not, the player returns to a clean stopped state and shows the CTA.
- Tapping the CTA retries with the required user gesture.
- A voice failure mid-briefing also surfaces the CTA instead of silently freezing.

### 6.5 Anchor bridge

`anchorCall(method, ...args)` is the only coupling between the reader and the 3D module. It tolerates the module not being loaded yet. When adding anchor features, extend the anchor's public API and call it through this bridge rather than importing anchor internals into `app.js`.

---

## 7. 3D anchor internals (`assets/anchor.js`)

### 7.1 Lifecycle

```text
mountAnchor({ model = 'female', fallbackModel = '' })
  → create renderer, scene, camera, lights, environment
  → load assets/<model>_model.glb with GLTFLoader (default female)
  → build rig (bones + morph entries), record rest pose, curl fingers, base morphs
  → set ready, hide loader, show canvas
  → start render loop
  → resolve public API
```

If the initial model fails and `fallbackModel` names another known model (the reader and studio pass `'female'` when `model` is `'male'`), mount loads that fallback in the same renderer and continues; callers compare `getModel()` with their requested model to detect the fallback and revert their controls/preferences. If no fallback succeeds (or none was given), `mountAnchor()` rejects, the loader is hidden, and the orb/audio-only fallback remains.

At runtime, `setModel('male' | 'female')` loads the target GLB while the current avatar keeps rendering, then activates the new rig in one step and disposes the old geometry, materials, and textures. Root x/y, scale, shadow/green-screen state, speech and action/gesture targets, and current morph weights carry over. A per-request token disposes stale loads if the selection changes again; a failed load keeps the active model. `getModel()` reports the active model, and calls made before readiness queue a pending selection. Model paths live in `MODEL_URLS` in `assets/anchor.js`; the studio and reader pass the selected key to `mountAnchor({ model, fallbackModel })` so an unavailable non-default initial model can fall back to female.

### 7.2 Bone groups

| Group | Bones |
| --- | --- |
| Arms | `LeftShoulder`, `LeftArm`, `LeftForeArm`, `LeftHand`, and right equivalents |
| Torso | `Hips`, `Spine`, `Spine1`, `Spine2`, `Neck`, `Neck1`, `Neck2`, `Head` |
| Eyes | `LeftEye`, `RightEye` |
| Legs | `LeftUpLeg`, `LeftLeg`, `LeftFoot`, and right equivalents |
| Fingers | Complete thumb/index/middle/ring/pinky chains on both hands |

### 7.3 Lip sync

1. `buildTimeline(text, code, rate)` walks Unicode code points.
2. `visemeFor(ch)` maps Latin and Indic characters to `rest`, `closed`, `round`, `wide`, `open`, `fricative`, or `consonant`.
3. `dependentVowel(ch)` classifies matras by Unicode block:
   - Devanagari, Bengali, Tamil, Telugu, Kannada, Malayalam, and others.
4. `VISEMES` defines target blendshape weights for each class.
5. The render loop damps current morph weights toward the target.
6. Speech `boundary` events call `syncChar(charIndex)` to correct drift.
7. `finishChunk()` closes the mouth and resets the timeline.

`charsPerSecond` comes from the language registry, so timing differs per language. If lip sync looks fast or slow for a channel, tune that number before touching the viseme table.

### 7.4 Gesture application

- Gestures are arrays of world-space directions keyed by bone name.
- `aimBone(bone, direction)` rotates the bone so its local up axis points along the direction, while preserving the bind-pose twist.
- Omitted bones fall back to `BASE_DIRS`, so a gesture only needs to specify the arm chain it changes.
- Gesture blends are damped in and out; they do not snap.
- `SPEECH_GESTURES` is the safe subset used while reading.

### 7.5 Action state machine

- `startAction(name, options)` validates the name and `ready` state.
- Locomotion actions set `actionFromX`, `actionToX`, and `rootX`.
- Pose actions set `rootX = 0`, activate the gesture, and hold it for the duration.
- `updateAction(time, dt)` eases locomotion with smoothstep; poses glide back to the mark with `damp`.
- `endAction()` clears the action and, for poses, releases the gesture.
- `updateLegs(time, dt)` blends walk/run leg targets and returns to a neutral stance when idle.
- Auto-actions are scheduled only when `studioMode && autoActions && ready && !entranceStart && !action`, so a manual or story-transition pose is never interrupted.
- The live bulletin rotates `LIVE_ACTIONS` on each story transition; `close` filters out `walk` and `run`.

### 7.6 Public API

```js
const anchor = await mountAnchor({ model: 'female' }); // or 'male'; default female
const fallback = await mountAnchor({ model: 'male', fallbackModel: 'female' }); // falls back to female if male fails

anchor.playAction('sporty');
anchor.setModel('male');        // async swap; resolves true when active, false on failure
anchor.getModel();              // 'female' | 'male'
anchor.setShot('wide');          // close | medium | wide
anchor.setRenderRate(30);        // 0 = uncapped/idle, 10 loading, 30 speaking
anchor.setStudioMode(true);
anchor.setAutoActions(true);
anchor.setGreenScreen(true);
anchor.resetPosition();
anchor.getShot();
anchor.getAction();
anchor.setLanguage('ta');
anchor.showCta(false);
anchor.isReady();
```

`setModel` is safe to call before `mountAnchor`/readiness (it records the pending choice); after mount it resolves `true` only when the requested model becomes active, `false` on failure, and stale requests resolve `false` without replacing the newer selection.

Speech hooks:

```js
anchor.startChunk({ text, lang, rate });
anchor.syncChar(charIndex);
anchor.syncProgress(ratio);      // used by the offline audio path
anchor.finishChunk();
anchor.pause();
anchor.resume();
anchor.stop();
```

### 7.7 Debug API

Add `?anchorDebug=1` to a page that mounts the anchor:

```js
window.__onAnchor.api;        // same public API
window.__onAnchor.snapshot(); // ready, speaking, paused, gesture, action, shot,
                                 // renderRate, renderCount, studioMode, autoActions,
                                 // rootX, morphs, arms, legs, world quaternions,
                                 // screen positions
window.__onAnchor.hold('pointRight'); // force a gesture
window.__onAnchor.release();          // release it
```

`hold()` and `release()` are development helpers. They are inert unless the query parameter is present.

### 7.8 Invariants

- **World-space aiming.** Do not replace `aimBone` with naive local Euler rotations.
- **Return to the mark.** Any pose action must end with `rootX = 0`.
- **No auto entrances.** Automatic actions use in-place `walk`/`run` only.
- **Procedural only.** The model has no clips; do not call `AnimationMixer` unless a future model ships clips.
- **Shadow follows the root**, and must hide in green-screen mode.
- **Reduced motion is respected** without removing all expression.
- **Model swaps are atomic.** Keep the old model rendering until the replacement loads; never show the loading overlay during a runtime swap, and preserve placement, speech/gesture targets, and morph weights. Dispose stale or replaced geometry, materials, and textures.
- **Render rate follows speech state.** `setRenderRate(fps)` caps animation frames (0 disables the cap) so a low-end GPU is not saturated while WASM synthesis runs; the reader and studio set 10 fps while the neural voice loads, 30 fps while speaking, and 0 when idle. Apply the current rate when mounting/syncing so a parent that mounted mid-state is not left uncapped.

---

## 8. Studio internals (`studio.html`, `assets/studio.js`, `assets/studio.css`)

### 8.1 Layout

The stage is a 16:9 screen with:

- Anchor canvas and orb fallback.
- Top bar: LIVE bug, language pill, clock, date.
- Lower-third: a compact lower-left card with source, tag, headline, summary, progress, and story index. It is deliberately narrower than the old full-width card so the presenter stays visible in the wide shot. The headline is never line-clamped or truncated; the card grows to fit the full title.
- Next-story card.
- Ticker: two duplicated text segments that scroll as one seamless loop and start visible instead of entering from off-screen.
- Subtitles: the current spoken chunk, shown in a band above the ticker and cleared on pause, story end, skip, or language change.
- Watermark.
- Optional layers: a full-bleed story photo, a bottom breaking bar, a QR/social card, a sponsor bumper, and a full-stage offline/technical-difficulty card.
- Start curtain with a **Go live** button.
- Operator controls, opened by clicking the studio and closed by clicking outside, clicking the studio again, or pressing `H`. In stream mode, only `C` opens it.
- Status line for polite announcements.

### 8.2 Startup sequence

```text
init()
  → applyChrome()                (layout + applyFeatures)
  → start clock
  → buildControls()
  → bindEvents()
  → syncUrl()
  → if looks=1 and look≠none: applyLook(look)
  → mountAnchor({ model: state.anchorModel, fallbackModel: state.anchorModel === 'male' ? 'female' : '' })  (async, not blocking)
  → refreshVoices()              (starts immediately, concurrent with loadNews)
  → loadNews()
  → await refreshVoices()
  → applyChrome()
  → if autoplay=1 or stream=1: beginBroadcast()
    else: show start curtain
```

### 8.3 State

Important fields in `state`:

- `lang`, `shot`, `green`, `bare`, `images`, `autoActions`, `autoAdvance`, `allowControls`, `rate`, `music`.
- `showAnchor`, `showCards`, `showScreen` for the compositing layers.
- `musicVolume`, `speechVolume` for the independent audio mix.
- `anchorModel` (`female` default or `male`) for the mounted 3D presenter.
- `modelSize`, `modelAlign`, `modelLevel`, `cardSize`, `cardAlign`, `cardLevel`.
- `modelX`, `modelY`, `modelScale`, `cardX`, `cardY`, `cardScale`, `screenX`, `screenY`, `screenScale`, `nextX`, `nextY`, `nextScale`, `subtitleX`, `subtitleY`, `subtitleScale`, `tickerX`, `tickerY`, `tickerScale`, `topbarX`, `topbarY`, `topbarScale`, `watermarkX`, `watermarkY`, and `watermarkScale` for free placement, plus `arranging`, `arrangeTarget`, and `guides`.
- `features` (one boolean per `FEATURE_KEYS` entry), `duckVolume`, `ducking`, `breaking`, `overrideSpeaking`, `overrideSpoken`, `overrideHeadline`, `overrideSource`, `overrideSummary`, `overrideTicker`, `overrideTopics`, `activeTopicId`, `brandName`, `brandTag`, `brandAccent`, `brandLogo`, `watermarkText`, `tickerSpeed`, `storyHold`, `template`, `subtitleStyle`, `look`, `qrText`, `qrNote`, `qrImage`, `sponsorText`, `sponsorImage`, `sponsorEvery`, `sponsorDuration`, `sponsorCount`, `sponsorActive`, `offlineTitle`, `offlineText`, and `offlineActive`.
- Media-stage state: `videoStageActive`, `mediaStageMode` (`image`/`video`), `mediaStageTopicId`, `mediaStageTimer`, `mediaStageRemaining`, `mediaStageStartedAt`, `mediaStageSoundBlocked`, `mediaPresentTimer`, and `mediaPresentedTopicId` (the per-read one-presentation guard).
- `started`, `paused`, `stories`, `index`, `source`, `token`.
- `chunks`, `chunkIndex`, `chunkChars`, `storyChars`, `storyDuration`, `playElapsed`, `storyActive`, `chunkSpeaking`, `silent`. `chunkSpeaking` is true only while a neural/device chunk is actually producing audio; progress and the hard-stop watchdog use it so model loading and inter-chunk gaps do not advance the estimate or trip the timer.
- `speechAvailable`, `voices`, `voice`, `voiceByLang` (restored from `on-studio-voices`).
- `chunkTimer` for the pause between chunks; `advanceTimer` for the gap before the next story; `sponsorTimer` for the bumper; `offlinePreviewTimer` for the offline preview.

`token` is incremented on language changes, skips, and pause/resume, so stale speech callbacks cannot advance or speak over the new state. `testToken` separately invalidates voice-check utterances.

### 8.4 Controls

The panel has a fixed header (`ctrlHead`, `ctrlClose`), a tab bar
(`ctrlTabBroadcast`, `ctrlTabVoice`, `ctrlTabStudio`, `ctrlTabOverride`), and a
single scroll body (`ctrlScroll`) whose visible pane is chosen by
`setControlTab()`. Each pane is a `.ctrl-pane` that disappears with `hidden`;
the tab bar wraps on narrow screens. **Broadcast** is active on load. The panes
group these sections:

**Broadcast**

- **Channel & language:** language, shot, scene, and green screen. This is the
  first thing an operator sees.

**Voice & audio**

- **Voice & audio:** studio/device voice, speech pace, speech/music volume,
  **Test voice**, and background music.

**Studio**

- **Quick presets:** Full studio, Graphics only, Presenter only, Green key,
  Green + screen, and Reset layout.
- **Features:** eleven enable/disable checkboxes, one per optional capability.
  The Override desk enables its own runtime flag when a card goes on air.
- **Story rundown & timing:** ticker-speed slider, global story hold, and the
  live rundown rows. Each row has a hold field plus move-up/down, pin, and
  remove controls.
- **Branding:** brand name, tagline, accent colour, logo URL, and watermark
  text.
- **Lower-third & subtitles:** lower-third template and subtitle style.
- **QR / social card:** handle, caption, and optional QR image URL.
- **Sponsor slot:** sponsor text, optional image, frequency, duration, and
  **Show sponsor**.
- **Offline card:** title, message, and **Show card**.
- **Look presets:** current/breaking/minimal/branded looks.
- **Presenter:** anchor model (Female/Male), model size, alignment, height, and
  the anchor/subtitles layer toggle.
- **Story graphics:** card size, alignment, height, and the cards/next,
  image-screen, and wall-screen-photo toggles.
- **Arrange:** **Arrange on stage**, **Reset placement**, **Copy studio link**,
  and the live placement readout. The floating editor toolbar carries the
  eight-target picker, guides, Reset, Copy link, Done, and the active-target
  readout.
- **Playback:** the sixteen action buttons (walk, run, wave, wave left, point,
  point left, present, weigh, explain, chop, sporty, stretch, walk in, walk out,
  run in, run out), auto-actions, auto-advance, pause/play, next story, and hide.

**Override desk**

- **Override desk:** topic cards with headline/source/summary/ticker,
  image/video file or URL fields, per-topic **Full screen + audio**, plus
  **On air**, **Previous**, **Next**, reorder, and remove controls. This is the
  only override surface; the legacy single-banner fields are gone.

`applyGreenState()` and `setGreenScreen()` keep the green checkbox, `G` shortcut,
body class, and anchor API in sync. `applyVisibility()` owns the three layer
classes and checkbox state. `applyPreset()` changes only the layer/backdrop
fields, while `resetLayout()` restores the framing, card, placement defaults,
and the default female anchor model (async swap announcements suppressed so
the `Layout reset` status remains). Changing `#ctrlAnchorModel` awaits
`setAnchorModel()`, which updates state/URL immediately, swaps via
`anchor.setModel()`, reports `Anchor model: Female`/`Male`, or reverts to the
active model with an error status if the GLB fails to load. A selection made
while the initial anchor mount is still loading is reconciled after mount with
the same token-guarded path. If initial `anchorModel=male` cannot load, mount
falls back to female, clears the URL parameter, and reports `Male anchor model
unavailable — using Female`.

`applyLayout()` mirrors the six preset fields to `body.dataset`, then calls
`applyPlacement()` for the free offsets. `applyChrome()` also writes
`body.dataset.scene` and the scene select. CSS owns the actual numbers, so the
JS never touches canvas, card, or backdrop geometry directly. Placement is
written as body CSS variables (`--<target>-dx`, `--<target>-dy`,
`--<target>-zoom` for presenter, card, screen, next, subtitle, ticker, top bar,
and watermark) layered over the preset variables. `syncUrl()` writes a preset
parameter only when it differs from its default; the defaults are `female`,
`medium`, `center`, `normal`, `standard`, `left`, `normal`. Invalid
`anchorModel` values fall back to `female` and are stripped. Placement defaults are all
zero except the eight scale multipliers, which default to `1`. `scene` is
written only when it is not `newsroom`.

Arrange mode is a separate editing layer: `setArrangeMode(true)` hides the panel,
adds `is-arranging`, removes `is-idle`, and shows `layoutEditor` plus
`layoutToolbar`. `positionEditorFrames()` recomputes the presenter frame from the
stage rect, shot transform, presets, and placement values, and copies the live
bounding rect of every other target. `ARRANGE_META` declares each target's
offset basis and resize strategy: uniform centre scaling for the presenter, top
bar, and watermark; width scaling with opposite-edge anchoring for the card,
screen, next card, and subtitles; height scaling for the ticker. Pointer handlers
update the placement state and call `applyPlacement()`; `syncUrl()` runs on
pointer-up so a drag does not flood the history API. Keyboard nudging is handled
before the broadcast shortcuts, so `ArrowRight` no longer skips a story while
arranging. `Esc` or **Done** exits and restores the idle cursor and the normal
layer visibility.

`populateVoiceControl()` rebuilds the picker from `voicesForLanguage()` and selects `state.voice`. `syncPaceControl()` renders the multiplier options and the current value. A voice change stores the `voiceURI` in `voiceByLang`, saves `on-studio-voices`, and restarts an active unpaused story. A pace change updates `state.rate`, syncs the URL, and applies from the next chunk. **Test voice** speaks the language's sample phrase only when no story is active.

The panel is opened only by a click on the studio (or `C`), never by mouse movement. A document-level click handler toggles it and ignores clicks inside `#studioControls`, the start curtain, links, buttons, selects, inputs, textareas, and labels, so using a control does not close the panel. `showControls()` forces a reflow before adding `is-open` and does not schedule an auto-hide; `hideControls()` runs from a second studio click, a click outside the panel, the **Hide** button, or `H`. `bare=1` and `controls=0` prevent the panel from appearing in a capture, and the cursor is hidden whenever the panel is closed.

### 8.5 Optional feature engine

`state.features` is built from `FEATURE_KEYS`/`FEATURE_PARAMS` at load:
`params.get(key) === '1'`. `feature(name)` is the single read path used by the
broadcast code, and `setFeature(name, on)` writes the flag, clears any temporary
state that no longer applies, calls `applyFeatures()`, then `syncUrl()`.

`applyFeatures()` toggles `is-feature-<key>` on `<body>` (plus `is-stream`) and
calls the per-feature appliers:

- `applyBrand()`: name, tagline, logo/fallback, watermark, photo watermark, and
  validated accent variables.
- `applyTemplates()` / `applySubtitleStyle()`: `body.dataset.ltTemplate` and
  `body.dataset.subtitleStyle`.
- `applyPhotoMode()`: the `is-photo-mode` class and photo layer visibility. The
  photo source comes from the same `story.image` as the wall screen, so missing
  or unsafe images fall back to the gradient.
- `applySocial()`, `applySponsorCard()`, `applyOfflineCard()`, `applyOverride()`,
  and `renderRundown()`: text, image, and visibility for the optional layers.

Lifecycle hooks:

- **Speech/ducking:** `startSpeech()` and resume call `setDucking(true)`;
  `finishStory()`, `cancelSpeech()`, pause, and voice checks call
  `setDucking(false)`. `effectiveMusicVolume()` is the only place the duck
  multiplier is applied.
- **Advance/sponsor:** `finishStory()` schedules the normal advance; the timer
  runs `maybeShowSponsor(callback)`, which increments `sponsorCount`, shows the
  bumper when `count % sponsorEvery === 0`, and calls the callback after
  `sponsorDuration`. If the operator pauses during the bumper, the callback is
  replaced by `resumeAdvance`, so Play starts the next story. Skip and override
  clear `sponsorTimer` and hide the card.
- **Override:** `setBreaking(true)` cancels the story speech and timers, hides
  subtitles, fills the banner/lower third, sets `obreak=1`, and calls
  `speakOverride()` to read the localized cue plus the active topic with the
  active voice. `showTopicMediaStage()` shows the topic's media,
  `finishOverrideSpeech()` ends the read and schedules the topic's one enlarged
  media moment, and `state.overrideSpeaking` routes chunks there instead of
  `finishStory()`. Calling `setBreaking(true)` again re-reads edited copy.
  Pausing keeps the chunk index and Play re-speaks it, or freezes/resumes the
  photo hold or video once the read is done. `setBreaking(false)` clears the
  timers and media stage, rebuilds the normal ticker, and re-renders or
  re-speaks the current story; when paused it calls `prepareStorySpeech()` so
  Play starts from the top. It accepts `{ resume, status }`: a manual clear
  re-reads the interrupted story, while the automatic hand-back passes
  `resume: false` and lets `nextStory()` advance.
- **Automatic return:** `finishOverrideSpeech()` calls
  `scheduleOverrideReturn()`, which marks `state.overrideReturnPending`. With
  media, `finishMediaStage()` runs when the stage closes (photo timer, video
  `onended`, error, or Close/`Esc`) and calls `maybeResumeAfterOverride()`;
  without media a 1800 ms fallback timer does. The return clears the override
  and advances only when `state.autoAdvance`, `state.started`, and
  `!state.paused` all hold. Re-reading, a manual clear, disabling the feature,
  turning Auto advance off, and starting any new read all call
  `cancelOverrideReturn()`.
- **Operator tabs:** `setControlTab(name)` shows one `.ctrl-pane` and marks its
  `ctrlTab*` button selected; **Broadcast** is the default. The tab bar wraps
  at narrow widths and the pane sections keep the original responsive grid via
  `display: contents`.
- **Override desk:** `activateTopic()` / `stepTopic()` swap the active card
  without touching the rundown, `renderTopicScreen()` gives the wall screen the
  topic's video or image, and `refreshActiveTopic()` re-reads a card whose
  fields or media changed. `showTopicMediaStage()`, `hideVideoStage()`,
  `scheduleTopicMediaAfterSpeech()`, and `presentTopicMediaAfterSpeech()` own
  the post-read stage; `persistTopics()` / `hydrateTopicMedia()` own the
  localStorage + IndexedDB round trip.
- **Offline:** `loadNews()` calls `setOfflineCard(true)` when the snapshot and
  fallback fetch both fail, and `applyStoryPayload()` clears it when a usable
  list arrives.
- **Rundown:** reorder/pin/remove mutate the in-memory `state.stories` and
  rebuild the ticker; `_hold` is per-story session state. `storyHold` and
  `tickerSpeed` are URL-backed.
- **Looks:** `applyLook()` applies a preset and enables the template/subtitle
  flags it needs. A manual template, subtitle, or accent change calls
  `clearLookOverride()` so the URL drops `look=` and the reload cannot override
  the operator.

`syncUrl()` writes a feature flag only when it is on, and a feature setting
only when the feature is on and the value differs from its default. Per-story
rundown order/holds are intentionally not serialized.

### 8.6 Broadcast flow

- On start, the curtain hides and `beginBroadcast()` plays `walkIn` when auto-actions are enabled.
- `applyChrome()` calls `applyLayout()`, so the saved presenter/card framing is applied before the first frame and whenever the language or shot changes.
- The ticker shows localized loading/empty copy immediately, then fills with the first 14 headlines as soon as the briefing loads, using two identical segments for a seamless loop.
- After a short delay, the first story's lower-third appears and speech begins. That opening beat stages the first story without starting synthesis; if the operator pauses during it, the story stays staged, no speech or progress starts, and Play begins it.
- `startSpeech()` splits the story at the language's `maxChunk`, resolves the effective `speechRate()`, and speaks one chunk at a time. `onend` waits for the profile's short `pause`, then speaks the next chunk. The studio runs on the shared sentence splitter and worker sentence grouping; progress and the hard-stop watchdog advance only while `state.chunkSpeaking` is true (not during model loading or the gap between chunks), and the anchor render cap is raised from 10 fps while preparing to 30 fps once audio is speaking.
- `speakChunk()` calls `showSubtitle(chunk)` when the chunk is queued and again on `onstart`; `finishStory()`, `cancelSpeech()`, pause, skip, and language changes call `hideSubtitle()`. The caption stays visible through the inter-chunk gap, matching the spoken chunk rather than a wall-clock estimate.
- `renderStory()` updates the headline, summary, story number, next-up card, and `renderStoryScreen()`. The wall screen shows the source, story index, source initial, and photo at the photo's original aspect ratio (`object-fit: contain`); it keeps the branded fallback visible while a photo loads, hides it when the photo is displayed, and returns to it when the photo is missing, broken, unsafe, or disabled.
- Pause hard-cancels speech and keeps `chunkIndex`; Play re-speaks that chunk. Native pause is used only for the main reader's offline audio.
- Story end plays the next entry from `LIVE_ACTIONS` (broadcast poses plus in-place walk/run; no locomotion in `close`), then advances after a short "next in" interval. The anchor's random auto-actions continue during speech and wait for any running action to finish.
- After the last story, it loops unless `advance=0`.
- Green screen toggles the background and shadow together and hides the room chrome/set, while leaving the wall screen and lower-third available for compositing; use the layer toggles or `anchor=0`/`cards=0`/`screen=0` to remove them.
- Language switch resets the old voice, resolves the new channel's voice *before* fetching news, updates the picker, reloads news, and re-enters from the side when started.
- Voice change during an active unpaused story restarts that story from the first chunk, so the operator hears the new engine immediately.
- Pace change applies from the next chunk and persists as `rate` in the URL.

### 8.7 Failure behaviour

| Failure | Behaviour |
| --- | --- |
| No `/api/news` | Falls back to snapshot, then offline briefing |
| No snapshot | Uses fallback, shows source as offline |
| No engine and no voices | Runs a silent visual bulletin and still advances |
| Speech blocked | Names the blocked state, keeps overlays moving, and retries on the next click/Play |
| Voice error mid-story | Ninada falls back to its Klatt synth, then to the device voice, then continues silently |
| Neural model download fails | Worker uses the Klatt synth or the device voice; status names the fallback |
| Slow or failed news fetch on language switch | Voice picker still updates first; news then falls back to snapshot/offline |
| Feed failure with `offline=1` | Shows the configured technical-difficulty card; clears when a usable list loads |
| Override has no headline/summary | Banner stays as a silent graphic; no empty utterance is queued |
| No installed voice for the channel | Only affects a device-voice channel: the studio voice needs no system voice, so the studio URL keeps working; on a device-voice channel the broadcast runs silently and the status line explains why |
| Speech engine stalls during override | The normal watchdog/estimated-duration stop ends the read without advancing the story |
| Photo mode image missing, unsafe, or `images=0` | Full-bleed layer falls back to the scene gradient; no broken image |
| Brand or sponsor image missing/unsafe | Hides the image and keeps the mark/text fallback |
| Sponsor bumper interrupted by pause | Bumper finishes, then Play advances to the next story |
| WebGL fails | Orb stays, audio and overlays continue |
| CDN fails | Orb stays, audio and overlays continue |
| Story never ends | Hard-stop watchdog advances after the estimated timeout |

---

## 9. Deployment, security, and streaming

### 9.1 GitHub Pages

1. Push the repository to GitHub.
2. Set **Settings → Pages → Deploy from a branch → `main` / root**.
3. Keep `.nojekyll`.
4. Let the snapshot workflow run on the default branch.
5. Open `https://<user>.github.io/<repo>/`.

No build step is required. The static site serves HTML, CSS, classic scripts, native ES modules, JSON, and the GLB directly.

### 9.2 Live server

```bash
PORT=8080 HOST=0.0.0.0 python3 server.py
```

The server sets a Content-Security-Policy for pages that allows:

- `script-src` with `'wasm-unsafe-eval'` and `cdn.jsdelivr.net` (Ninada engine and the anchor's three.js).
- `connect-src` with `cdn.jsdelivr.net`, `data.jsdelivr.com`, Hugging Face hosts, `blob:`, and `ipwho.is`.
- `worker-src` with `'self'` and `blob:` for the speech worker.
- `media-src` with `blob:` and `https:`.

The `blob:` allowance is required by the studio voice and `GLTFLoader` (embedded textures). `'wasm-unsafe-eval'` is required by both ONNX Runtime and three.js. The vendored runtime also needs `assets/vendor/ninada/ort/*.wasm` served as `application/wasm`.

Every response also carries `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Embedder-Policy: credentialless`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `X-Frame-Options: DENY`. The COOP/COEP pair makes the page cross-origin isolated so ONNX Runtime Web can use its threaded WASM build; `credentialless` lets cross-origin images load without CORP headers. On static GitHub Pages, `coi-serviceworker.js` adds the COOP/COEP/CORP headers to same-origin responses and performs one guarded reload; CSP headers are not present there.

If you put `server.py` behind a reverse proxy, preserve the COOP/COEP and security headers as well as the CSP, or update them deliberately. GitHub Pages sets no CSP or isolation headers itself, so static mode relies on the service worker and browsers without that support stay on the single-threaded WASM path.

### 9.3 Streaming

`STREAMING.md` is the detailed guide. The short version:

- **OBS on a desktop:** open `studio.html` in a real browser, capture the window, capture desktop audio, and send it to YouTube RTMP. A real window is still preferred over an OBS Browser source because CEF throttles workers and blocks autoplay audio.
- **Oracle Cloud / headless Linux:** run Xvfb, a PulseAudio null sink, Chromium in kiosk mode, and ffmpeg. `tools/stream.sh` wires this together. The studio voice needs no system speech packages.
- **Audio quality:** the default studio voice is a 24 kHz neural model that works on any modern browser. The device voice is free but depends on installed voices, and `espeak-ng` is robotic. For maximum expressiveness, use a licensed cloud neural voice or pre-rendered audio.
- **Secrets:** never commit an RTMP stream key.

### 9.4 Privacy and attribution

- Static deployments fetch feeds from GitHub's runners, not from visitors' browsers.
- Synthesised sentence audio and models stay in the visitor's browser (IndexedDB and CacheStorage); only the model download, the library version check, and optional geo lookup contact third parties.
- Every story links back to its publisher.
- Headlines and summaries remain the property of their publications.
- The avatar model is **not** covered by the code licence. Verify redistribution rights before publishing.

---

## 10. Decisions log

| # | Decision | Rationale | Alternatives considered | Consequence |
| --- | --- | --- | --- | --- |
| D1 | No build step, no npm | Anyone can serve the folder with Python; long-term maintainability | Vite/React, Next.js | Manual DOM code; no component framework |
| D2 | Ninada studio voice first | Natural 24 kHz voice on every modern browser, no OS voice needed, covers all eight channels | Device `speechSynthesis`, cloud proxy, pre-rendered audio | First play downloads 22–28 MB per language; needs WASM and a gesture |
| D3 | No espeak-ng WASM | Robotic voice undermines a news broadcast | Bundled espeak | Linux without voices uses the studio model or silent mode |
| D4 | Vendored engine with CDN auto-update | Never depends on a CDN being reachable, yet still picks up fixes | CDN-only, pinned vendored copy | Larger repository; version skew resolved at runtime |
| D5 | Static snapshots + Actions | Free hosting, no server to maintain, no visitor-to-publisher traffic | Realtime proxy, serverless function | Up to ~30+ minutes of latency; workflow can be delayed |
| D6 | Server-side RSS normalisation | Consistent schema, deduplication, source health, CORS avoidance | Client-side RSS parsing | Live mode needs Python; static mode needs the snapshot job |
| D7 | Eight separate channels | Editorial clarity and correct voices/feeds per language | One mixed feed | More configuration and translation work |
| D8 | Tamil-first order, region-aware default | Reflects the product identity without forcing Tamil on everyone; regional visitors land on their own channel | Always Tamil, always English, browser-only | Adds one external geo-IP request when no choice is saved; VPN and shared-carrier IPs can misclassify |
| D9 | `assets/anchor.js` as a lazy ES module | CDN/WebGL failure must not block the page | Bundled three.js, inline script | Requires network for three.js; module scope complicates globals |
| D10 | Procedural animation | The model has no clips | Re-export with baked clips, use a different avatar | More code; foot sliding and limited realism |
| D11 | World-space bone aiming | Local rotations twisted the arms | IK solver, local Euler poses | Robust gestures, but directions must be authored in world space |
| D12 | ARKit blendshape lip sync | The model provides a full face rig | Jaw-only rotation, audio analysis | Needs a viseme table and per-language timing |
| D13 | Separate studio page | Broadcast layout and article layout are incompatible | CSS-only mode on the index page | Duplicate news/speech logic; must keep both in sync |
| D14 | Green-screen and bare modes | Real production workflows need clean keys and clean feeds | Post-processing only | Extra CSS and shadow handling |
| D15 | OBS real-window capture | CEF Browser source lacks speech | OBS Browser source | Requires a desktop session or Xvfb on a server |
| D16 | Dependency-free Python server | Runs on a bare cloud VM | Flask/FastAPI + feedparser | Manual XML parsing and HTTP handling |
| D17 | Character-based progress | Chunked speech makes time-based progress jumpy | Timer only | Requires boundary events; falls back to timers when absent |
| D18 | Keep fallback briefings committed | The UI must be demonstrable offline | Generate on demand only | Repository size grows; fallback data can go stale |
| D19 | Per-language speech baseline and chunk size | Indic voices clip and rush at English pace; clarity mattered more than one global speed | Keep one rate, bundle espeak WASM | Two pace concepts (operator multiplier × language baseline); English unchanged |
| D20 | Voice preference in `localStorage`, pace in the URL | A voice URI is device-specific and would pollute a shareable studio URL; pace is a directable operator choice | Put both in the URL, put both in storage | The same URL can sound different on another machine; voice choices are per browser profile |
| D21 | Ninada models from Hugging Face, cached in CacheStorage | Keeps the repository small and the voices current; one model per language and tier | Bundle every model, proxy them | Needs network on first play per language; CC-BY-4.0 attribution; cache can be cleared |
| D22 | Complete-sentence worker buffers; no private monolithic vocoder flag | Guarantees continuous intra-sentence audio and keeps dotted tokens intact while respecting the engine's low-memory streaming windows | Forward each streaming window (word-by-word gaps on slow CPUs); enable `_monolithicVocoder` (private, higher memory); startup prebuffer | First audio waits for the first complete sentence; on CPUs slower than real time pauses can remain between sentences |
| D23 | Cross-origin isolation for threaded WASM, best-effort | Threads cut synthesis time on multi-core machines; `SharedArrayBuffer` needs COOP/COEP | Stay single-threaded; require-corp; COI iframe (failed); WebGPU (unavailable here) | Live mode sends the headers directly; static mode needs a service worker, HTTPS/localhost, and COEP `credentialless` support; unsupported browsers stay single-threaded |
| D24 | Persistent Int16 sentence-audio cache in IndexedDB | Replaying a story should not re-run inference for identical sentences; Int16 halves storage for inaudible quantisation | No cache; CacheStorage of WAV blobs; Float32 IndexedDB | 24 MB / 600-entry LRU cap; local to the browser profile; engine-version updates do not invalidate old audio; first synthesis still needs the model |
| D25 | Group short sentences (≤48 chars) into the next group up to 220 chars; pause/resume restarts only the interrupted group | Avoids a one-second opening clip followed by silence and makes pause/resume faithful to what was heard without re-synthesising the whole story | Per-sentence buffers only; prebuffer a fixed duration; restart the whole job on Play | Cache keys use the grouped text; progress/anchor use `sentence`/`sentenceOffset` metadata; group boundaries depend on sentence lengths |
| D26 | Audible-start `onClause`, render-rate cap, and `chunkSpeaking`-gated studio progress | UI updates must reflect audio that is actually playing, not buffers queued up to 8 s early; idle/loading rendering should not compete with WASM synthesis or advance timers | Keep queue-time callbacks and uncapped rendering | Clause callbacks rely on `AudioContext.currentTime`; progress/watchdog need an explicit speaking state; 30 fps cap trades some anchor smoothness for CPU on low-end GPUs |

---

## 11. Known limitations

### 11.1 Speech

- **Speed and threading:** the worker runs ONNX Runtime Web's threaded WASM build when the page is cross-origin isolated. Live `server.py` sends `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: credentialless`; static pages get the same headers from `coi-serviceworker.js`. On the 2-core test machine, mobile-tier synthesis improved from about 2.41× real time (no isolation, one thread) to about 1.86× with two threads and about 1.76× with threads plus the mobile `singleThread` window tune. Audio inside a sentence group is continuous because the worker buffers every sentence in the group before posting it, but on CPUs slower than real time playback can still catch up with synthesis and pause between groups while the next one renders. No startup prebuffer removes that permanently; buffering the whole article would delay playback by minutes. Headless software rendering makes measured synthesis slower (roughly 3.4–3.7× real time with the software-composited 3D anchor visible), which is why the anchor render-rate cap exists; its benefit on real GPUs was not measured here.
- **Pause/resume granularity:** the reader restarts the sentence group that was audible when paused (a few words may repeat, never skip); the studio restarts the current studio chunk. The device-voice path also restarts the interrupted chunk.
- **Audibility and browser coverage:** real audio output, OBS/YouTube ingest, and physical mobile devices were not tested in this environment (no audio device, OBS, or phone); verification used real worker PCM statistics plus a recording fake `AudioContext`, headless Firefox, and a 390 × 844 same-origin iframe for the phone layout. Chrome/Chromium and Node were unavailable.
- **Clause timing caveat:** audible-start callbacks assume a real-time `AudioContext`; a test harness that scales the fake context clock must keep its speed at 1 when checking pause/resume timing.
- Static isolation is best-effort. It requires service-worker support, a secure context (HTTPS or localhost), and a browser that accepts COEP `credentialless`; older browsers, `file:` pages, and service-worker-blocking modes stay single-threaded and still speak. If the page cannot become isolated, the `singleThread` mobile tune is still applied.
- First play in a language downloads its model (about 22–28 MB). It is cached, but private windows and cleared storage download again.
- The sentence-audio cache is local to the browser profile and capped at 24 MB / 600 entries (LRU). A different voice, rate, tier or language misses the cache, engine-version updates do not invalidate old audio, and clearing site data or the browser's storage pressure can evict it. Klatt fallback audio is never cached.
- If the engine module, the runtime, or the model cannot load, quality drops to Ninada's Klatt synth and then to the device voice.
- The device voice still depends on the OS and browser. Chromium on Linux needs `--enable-speech-dispatcher`; headless Chromium commonly reports zero voices.
- Device `boundary` events are inconsistent, so the device-voice path's lip sync can drift slightly; the studio-voice path resyncs per sentence group.
- The per-language baseline and shorter Tamil chunks improve device-voice cadence, but they cannot make espeak-ng sound neural. Voice quality still depends on which engines the OS exposes.
- Voice preferences are saved per browser profile. A saved device `voiceURI` may not exist on another machine, in which case the studio falls back to the best-scored local voice; the studio voice choice is portable.

### 11.2 3D anchor

- The default female model is 17,810,184 bytes (~17.8 MB) and the optional male model is 11,527,588 bytes (~11.5 MB); each has 15 textures, so mobile and cloud VMs pay a loading cost. A reader or studio loads only the selected model first; switching downloads the other one on demand and keeps both cached by the browser.
- There are no animation clips, so locomotion is procedural and can show foot sliding.
- Finger bones exist but use only a basic curl; hand poses are not fully authored.
- Facial expression range is limited to smile, brow, blink, and eye movement.
- The model is a stylised avatar, not a photoreal presenter.
- The model's redistribution rights are separate from the code licence.

### 11.3 Broadcast

- Browser TTS on headless Linux is not broadcast quality.
- Cloud TTS is the realistic path for a permanent channel, but adds cost and a service dependency.
- OBS Browser source cannot be assumed to speak.
- An RTMP key and cloud environment were not available to test end-to-end.
- `tools/stream.sh` has only been syntax-checked in this workspace.
- A full headline makes the card taller. A very long title can reach the upper third of the frame; the card cannot both show every word and stay short.
- Presenter size scales the whole canvas. In the `close` shot, `large` can crop the top of the head; use `medium` or `modelLevel=low` for tight framing.
- Layout preferences live in the URL, not `localStorage`, so each operator is responsible for saving their studio URL.
- Pause restarts the interrupted speech chunk from its beginning. This is deliberate because native browser pause is unreliable; a few words may repeat.
- The wall screen stays available at phone widths (scaled down) and in green-screen mode when **Image screen** is on. Bare mode, the **Image screen** toggle, and `?screen=0` hide it. It shows a branded fallback when `images=0` is set or a publisher photo is missing, blocked, or unsafe. A displayed photo keeps its original aspect ratio and is letterboxed rather than cropped. Publisher photos are optional and can fail without stopping the bulletin.
- Subtitles are visible whenever the anchor speaks, except in bare mode. They mirror the current speech chunk and are not a separate translation track.

### 11.4 Data and deployment

- Snapshots are only as fresh as the last successful workflow run.
- GitHub scheduled workflows can be delayed.
- Feed formats and publisher markup change; parsing is defensive but not omniscient.
- Snapshot and fallback data in this workspace are from 2026-11-15 and are stale.
- Article images are publisher-hosted. Some CDNs block hotlinking or expire thumbnails; the UI falls back to a source monogram.
- There is no automated test suite. Verification is manual and browser-based.
- There is no Git history in the original workspace, so this document is the main historical record.

### 11.5 Accessibility and internationalisation

- Eight languages are supported, but not every language has a good installed voice.
- Right-to-left languages are not supported.
- Translation quality should be reviewed by native speakers before a public launch.
- Reduced motion is respected, but the anchor still moves; users who need a fully static page do not have a dedicated switch.
- The studio ticker doubles its computed duration under reduced motion rather than stopping, because a frozen strip hides the headlines. This is a deliberate broadcast trade-off, not an oversight.

---

## 12. Testing playbook

### 12.1 Pre-flight

```bash
python3 -m py_compile server.py tools/build_snapshot.py tools/refresh_fallback.py
bash -n start.sh start-browser.sh tools/stream.sh
python3 - <<'PY'
import json, pathlib
for p in sorted(pathlib.Path('data').glob('*.json')):
    json.loads(p.read_text())
print('all data JSON parsed')
PY
```

### 12.2 API smoke test

```bash
python3 server.py &
sleep 1
curl -s 'http://127.0.0.1:8080/api/health' | python3 -m json.tool
for lang in ta en hi te ml kn bn mr; do
  curl -s "http://127.0.0.1:8080/api/news?lang=$lang" \
    | python3 -c 'import json,sys; d=json.load(sys.stdin); print(d["language"], d["articleCount"], d["okSourceCount"], "/", d["sourceCount"])'
done
curl -s -o /dev/null -w '%{http_code}\n' 'http://127.0.0.1:8080/api/news?lang=xx'
```

Expected: every language returns articles, and an unsupported code returns `400`.

### 12.3 Start-page smoke test

1. Open `http://127.0.0.1:8080/`.
2. Confirm the hero, top story, story grid, queue, sources, and player render.
3. Press **Listen to the briefing**.
4. Confirm speech starts, the title and source update, and the progress bar moves.
5. Confirm the 3D anchor's mouth moves and it gestures.
6. Use previous, next, pause, resume, stop, and speed. Pause must stop audio immediately (the UI may repeat the interrupted chunk from its start on resume) and never leave the engine talking.
7. Confirm the lead story and card photos are visible without hovering; a failed photo shows the source monogram.
8. Switch all eight languages and confirm copy, headlines, and voice list.
9. Toggle the theme; reload and confirm it persists.
10. Apply a source filter; confirm the story list and count update.
11. Open the browser console; there should be no uncaught errors.

### 12.4 Static-mode smoke test

```bash
python3 -m http.server 8081
# open http://127.0.0.1:8081/?static=1
```

Confirm:

- The status pill says snapshot, not live.
- The network panel does not call `/api/news`.
- Every language loads from `data/news-<lang>.json`.
- Temporarily rename a snapshot and confirm the fallback loads.
- Rename both and confirm the empty state appears instead of a spinner.

### 12.5 Studio smoke test

1. Open `http://127.0.0.1:8080/studio.html`.
2. Click **Go live**; the curtain lifts and the first story appears.
3. Confirm the LIVE bug, clock, lower-third, wall screen, next card, ticker, and subtitle band.
4. Confirm the lower-third stays in the lower-left safe area, the wall screen stays on the right, and neither covers the presenter in `wide`.
5. Confirm the story card shows the complete headline: no ellipsis, and `scrollHeight === clientHeight` on `#ltHeadline`.
6. Confirm the ticker shows headline text immediately and scrolls; check it again with reduced motion enabled.
7. Confirm the operator panel is click-only: move the mouse over the studio and it must stay hidden; click the studio and it opens; click a control and it stays open; click the studio again, click outside it, or press `H` and it closes; `C` opens it again.
8. With the panel open, try every anchor model (Female/Male), model size/alignment/height, and card size/alignment/height combination. Switching model while speaking must keep the speech, pose/gesture, and placement; Reset layout must return to Female with status `Layout reset`. Watch that the card stays above the ticker and inside the frame.
9. Switch through all six scenes. Confirm the room, practical lights, floor, wall grid, and screen glow change, and that a non-default scene is written to `?scene=` and restored on reload.
10. Confirm the wall screen shows the article photo when one exists. Check `object-fit` is `contain` and the photo keeps its natural aspect ratio; use a portrait or square image and confirm dark letterbox bars rather than a crop. Confirm the fallback is hidden while the photo is visible.
11. Confirm the wall screen falls back to the branded ON panel on a broken URL, and switches to that fallback with **Wall screen photos** or `?images=0`. Confirm the lower-third itself has no photo.
12. Check the wall screen at `1920×1080`, a laptop-sized preview, and a phone-width preview; it should remain visible and scale down at phone width. With the default card it clears the lower-third horizontally; with **Centre** or **Right** card alignment it should lift clear of the card and stay below the clock.
13. Watch the subtitles while the anchor reads. Each spoken chunk should appear in the band above the ticker; the caption should stay through the gap and change with the next chunk. Pause must clear it, Play must restore the current chunk, and a skip or language change must clear it.
14. Confirm green-screen mode removes the room chrome, floor, grid, watermark, and screen glow but leaves the wall screen visible when **Image screen** is checked; confirm bare mode hides the overlays and controls, and that `?screen=0` hides the screen in either mode.
15. Confirm the **Voice** picker lists voices for the active language (or shows the no-voice warning with the control disabled). In each language, press **Test voice** while no story is playing and confirm the sample is audible, intelligible, and captioned.
16. Change the voice during an active story; it should restart immediately with the new voice. Change the pace and confirm the next chunk uses the new speed.
17. Set pace to `0.8`; confirm `rate=0.80` appears in the URL. Reload and confirm both the select value and the per-language voice are restored.
18. Reload; confirm non-default scene and layout choices survive in the URL and the selects.
19. Switch all eight languages.
20. Try all sixteen action buttons; each should play and return to a broadcast pose. With auto-actions on, let several stories finish and confirm the transition poses keep changing through the full live rotation.
21. Toggle auto-actions, green screen, auto-advance, and wall-screen photos.
22. Press `Space`, `N`, `G`, `H`, `C`, and `1`–`8`.
23. Reload with `?green=1`; confirm the background is `#00b140`, the room chrome and shadow are gone, and the wall screen is still visible when **Image screen** is checked. Add `&screen=0` and confirm the screen disappears.
24. Reload with `?bare=1`; confirm no overlays, subtitles, or controls are visible.
25. Reload with `?autoplay=1&controls=0`; confirm unattended start and that layout still applies.
26. Reload with `?actions=0`; confirm auto-actions stay off.
27. Reload with `?advance=0`; confirm the last story stops instead of looping.

### 12.6 Anchor debug checks

```js
// On /?anchorDebug=1 or /studio.html?anchorDebug=1
const a = window.__onAnchor.api;
const s = window.__onAnchor.snapshot();

s.ready;          // true once the model is loaded
s.shot;           // 'wide' by default in the studio
s.rootX;          // 0 at rest

a.playAction('walkIn');
// sample snapshot().rootX over time: starts near 1.15, ends at 0

a.playAction('wave');
// should hold the wave and glide back to x = 0

a.setShot('close');
// snapshot().screen.LeftFoot.y should be off-screen / not visible

a.setShot('wide');
// feet should return to frame

a.setGreenScreen(true);
// floor shadow hidden
```

Check that `snapshot().legs` contains six entries and that `arms` and `world` contain the expected bone names.

### 12.7 Language-specific checks

| Check | Why |
| --- | --- |
| Tamil and Bengali matras | Stress test for dependent-vowel visemes |
| Tamil voice and pace | Most likely channel to be rushed or assigned an espeak voice; use **Test voice** and try a neural voice if available |
| Hindi and Marathi Devanagari | Shared script, different feeds and timing |
| Telugu and Kannada | Long agglutinative words, chunk boundaries |
| Malayalam | Smallest snapshot; tests fallback and source health |
| English | Baseline voice quality and speed |

### 12.8 What cannot be verified headlessly

- Real voice output and voice quality.
- Full-amplitude gestures under `prefers-reduced-motion`.
- OBS capture and audio routing.
- YouTube RTMP ingest.
- Oracle Cloud systemd service.
- Mobile Safari and Android Chrome behaviour.

State these gaps explicitly in any handoff rather than claiming they were tested.

---

## 13. Extension guides

### 13.1 Add a language

Three files cooperate.

1. **`assets/languages.js`**
   - Add an entry to `ON_LANGUAGES` with `nativeLabel`, `englishLabel`, `htmlLang`, `speechLang`, `voicePrefix`, and `charsPerSecond`.
   - Add the code to `ON_LANGUAGE_ORDER` in the intended menu position.
   - Add a full `I18N` block. Copy `en` and translate every key; missing keys fall back to English.
2. **`feeds.json`**
   - Add the same code with at least one working RSS feed, homepage, and accent colour.
3. **Build and test**
   - Run `python3 tools/build_snapshot.py`.
   - Open the start page and studio, switch to the new language, and verify copy, headlines, voice list, and lip sync.

No changes are needed in `server.py`, the workflow, or the language menus; they are registry-driven.

**Studio voice:** the engine is registry-driven by language. To add a channel, confirm Ninada publishes a model under `https://huggingface.co/gnumanth/ninada/tree/main/onnx` (`{lang}.onnx`, `{lang}_female.onnx`, plus the `onnx_mobile/` variants), then add the code to `ON_LANGUAGES` and `ON_LANGUAGE_ORDER`. `assets/tts-worker.js` derives the model key from the language code, so no per-language code is needed. If no model exists, the channel still speaks through the device voice and the Klatt fallback. Keep the CC-BY-4.0 attribution.

### 13.2 Add an RSS source

1. Append an object to the language's `feeds` array in `feeds.json`.
2. Use a stable `id`, a human-readable `name`, the feed URL, the homepage, and an accent colour.
3. Set `useDescription: false` for aggregators with noisy summaries.
4. Restart the live server.
5. Regenerate fallbacks if you want them to include the new source:

```bash
python3 tools/refresh_fallback.py   # server must be running
```

6. Run `python3 tools/build_snapshot.py` to update static snapshots immediately.

### 13.3 Add a gesture

1. Add an entry to `GESTURES` in `assets/anchor.js`:

```js
{
  name: 'emphasisRight',
  RightArm: [-0.5, -0.3, 0.7],
  RightForeArm: [0.1, 0.3, 0.95],
  RightHand: [0.05, 0.45, 0.9],
}
```

2. Directions are **world space**: `+X` is the model's left, `+Y` is up, `+Z` is toward the camera.
3. If the gesture is safe while reading, it is automatically included in `SPEECH_GESTURES` unless its name is in the exclusion list.
4. To expose it as an action, add a pose entry to `ACTIONS`:

```js
emphasis: { type: 'pose', gesture: 'emphasisRight', duration: 2.0 },
```

5. Add it to the studio's `ACTION_LABELS` if operators should see a button.
6. Add the action name to `LIVE_ACTIONS` in `studio.js` if the live rotation should use it. Leave entrances and exits out of that list.
7. Verify with `hold('emphasisRight')` and `playAction('emphasis')`.

### 13.4 Add a locomotion action

1. Add an entry to `ACTIONS` with `type: 'loco'`, `mode: 'walk' | 'run'`, `duration`, and either `inPlace: true` or `fromX`/`toX`.
2. Keep entrances out of the automatic pool unless you also change `scheduleAutoAction`.
3. Add in-place locomotion to `LIVE_ACTIONS` if it should appear between stories; `nextLiveAction()` already strips it in the `close` shot.
4. Verify that the action ends at a valid mark and that the next pose returns to `x = 0`.

### 13.5 Add a camera shot

1. Add an entry to `SHOTS`:

```js
profile: { height: 1.6, width: 1.4, cameraY: 1.45, lookY: 1.2 },
```

2. Add the name to the studio's shot `<select>` in `studio.html`.
3. Accept it in `studio.js`'s `state.shot` validation and URL parameters.
4. Verify that hands and feet remain in frame for the intended action set.

### 13.6 Add a studio scene

1. Add an `<option>` to `#ctrlScene` in `studio.html`.
2. Add the same value to `SCENES` and `SCENE_LABELS` in `assets/studio.js`.
3. Add a `body[data-scene="<name>"]` block in `assets/studio.css` overriding `--room-bg`, `--glow-a`, `--glow-b`, `--floor-bg`, `--grid-line`, `--scene-accent`, and `--scene-accent-soft`.
4. Load `?scene=<name>` and confirm the room, lights, floor, grid, and wall-screen glow change without moving the overlays.
5. Confirm the value is written to the URL only when it is not `newsroom`, and that an invalid value falls back to `newsroom`.

### 13.7 Add a studio overlay

1. Add markup inside `.studio-screen` in `studio.html`.
2. Style it in `assets/studio.css`, respecting safe margins and the existing overlay z-index.
3. Populate it from `assets/studio.js` in `applyChrome()` or `showStory()`.
4. Hide it in bare mode and make sure it does not overlap the lower-left lower-third, the right-side wall screen, or the bottom ticker.
5. Check it at 16:9, 4:3, and narrow preview widths, in `wide`, `medium`, and `close` shots.

### 13.8 Replace the avatar

1. Export a humanoid GLB with the same or compatible bone names (`Hips`, `Spine`, `LeftArm`, `LeftUpLeg`, and so on).
2. Include ARKit blendshapes if you want the existing lip sync and expressions to work.
3. Keep the file small: apply Draco/meshopt and resize textures.
4. Replace `assets/female_model.glb` and/or `assets/male_model.glb` (keep both sharing the same skeleton and blendshape names), or update `MODEL_URLS` and `DEFAULT_MODEL` in `assets/anchor.js` if the paths change.
5. Run `?anchorDebug=1` and check `snapshot().arms`, `legs`, `morphs`, and `screen`; verify `setModel()` swaps in both directions on reader and studio and preserves speech/gesture state.
6. Check the reader settings **3D anchor** select and the studio **Presenter → Anchor model** select still load the expected model, including `?anchorModel=male` and `?anchorModel=female` on `studio.html`.
7. Adjust `SHOTS` and `BASE_DIRS` if the proportions differ.

If the new model ships animation clips, you can add an `AnimationMixer`, but keep procedural lip sync, gestures, and shots. Do not assume clips exist.

### 13.9 Add a cloud TTS proxy

1. Create a serverless function that accepts `{ lang, text }` and returns audio.
2. Keep the API key on the server; never send it to the browser.
3. In `app.js`, add an engine option alongside `system` and `offline`.
4. Play the returned audio through an `<audio>` element and drive progress from `currentTime`.
5. Call `anchor.startChunk`, `syncProgress`, and `finishChunk` so lip sync still works.
6. Document cost, latency, caching, and rate limits.
7. Do not remove the system-voice path; it is the zero-cost default.

### 13.10 Add automated checks

There is no test suite today. The highest-value additions would be:

- A Python test for `parse_feed`, `normalise_title`, de-duplication, and `build_briefing` with fixture XML.
- A JSON schema check for snapshots and fallbacks.
- A Playwright smoke test for language switching and the studio start flow.
- A link checker for `README.md`, `DEVELOPMENT.md`, and `STREAMING.md`.
- A GitHub Actions job that runs `py_compile`, `bash -n`, and the JSON checks on every push.

Keep browser tests tolerant of zero voices; assert layout and state transitions, not audio.

---

## 14. Roadmap

### P0 — correctness and trust

1. **Add a real test suite** for the server parser and the front-end smoke paths.
2. **Fix snapshot staleness visibility.** Show `snapshotGeneratedAt` and a warning when a snapshot is older than a threshold.
3. **Add a static-page deep-link check.** Verify all pages work under a repository subpath, not just `/`.
4. **Harden the fallback path.** Ensure a corrupt snapshot does not block the fallback.
5. **Document model licensing** in the repository, not only in the README.

### P1 — broadcast quality

1. **Reduce model size** with Draco/meshopt and 1–2K textures. Target 3–5 MB.
2. **Bake a short idle and walk loop** to remove foot sliding; keep procedural gestures, lip sync, and shots.
3. **Add foot IK** so planted feet stay planted.
4. **Author finger poses** for `present`, `point`, and `sporty`.
5. **Add expression presets** for concern, emphasis, and punctuation-driven nods.
6. **Add a virtual set**: desk, backdrop, light rig, or a pre-rendered plate.
7. **Tune per-language lip sync** against real voices.
8. **Add a dedicated reduced-motion / static-presenter mode.**

### P2 — operations and reach

1. **Cloud neural TTS** with caching for a permanent YouTube channel.
2. **Pre-rendered audio** for top stories as a fallback when no voice exists.
3. **A serverless RSS proxy** for genuinely live static deployments.
4. **Playlist scheduling** (morning/evening bulletins, sport, weather blocks).
5. **A second camera angle and cut automation** between wide and close.
6. **Per-word caption highlighting and a second translated subtitle track.**
7. **Analytics and source-health dashboards.**
8. **More languages**, subject to voice and translation review.

### P3 — polish

1. **Theme variants** for the studio (regional colours, channel branding).
2. **Lower-third templates** for breaking news, sports, and weather.
3. **An operator "rehearse" mode** that runs the show without streaming.
4. **A model LOD** for mobile and 720p streams.
5. **Accessibility audit** for keyboard, screen reader, and contrast.

---

## 15. Conventions and invariants

### 15.1 Code style

- Vanilla JavaScript, no framework, no bundler.
- `app.js` and `languages.js` are classic scripts; `studio.js`, `anchor.js`, `neural-tts.js`, and `tts-worker.js` are ES modules.
- Two-space indentation in JS, CSS, and HTML.
- Prefer small functions with explicit names over clever abstractions.
- Keep comments explanatory, especially around browser quirks and animation math.
- Do not add a dependency unless it removes more complexity than it introduces.

### 15.2 Language rules

- Language codes are the single key across feeds, snapshots, voices, URLs, and UI.
- `ON_LANGUAGE_ORDER` controls menus and the studio's `1`–`8` shortcuts.
- Every new user-visible string needs a key in all eight `I18N` blocks.
- Tamil leads the order; the studio defaults to English.
- Main-page language order: `?lang=` → saved choice → geo-IP cache → live geo-IP → browser language → English.
- Geo-IP is a single `ipwho.is` request, skipped when a manual choice is saved or `?geo=0` is present.
- Do not hardcode locale strings in HTML when a translation key exists.

### 15.3 Data rules

- `feeds.json` is the only source list.
- Snapshot files are generated, not hand-edited.
- Fallback files are committed, not generated at runtime.
- Keep the API field names stable: `articleCount`, `sourceCount`, `okSourceCount`, `generatedAt`, `stale`, `articles`, `sources`.
- Preserve `staticSnapshot` and `snapshotGeneratedAt` in static files.

### 15.4 Anchor rules

- The model has no clips; motion is procedural.
- Use world-space directions for gestures.
- Pose actions return to `x = 0`.
- Auto-actions never teleport the presenter.
- Hide the shadow in green-screen mode.
- Respect reduced motion without flattening the performance.
- Keep the anchor optional; the site must work without it.

### 15.5 Studio rules

- The operator panel and cursor must never appear in a capture. The panel is click-only; mouse movement must not reveal it.
- `bare=1` hides every overlay and control, including subtitles.
- `green=1` sets `#00b140` and hides the shadow.
- The lower-third stays in the lower-left safe area and the wall screen in the upper-right safe area; verify neither covers the presenter at 16:9 and at small preview widths.
- The wall screen sits behind the presenter (`z-index` below the stage) and above the room. It stays available in green-screen and phone-width previews when **Image screen** is on; bare mode, the toggle, and `?screen=0` hide it.
- Wall-screen photos preserve their source aspect ratio (`object-fit: contain`); never switch back to `cover` without an explicit cropping decision.
- Subtitles follow speech chunks, clear on pause/end/skip/language change, stay clear of the default lower-third, and are hidden in bare mode.
- The wide shot shifts the presenter slightly left, not right, so the lower-third and screen stay clear. Keep that offset in sync if either safe area changes.
- The ticker must show text immediately and loop without a visible jump; keep it moving slowly under reduced motion rather than leaving a blank strip.
- Speech failure must not stop the visual bulletin.
- The studio must work from static snapshots.
- Never commit stream keys or credentials.

### 15.6 Definition of done for a change

A change is complete when:

1. It works in live mode and static mode, or the difference is documented.
2. All eight languages still render and switch.
3. The start page and studio both load without console errors.
4. The anchor still loads, or the orb fallback works when it does not.
5. Speech still starts, pauses, resumes, and advances.
6. Keyboard and mobile layouts are not broken.
7. The relevant docs are updated.
8. Any untested platform is named explicitly in the handoff.

---

## 16. AI agent handoff checklist

### 16.1 Before changing anything

- Read this file, then `README.md`, then `STREAMING.md` if the task involves capture or streaming.
- Inspect the current files; do not trust this document over the code if they disagree.
- Confirm whether the task is live mode, static mode, or both.
- Check for uncommitted or unfamiliar work before deleting or rewriting files.
- Identify whether a real browser with voices is available. If not, plan to state that audio was not verified.

### 16.2 While working

- Keep the no-build, no-framework architecture.
- Make the smallest change that satisfies the task.
- Preserve public behaviour unless the task explicitly changes it.
- Update all eight language blocks for any new UI string.
- Keep the anchor optional and the studio operable without voices.
- Do not introduce a robotic TTS engine as a default.
- Do not commit secrets, model files you lack rights to, or generated caches.

### 16.3 After working

Run the checks that apply:

```bash
python3 -m py_compile server.py tools/build_snapshot.py tools/refresh_fallback.py
bash -n start.sh start-browser.sh tools/stream.sh
python3 - <<'PY'
import json, pathlib
for p in sorted(pathlib.Path('data').glob('*.json')):
    json.loads(p.read_text())
print('data ok')
PY
```

Then, in a browser:

- Start page: speech, language switch, theme, filters, anchor.
- Static page: no `/api/news` call, snapshot label, fallback path.
- Studio: start, lower-third, actions, green/bare, keyboard, auto-advance.
- Debug: `?anchorDebug=1`, `snapshot()`, `playAction`, `setShot`.

### 16.4 Closeout

Update this file when you:

- Add or remove a checkpoint-worthy feature.
- Change an architectural decision.
- Add a limitation or remove one.
- Change a public API, URL parameter, or storage key.
- Add a new language, source, action, or shot.

In your final message, state:

- What changed.
- What you verified and how.
- What you could not verify and why.
- Any follow-up work or risks.

### 16.5 Copy-paste handoff prompt

```text
You are continuing work on ON, a vanilla-JS multilingual news site with a
procedural 3D anchor and a full-screen streaming studio. Read DEVELOPMENT.md
first, then README.md. Do not add a build step or framework.

Current priorities:
1. Preserve live mode (server.py + /api/news) and static mode
   (data/news-<lang>.json + GitHub Pages).
2. Preserve all eight language channels and full UI translation.
3. Keep the Ninada studio voice as the default; keep the device voice reachable as a
   per-channel fallback.
4. Keep the anchor optional: the orb fallback must work if three.js, WebGL, or
   the model fails.
5. In the studio, overlays and controls must never appear in a capture when
   bare=1 or controls=0.

Before editing, inspect the relevant files and confirm the current behaviour.
After editing, run py_compile, bash -n, JSON validation, and a browser smoke
test of the start page and studio. Report what you verified and what you could
not test (especially real audio and OBS/RTMP).
```

---

## 17. Glossary

| Term | Meaning |
| --- | --- |
| Anchor | The 3D presenter in `assets/anchor.js` |
| ARKit blendshapes | Standard 52-ish facial morph targets used for lip sync and expression |
| Action | A named pose or locomotion sequence in `ACTIONS` |
| Bare mode | `bare=1`, presenter only, no overlays or controls |
| Briefing | The normalised list of stories for one language |
| Chunk | A sentence-sized piece of text sent to the speech engine |
| COI | Cross-origin isolation: COOP/COEP headers that enable `SharedArrayBuffer` and threaded WASM |
| CTA | The **Tap to hear the anchor** recovery chip |
| Fallback | `data/fallback-<lang>.json`, the last-resort offline briefing |
| Gesture | An arm/hand pose defined by world-space bone directions |
| Green mode | `green=1`, chroma-key background with the shadow hidden |
| Live mode | `server.py` serving `/api/news` from RSS |
| Mark | The presenter's centre position, `rootX = 0` |
| MMS | Meta Massively Multilingual Speech family; used by the earlier offline voice (C3), now removed |
| Ninada | Hemanth HM's 24 kHz VITS/ONNX streaming TTS engine that powers the default studio voice |
| ONNX Runtime Web | WASM runtime that executes the Ninada models in the speech worker |
| Studio voice | The default in-browser Ninada voice (female or male), as opposed to the device voice |
| Model tier | `studio` (HiFi-GAN, ~28 MB) or `mobile` (iSTFTNet, ~22 MB) weights chosen by device capability |
| Shot | Camera framing: `close`, `medium`, or `wide` |
| Sentence group | One or more consecutive sentences buffered as one continuous PCM buffer by the worker; short sentences (≤48 chars) are grouped with the next up to 220 chars so playback does not start with a tiny clip |
| Sentence audio cache | IndexedDB `on-ninada-audio-v1`: Int16 PCM per complete sentence group, LRU-capped, used to skip inference on replay |
| Audible-start clause | `onClause` fired from a timer when a scheduled buffer actually starts playing, carrying the group text and its absolute offset for progress, anchor lip sync and pause/resume |
| Snapshot | A static JSON briefing written by GitHub Actions |
| Static mode | GitHub Pages or `?static=1`, reading snapshots instead of `/api/news` |
| Studio | `studio.html`, the full-screen broadcast page |
| Viseme | A mouth shape class used to drive blendshapes from text |

---

*End of document. If you add a significant feature, add a checkpoint above rather than leaving the next contributor to reconstruct it.*
