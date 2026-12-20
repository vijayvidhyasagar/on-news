# Streaming ON Studio to YouTube

`studio.html` is a full-screen, 16:9 broadcast page made for live streaming. It
shows the 3D anchor, a lower-third with the current story, a large wall screen
for publisher photos, a ticking headline band, a LIVE bug and a clock. Six
selectable studio backdrops change the room and the screen glow. It reads the
same snapshots as the main site, so it works on GitHub Pages with no server.

This guide covers two paths:

1. **OBS on your own computer** — easiest and best quality.
2. **Oracle Cloud free tier (headless)** — a 24/7 channel with no desktop.

There is also a short section on audio, because the voice is the one part
that needs care when you capture a page.

---

## 1. Open the studio page locally

```bash
python3 server.py          # live RSS, port 8080
# or
python3 -m http.server 8081  # static snapshots
```

Open:

```text
http://localhost:8080/studio.html
```

Click **Go live** once. The first tap is what lets the browser and the speech
engine start; after that the channel runs story after story.

The page also works from GitHub Pages:

```text
https://<user>.github.io/<repo>/studio.html
```

### URL parameters

| Parameter | Values | Default | What it does |
| --- | --- | --- | --- |
| `lang` | `ta`, `en`, `hi`, `te`, `ml`, `kn`, `bn`, `mr` | `en` | Language channel |
| `shot` | `wide`, `medium`, `close` | `wide` | Camera framing (`wide` shows the full body) |
| `scene` | `newsroom`, `amber`, `teal`, `midnight`, `crimson`, `graphite` | `newsroom` | Studio backdrop and wall-screen glow |
| `green` | `1` | off | Chroma-key green background (also hides the floor shadow) |
| `bare` | `1` | off | Presenter only, no lower-third/ticker/branding |
| `anchor` | `0` | on | Hide the anchor and subtitles |
| `cards` | `0` | on | Hide the lower-third and next card |
| `screen` | `0` | on | Hide the image/wall screen |
| `autoplay` | `1` | off | Start without a click (needs an audio-friendly browser) |
| `controls` | `0` | on | Never show the operator panel |
| `actions` | `0` | on | Disable automatic story-transition and idle actions |
| `advance` | `0` | on | Stop after the last story instead of looping |
| `images` | `0` | on | Replace wall-screen photos with the branded fallback |
| `rate` | `0.6`–`1.6` | `1` | Pace multiplier; the language baseline still applies |
| `music` | `0` | on | Turn the studio background music off |
| `musicVolume` | `0`–`1` | `0.3` | Background-music level |
| `speechVolume` | `0`–`1` | `1` | Spoken-news level |
| `modelSize` | `small`, `medium`, `large` | `medium` | Presenter scale (85/100/115%) |
| `modelAlign` | `left`, `center`, `right` | `center` | Presenter horizontal position |
| `modelLevel` | `low`, `normal`, `high` | `normal` | Presenter height in frame |
| `cardSize` | `compact`, `standard`, `wide` | `standard` | Story-card width |
| `cardAlign` | `left`, `center`, `right` | `left` | Story-card horizontal position |
| `cardLevel` | `low`, `normal`, `high` | `normal` | Story-card height above the ticker |
| `modelX` | `-80`–`80` | `0` | Presenter horizontal drag offset (% of stage) |
| `modelY` | `-80`–`80` | `0` | Presenter vertical drag offset (% of stage) |
| `modelScale` | `0.4`–`2.5` | `1` | Presenter zoom multiplier on top of `modelSize` |
| `cardX` | `-90`–`90` | `0` | Story-card horizontal drag offset (vw) |
| `cardY` | `-90`–`90` | `0` | Story-card vertical drag offset (vh) |
| `cardScale` | `0.4`–`2.5` | `1` | Story-card width multiplier; text reflows |
| `screenX` | `-100`–`100` | `0` | Image-screen horizontal drag offset (vw) |
| `screenY` | `-100`–`100` | `0` | Image-screen vertical drag offset (vh) |
| `screenScale` | `0.3`–`3` | `1` | Image-screen width multiplier |
| `nextX` | `-100`–`100` | `0` | Next-card horizontal drag offset (vw) |
| `nextY` | `-100`–`100` | `0` | Next-card vertical drag offset (vh) |
| `nextScale` | `0.3`–`3` | `1` | Next-card width multiplier; text reflows |
| `subtitleX` | `-100`–`100` | `0` | Subtitle horizontal drag offset (vw) |
| `subtitleY` | `-100`–`100` | `0` | Subtitle vertical drag offset (vh) |
| `subtitleScale` | `0.3`–`3` | `1` | Subtitle width/font multiplier; text reflows |
| `tickerX` | `-100`–`100` | `0` | Ticker horizontal drag offset (vw) |
| `tickerY` | `-100`–`100` | `0` | Ticker vertical drag offset (vh) |
| `tickerScale` | `0.3`–`3` | `1` | Ticker height multiplier |
| `topbarX` | `-100`–`100` | `0` | Top-bar horizontal drag offset (vw) |
| `topbarY` | `-100`–`100` | `0` | Top-bar vertical drag offset (vh) |
| `topbarScale` | `0.3`–`3` | `1` | Top-bar uniform scale |
| `watermarkX` | `-100`–`100` | `0` | Watermark horizontal drag offset (vw) |
| `watermarkY` | `-100`–`100` | `0` | Watermark vertical drag offset (vh) |
| `watermarkScale` | `0.3`–`3` | `1` | Watermark uniform scale |
| `anchorDebug` | `1` | off | Expose `window.__onAnchor` for inspection |

Optional features are URL-backed flags and are off by default. Add them to the
stream URL when the production needs them:

| Flag | What it does | Related settings |
| --- | --- | --- |
| `stream=1` | Capture-safe mode: starts without the curtain, ignores stage clicks, hides cursor/status, keeps `C` | — |
| `override=1` | Enables the multi-topic Override desk, read aloud in the channel voice | `obreak=1`, `otopic` |
| `duck=1` | Music ducks under speech and restores afterwards | `duckVolume` (default `0.18`) |
| `brand=1` | Brand name/tagline, accent, logo, watermark | `brandName`, `brandTag`, `accent`, `logo`, `watermarkText` |
| `rundown=1` | Story reorder/pin/remove, holds, ticker speed | `hold`, `tickerSpeed` |
| `templates=1` | Lower-third template variants | `template` = `standard`, `breaking`, `quote`, `market`, `sponsor`, `minimal` |
| `photo=1` | Full-bleed story photo behind the presenter | — |
| `qr=1` | QR / social follow card | `qrText`, `qrNote`, `qrImage` |
| `sponsor=1` | Timed sponsor bumper every N stories | `sponsorText`, `sponsorImage`, `sponsorEvery`, `sponsorDuration` |
| `offline=1` | Technical-difficulty card on feed failure | `offlineTitle`, `offlineText` |
| `substyle=1` | Subtitle treatments | `subtitleStyle` = `solid`, `soft`, `glass`, `bold`, `minimal` |
| `looks=1` | Combined look presets | `look` = `breaking`, `minimal`, `brand` |

A typical streaming URL:

```text
https://<user>.github.io/<repo>/studio.html?lang=ta&shot=wide&autoplay=1&controls=0
```

### Operator controls

Click anywhere on the studio (or press `C`) to show the panel. It has a fixed
header with a close button, a tab bar, and a scrollable body. **Broadcast** opens
first so the channel language is the first thing you see:

- **Broadcast:** language, shot, scene, and green screen;
- **Voice & audio:** studio or device voice, speech pace, speech and music
  volume, Test voice, and background music;
- **Studio:** quick presets, optional features, story rundown and timing,
  branding, lower-third and subtitles, QR/social card, sponsor slot, offline
  card, look presets, presenter and story-card sizing, Arrange, and Playback;
- **Override desk:** up to twelve complete override topics, each with headline,
  source, summary, ticker, and optional image or video; **On air**,
  **Previous**, **Next**, reorder, and remove controls.

Inside those tabs:

- **Quick presets:** Full studio, Graphics only, Presenter only, Green key,
  Green + screen, and Reset layout;
- **Features:** one enable/disable checkbox each for stream mode, music ducking,
  branding, rundown/timing, lower-third templates, full-bleed photo, QR/social
  card, sponsor slot, offline card, subtitle styles, and look presets (the
  override desk enables its own runtime flag when a topic goes on air);
- **Story rundown & timing:** ticker speed, global story hold, and the live
  story list with move, pin, remove, and per-story hold controls;
- **Branding:** brand name, tagline, accent colour, logo URL, and watermark
  text;
- **Lower-third & subtitles:** lower-third template and subtitle style;
- **QR / social card:** handle or text, caption, and optional QR image URL;
- **Sponsor slot:** sponsor text, optional image, frequency, duration, and a
  preview button;
- **Offline card:** title, message, and a preview button;
- **Look presets:** Breaking desk, Minimal studio, or Branded channel, applied
  together with scene, template, subtitle style, and accent;
- **Broadcast:** language, camera shot, scene, and green screen;
- **Voice & audio:** voice, speech pace, speech and music volume sliders,
  **Test voice**, and background music;
- **Presenter:** model size, alignment, and height;
- **Story graphics:** story-card size, alignment, and height, plus the
  anchor/subtitles, cards/next, image-screen, and wall-screen-photo toggles;
- **Arrange:** **Arrange on stage**, **Reset placement**, **Copy studio link**,
  and a live placement readout;
- **Playback:** sixteen one-click actions (walk, run, wave, wave left, point,
  point left, present, weigh, explain, chop, sporty, stretch, walk-in/out,
  run-in/out), auto-actions, auto-advance, pause, next story, and hide.

The studio loops `assets/on_news_bgm.flac` under the anchor. It starts with the
broadcast, follows Play/Pause, and is captured by `tools/stream.sh` because it
plays through the same browser audio sink as the speech. Use `?music=0` to
mute it, `?musicVolume=0–1` to set the bed level, and `?speechVolume=0–1` to
set the anchor level. Non-default values are written back to the studio URL.

The panel is click-only: moving the mouse over the studio never reveals it.
It stays open until you click the studio again, click outside the panel, or
press `H`; `C` reopens it. The cursor hides while the panel is closed, so a
stray mouse movement cannot put controls or a pointer in the capture.

**Arrange on stage** hides the panel and shows draggable editor frames for the
presenter, story card, image screen, next card, subtitles, ticker, top bar, and
watermark. Pick a target from the toolbar dropdown or click its frame. Drag to
move; corner handles resize. The presenter scales around its centre, the story
card, next card, and subtitles change width so their text reflows, the image
screen changes width, the ticker changes height, and the top bar and watermark
scale uniformly. The floating toolbar shows title-safe and action-safe guides
and offers **Reset**, **Copy link**, and **Done**. Arrow keys nudge the selected
frame, `Shift` plus an arrow resizes it, `Alt` makes the step finer, and `Esc`
finishes. Layers hidden by a toggle, and an empty subtitle, are revealed during
editing so they can be placed, then return to their broadcast visibility.
Drag/resize values are written to `modelX/Y/Scale`, `cardX/Y/Scale`,
`screenX/Y/Scale`, `nextX/Y/Scale`, `subtitleX/Y/Scale`, `tickerX/Y/Scale`,
`topbarX/Y/Scale`, and `watermarkX/Y/Scale`, so a copied link reopens the exact
composition. **Reset placement** clears only those offsets; **Reset layout**
also restores the shot, scene, and preset defaults. Placement is additive, so
changing a preset or layer visibility later does not wipe the drag offsets.

### Optional feature workflow

Enable only what the show needs from the **Features** group on the **Studio**
tab; each checkbox is written to the URL and can be disabled instantly without
reloading. The optional sections below it only affect their own layer, and the
**Override desk** tab works independently of that group.

- **Stream mode** is the capture-safe setup: the start curtain is skipped, a
  stray click on the stage never opens the operator panel, and the cursor and
  status line stay hidden. Press `C` to open the panel deliberately.
- **Override desk** is the override surface. Add a card per breaking item, fill
  its headline/source/summary/ticker, attach an image or video by file or
  `https:` URL, then press **On air**. The card replaces the banner copy, shows
  its media on the wall/image screen, and reads with the channel voice. When the
  read finishes, the photo holds for 8 seconds or the video plays once on the
  enlarged stage; **Full screen + audio** adds the video's sound, and without it
  the enlarged video is muted. Opening the stage tucks the operator panel away
  so the media fills the screen. The enlarged stage closes itself (video end,
  photo timer) or with `Esc`/ **Close**. After it closes, the override clears and
  the rundown resumes with the next regular story when **Auto advance** is on;
  pausing holds that hand-back, and with auto advance off the override stays on
  air until **Clear override**. A card with media but no text goes straight to
  the enlarged moment. **Previous** and **Next** step through the desk, and the
  active topic id travels as `otopic` so a restored `obreak=1` link reopens that
  card. Text is saved in `localStorage`, uploaded media in IndexedDB, and the
  desk holds up to twelve topics; copy the studio link or use remote URLs when
  moving machines.
- **Music ducking** lowers only the bed, not the speech. The menu sets
  `duckVolume` as a multiplier of `musicVolume`; pause, story end, an override,
  or disabling the feature restores the operator's chosen music level.
- **Branding** changes the top-bar name/tagline, accent variable, optional logo,
  watermark text, photo watermark, and offline mark. Invalid colours or unsafe
  image URLs are ignored rather than breaking the broadcast.
- **Rundown & timing** shows the loaded stories with move-up/down, pin, remove,
  and a per-story hold field. The global hold applies to stories without their
  own value (`0` means use the speech length). Ticker speed is 30–220 px/s.
  Order and per-story holds are session state; the flag, speed, and global hold
  are URL-backed.
- **Lower-third templates** switch the card between Standard, Breaking, Quote,
  Market, Sponsor, and Minimal. **Subtitle styles** switch between Solid, Soft,
  Glass, Bold, and Minimal independently.
- **Full-bleed photo** uses the current story image as the stage background
  with a slow drift and a dark scrim; the presenter and lower third stay in
  front. It hides the inset wall screen and is disabled in green-screen, bare,
  Arrange, and image-hidden modes.
- **QR / social card** is a persistent follow card. Supply a QR image URL or let
  the decorative code render, then set the handle and caption. It sits above
  the subtitle on phones and hides during sponsor or breaking graphics.
- **Sponsor slot** shows the bumper every N finished stories for the configured
  duration. Pausing during a bumper keeps the next story waiting; Play resumes
  it. **Show sponsor** previews the card without waiting for the counter.
- **Offline card** replaces the stage when the feed cannot load. It also has a
  preview button. When the feed recovers, the card clears automatically.
- **Look presets** apply a scene, lower-third template, subtitle style, and
  accent as one choice. A manual template, subtitle, or accent change drops the
  preset so the URL cannot override the operator on reload.

Overrides and sponsor bumpers hide the lower third, subtitles, and next card
while they are on air, so the banner reads as a single clean graphic.

With auto-actions on, the opening uses **Walk in** and every story transition
plays the next action in a fixed rotation: present, point, point left, weigh,
explain, chop, wave, wave left, walk, sporty, stretch, run. The rotation skips
walk and run in the `close` shot, never interrupts a running action with a
random one, and starts again from the top on a fresh broadcast. Entrances and
exits stay manual. Use `?actions=0` to disable all automatic movement.

The **Voice** picker lists the two studio voices first and then the device
voices. The studio voice is the default, so a plain studio URL reads with
Ninada. Picking a device voice switches that channel to `speechSynthesis` and
ranks neural/natural/Google/Microsoft voices ahead of espeak and
speech-dispatcher `Tamil+Name` variants. The chosen studio voice or device voice
is saved per language in `localStorage`, not in the URL, and is restored
automatically. Changing the voice while a story is playing restarts that story
with the new voice. **Test voice** speaks a short sample in the selected
language and is meant to be used before going live or between stories. On a
first run it downloads that language's model, so test each channel once before
the show.

Speech pace is a multiplier over a per-language baseline: Tamil `0.9`,
Malayalam `0.88`, Hindi `0.92`, the other Indic channels `0.9`, English `1.0`.
The studio also uses shorter chunks and a small gap between chunks for Indic
languages, which makes Tamil words and final syllables noticeably clearer. A
non-default pace is stored in the URL as `rate` and restored on reload.

The story card always shows the complete headline; it grows instead of
truncating long titles with an ellipsis. Non-default scene and layout choices
are added to the URL, so reloading or reopening a saved studio URL restores the
same backdrop, framing, and speed.

When an article has a publisher photo, it is shown on the large wall screen at
its original aspect ratio. The screen uses a letterbox (`object-fit: contain`)
rather than cropping, so the full frame stays visible; the bars stay dark
because the branded fallback is hidden whenever a photo is displayed. The
lower-third never carries a photo, so long Tamil headlines keep their full
width. The screen can be switched off with the **Wall screen photos** toggle or
`?images=0`; it then shows a branded ON fallback with the source's first
letter, and does the same automatically if the image is missing, blocked, or
unsafe. The screen stays available on phone-width previews at a smaller size,
along with the next-story card; use the **Image screen** and **Cards + next**
toggles when either should be hidden. Publisher images are loaded
over HTTPS with `referrerpolicy="no-referrer"`; they are never required for the
bulletin to run.

The screen is laid out for the default lower-left story card. If you move the
card to **Centre** or **Right**, the screen lifts into the top-right band and
trims slightly so the two graphics stay apart. A very tall compact-and-raised
card can still cover the screen's lower edge; the headline stays on top, but the
default card layout is the best choice for photo-led bulletins.

Subtitles follow the anchor's speech chunks and appear in a band above the
ticker, to the right of the lower-third. Each chunk is shown when the studio
queues it for speech and stays through the short gap before the next chunk.
Pause, story end, a skip, or a language change clears the caption. The band uses the
same script font as the lower-third, wraps instead of truncating, and moves to
a narrow right-hand column on phone previews so it does not cover the card.
Bare mode hides it along with the rest of the overlays.

The six backdrops are deliberately subtle enough to sit behind the presenter
without fighting the lower-third or the ticker. **Newsroom** is the default
navy/amber look; **Amber desk** and **Crimson** are warmer, **Teal studio** and
**Midnight** are cooler, and **Graphite** is neutral. The scene also changes the
practical lights, floor bounce, wall grid, and the glow around the wall screen,
so switching scenes reads as a different set rather than a colour wash. Scenes
are saved as `?scene=<name>` only when they differ from the default.

Pause hard-cancels the current speech and re-speaks that sentence from the
start when you resume. This is intentional: several browser speech engines
ignore `speechSynthesis.pause()` or never recover from it. The default studio
voice stops its worker stream and keeps the model warm, so resuming is instant
and never re-downloads.

Keyboard: `Space` pause, `N` next, `G` green screen, `A` anchor + subtitles,
`T` cards + next, `S` image screen, `C` show controls, `H` hide controls, `1`–`8`
switch language. The panel is click-only and stays open until you dismiss it;
the cursor hides when it closes, so neither appears in the capture. On a phone
the panel becomes a full-screen scrollable sheet with the same sections and a
close button, and the wall screen and next card stay visible at a smaller size.

The **Anchor + subtitles**, **Cards + next**, and **Image screen** toggles hide
one broadcast layer at a time without stopping the story, so a layer can be
keyed or replaced in OBS and switched back on mid-show. Green screen keeps the
image screen when it is checked, so the screen can be keyed along with the
presenter; untick it or add `?screen=0` to key only the presenter. They also work
as `?anchor=0`, `?cards=0`, and `?screen=0`.

The lower-left block is reserved for the lower-third, the upper-right area for
the wall screen, and the bottom strip for the ticker. The wide shot shifts the
presenter slightly left so the lower-third and the screen stay clear of the
walk cycle. Keep custom OBS overlays out of those safe areas.

---

## 2. Stream with OBS (recommended)

OBS gives you the best control over audio, bitrate and scene switching.

> **Use a real browser window, not OBS's Browser source.** The default studio
> voice runs inside the page, so in principle a Browser source can carry it, but
> OBS embeds CEF, which throttles background threads, blocks autoplay audio
> until a click, and may lack the WebAssembly features the voice needs. A real
> Chrome/Chromium/Firefox window captured by OBS is far more reliable. The OBS
> Browser source is only appropriate if you supply audio some other way (for
> example a cloud-TTS `<audio>` track).

### 2.1 Open the studio in a real browser

1. Start ON (`python3 server.py`) or use your GitHub Pages URL.
2. Open the studio URL in **Chrome, Chromium, Edge or Firefox**, for example:

   ```text
   http://localhost:8080/studio.html?lang=ta&shot=wide&controls=0
   ```

3. Click **Go live** once so the browser allows speech.
4. Put the window on a 1920×1080 display and press `F11` for full screen. If you
   only have one screen, resize the window to 16:9 and use OBS **Window
   Capture** with a 1920×1080 canvas.

Audio tip: Windows and macOS have good built-in neural voices. On Linux,
Chromium needs `--enable-speech-dispatcher`, and `speech-dispatcher` must be
installed. Launch the studio through the helper, for example:

```bash
./start-browser.sh "http://localhost:8080/studio.html?lang=ta&shot=wide"
```

Firefox works without the flag.

### 2.2 Create the OBS scene

1. Install [OBS Studio](https://obsproject.com/).
2. Add **Window Capture** and select the browser window. Crop it to 16:9 if the
   window has browser chrome; `F11` full screen avoids that.
3. Set the canvas to 1920×1080 in **Settings → Video**.
4. Add **Audio Output Capture** (Windows: *Desktop Audio*) as described below
   so the voice is recorded alongside the picture.

In **Settings → Output → Streaming**, set:

- Encoder: `x264` (or NVENC/QuickSync if available)
- Rate control: `CBR`
- Bitrate: `4500–6000 Kbps` for 1080p30
- Keyframe interval: `2 s`
- Preset: `veryfast` (x264)

### 2.3 Capture the speech audio

The default studio voice is generated in the page and played through a Web
Audio `AudioContext`, so it behaves like any other tab audio. Add an audio
capture source:

Pick one of these:

- **Windows / macOS:** add **Audio Output Capture** (called *Desktop Audio* on
  Windows). It records the system output, including the studio voice and the
  background music. On macOS, install [BlackHole](https://existential.audio/blackhole/)
  or Loopback and route the browser to it.
- **Linux (PipeWire/PulseAudio):** add **Audio Output Capture** and choose the
  monitor of the sink the browser uses. For example:

  ```bash
  pactl list short sinks          # find your sink, e.g. alsa_output.pci...
  # In OBS choose "Monitor of <sink>"
  ```

- **Prefer per-app capture:** use PipeWire's `pw-link` or a virtual sink
  (section 3.4) and capture the monitor of that sink.

> If you hear the anchor but OBS records silence, this is almost always the
> cause. The 3D video comes from the window capture; the voice comes from the
> system output.

> **If a channel is set to the device voice**, `speechSynthesis` is generated
> by the operating system's speech engine instead, so it still needs the same
> desktop/monitor capture source.

### 2.4 Start the YouTube stream

1. In YouTube Studio, enable live streaming (new channels may need up to 24
   hours).
2. Create a stream and copy the **stream key**.
3. In OBS **Settings → Stream**, choose `YouTube - RTMPS`, paste the key.
4. Click **Start Streaming**, then **Go Live** in YouTube Studio.

Keep the stream key secret. Never commit it to the repository or paste it into
the studio URL.

---

## 3. Oracle Cloud free tier (headless, 24/7)

The free **Ampere A1 Flex** shape (4 OCPU / 24 GB, Ubuntu 24.04) is a good fit
for a headless Chromium + `ffmpeg` stream. The small AMD micro instance can
work at 720p but will struggle with WebGL at 1080p.

The flow is:

```text
Xvfb (virtual display)
  └── Chromium kiosk → studio.html (WebGL + studio voice)
        └── PulseAudio sink → ffmpeg captures picture + monitor audio
              └── RTMP → YouTube
```

### 3.1 Create the instance

1. Create an **Always Free** Ampere A1 instance with Ubuntu 24.04.
2. Add your SSH key and boot it.
3. No inbound ports are needed for streaming; allow SSH (22) only.
4. SSH in and update:

   ```bash
   sudo apt update && sudo apt upgrade -y
   sudo apt install -y git python3 python3-pip ffmpeg xvfb \
     pulseaudio pulseaudio-utils unclutter
   ```

   The `speech-dispatcher` / `espeak-ng` packages are only needed if you plan
   to run a channel on the **device voice**. The default studio voice needs
   neither; it only needs Chrome/Firefox and network access to Hugging Face for
   the first model download.

5. Install Chromium. On Ubuntu 24.04 the snap is easiest, but snap Chromium can
   be awkward in a service. Google Chrome stable is usually more predictable:

   ```bash
   wget -q -O /tmp/chrome.deb https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb
   sudo apt install -y /tmp/chrome.deb
   ```

### 3.2 Put the site on the box

Clone the repository (or copy it with `rsync`):

```bash
git clone https://github.com/<user>/<repo>.git on
cd on
```

For a static deployment you do not need to run the RSS server; the scheduled
snapshots in `data/` are enough. If you want fresh live headlines, run the
included server and point the studio URL at it:

```bash
python3 server.py          # http://127.0.0.1:8080
```

### 3.3 Run the stream script

`tools/stream.sh` starts Xvfb, a PulseAudio null sink, Chromium in kiosk mode,
and `ffmpeg`:

```bash
export YT_STREAM_KEY="xxxx-xxxx-xxxx-xxxx-xxxx"
export STUDIO_URL="http://127.0.0.1:8080/studio.html?lang=ta&shot=wide&autoplay=1&controls=0"

./tools/stream.sh
```

Useful overrides:

| Variable | Default | Purpose |
| --- | --- | --- |
| `STUDIO_URL` | local studio URL | Page to capture |
| `RES` | `1920x1080` | Capture resolution |
| `FPS` | `30` | Frame rate |
| `BITRATE` | `4500k` | Video bitrate |
| `RTMP_URL` | `rtmp://a.rtmp.youtube.com/live2` | Ingest |
| `YT_STREAM_KEY` | — | YouTube stream key (required for RTMP) |
| `OUTPUT` | — | Write an MP4 instead of streaming (testing) |
| `DISPLAY_NUM` | `:99` | Xvfb display |
| `AUDIO_SINK` | default sink monitor | Pulse monitor to record |

Record a local test first:

```bash
OUTPUT=/tmp/on-test.mp4 ./tools/stream.sh
```

Then play it back and check both the picture and the voice.

### 3.4 Audio on a headless box

The script creates a null sink named `on_studio`, makes it the default, and
records its monitor. Chromium and `speech-dispatcher` both write to the default
sink, so the voice is captured.

To hear the stream on the VM itself while also streaming, create a combined
sink or use:

```bash
pactl load-module module-combine-sink sink_name=on_both slaves=on_studio,<your-real-sink>
```

For a dedicated streaming VM there is no reason to hear it; keep the null sink.

### 3.5 Keep it running with systemd

Create `/etc/systemd/system/on-stream.service`:

```ini
[Unit]
Description=ON Studio → YouTube
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=ubuntu
WorkingDirectory=/home/ubuntu/on
Environment=YT_STREAM_KEY=xxxx-xxxx-xxxx-xxxx-xxxx
Environment=STUDIO_URL=http://127.0.0.1:8080/studio.html?lang=ta&shot=wide&autoplay=1&controls=0
ExecStart=/home/ubuntu/on/tools/stream.sh
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
```

Then:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now on-stream
journalctl -u on-stream -f
```

If the RSS server is also needed on the VM, give it its own service:

```ini
[Unit]
Description=ON RSS server
After=network-online.target

[Service]
Type=simple
User=ubuntu
WorkingDirectory=/home/ubuntu/on
ExecStart=/usr/bin/python3 server.py
Restart=always

[Install]
WantedBy=multi-user.target
```

---

## 4. Audio quality: studio voice, device voice, cloud TTS

`studio.html` now defaults to the **ON studio voice** (Ninada), a 24 kHz neural
voice that runs inside the page with WebAssembly. It needs no installed system
voice, so a bare Linux server or a headless Chromium kiosk gets the same voice
as a desktop. A female voice is the default; a male voice is available in the
studio panel, and both are saved per channel.

- **Coverage:** English, Tamil, Hindi, Telugu, Malayalam, Kannada, Bengali and
  Marathi.
- **First play:** each language downloads its model once (about 22 MB on mobile
  devices, 28 MB on desktop-class CPUs) from Hugging Face and caches it in the
  browser. Preload a channel by opening the studio once and starting a story, or
  by selecting each language in turn.
- **Speed:** inference uses ONNX Runtime Web's threaded WASM build when the page
  is cross-origin isolated (`server.py` sends COOP/COEP directly; static hosting
  gets them from `coi-serviceworker.js`), and stays single-threaded otherwise.
  On a 2-core test laptop with the mobile model, synthesis took about 1.76×
  real time with isolation and two threads, about 2.41× without isolation. Each
  sentence is synthesised through Ninada's `stream()` API and buffered whole
  before playback, so there are no word gaps inside a sentence; on CPUs slower
  than real time a pause can still remain between sentences while the next one
  renders. Replaying cached sentences from IndexedDB takes milliseconds. A
  4-OCPU Ampere instance is comfortable; it does not block the 3D animation.
- **No voice at all:** if the model cannot load, the studio falls back to
  Ninada's built-in Klatt synthesizer, then to the device voice, and finally to
  a silent visual bulletin. It never freezes the rundown.

**Device voice.** Set a channel to **Use device voice** in the panel or open it
with `?engine=system`. On a normal desktop this gives good results with
Microsoft/Google/Apple voices, and the studio scores the installed voices so it
prefers neural/natural engines. On a bare Linux server the device engine is
usually `espeak-ng` through `speech-dispatcher`, which is reliable but robotic.
The studio still slows the pace and uses shorter chunks for Tamil, but it cannot
turn espeak into a neural voice.

**Cloud TTS.** For the most expressive long-term channel, a licensed cloud or
pre-rendered voice still wins:

1. **Use cloud TTS and play the audio in the page.** Render each story to an
   MP3/WAV with Google Cloud TTS, Azure Speech, ElevenLabs, or Sarvam AI (good
   Indic voices), then play it through an `<audio>` element or Web Audio. OBS
   captures page audio reliably, and the voice quality is much higher.
2. **Pre-render a bulletin** and play it as a normal audio/video source in OBS.

The studio page exposes a small anchor API (`startChunk`, `syncChar`,
`finishChunk`, `pause`, `resume`, `stop`), so an audio-based player can drive
the same lip sync.

---

## 5. Performance and quality tips

- **WebGL on a server:** add `--enable-unsafe-swiftshader` and
  `--use-angle=swiftshader` to Chromium. `tools/stream.sh` does this. Without
  software WebGL the 3D canvas will be blank.
- **CPU:** 1080p30 x264 `veryfast` needs roughly 3–4 cores. A 4-OCPU A1 instance
  is comfortable. On a 1-OCPU micro instance, stream 720p30 at ~2500 Kbps.
- **Frame drops:** lower `FPS` to 25 or `RES` to 1280x720 before lowering the
  bitrate too far; a clean 720p stream looks better than a stuttering 1080p.
- **Model size:** the default `assets/female_model.glb` is 17.8 MB and the
  optional `assets/male_model.glb` is 11.5 MB. Only the selected presenter
  loads, once per browser session, and is cached afterwards; switching models
  fetches the other GLB on demand. For a faster first paint, compress both
  with Draco or meshopt and resize textures (see the README).
- **Green screen:** use `?green=1` and chroma-key the captured browser window
  in OBS if you want a custom studio background. Add `?bare=1` when you only
  want the presenter, with no lower-third, ticker or branding. Green-screen
  mode removes the set, floor, grid, watermark, and screen glow, but keeps the
  image screen visible when **Image screen** is checked, so ON graphics can be
  keyed over a custom scene. The **Green + screen** preset sets this up in one
  click; **Green key** hides the cards and screen for a presenter-only key. To
  key just the presenter, also hide the screen
  with `?screen=0` and the cards with `?cards=0` (or untick **Image screen** and
  **Cards + next**); to keep ON's cards on the green background while a custom
  presenter is composited in, use `?anchor=0`. The **Anchor + subtitles**,
  **Cards + next** and **Image screen** toggles apply the same choices live.
- **Language voices:** the default studio voice has a model for every channel,
  but the first play in each language downloads it (about 22–28 MB). Preload
  each channel before going live so the first story does not wait. If a channel
  is set to **Use device voice**, it needs an installed voice instead; check
  with `spd-say -L | grep -i tamil` (or the matching language). A missing voice
  makes the page fall back to a silent visual bulletin rather than stopping.
- **Tamil clarity:** open the panel before going live and confirm the **Voice**
  picker shows **ON Studio · Female** (or **Male**) rather than a device voice.
  If you deliberately use a device voice, avoid `Tamil+…` and prefer a
  neural/natural Google or Microsoft voice. Keep **Speech pace** at
  `Normal · 1.0×` to start; the Tamil device baseline already produces 0.9×.
  Test with **Test voice** before the first story.

---

## 6. Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Page runs, no voice | The model is still downloading, the engine is blocked, or the channel uses a device voice with no installed voice | Wait for the progress line to finish; click **Go live** once so the `AudioContext` unlocks; if the channel is on **Use device voice**, install `speech-dispatcher-espeak-ng` or switch back to the studio voice |
| Tamil is hard to understand | The channel was switched to a device espeak/`Tamil+Name` voice, or the pace is too fast | Open the panel and choose **ON Studio · Female** (or **Male**), set **Speech pace** to `Normal · 1.0×` or slower, and use **Test voice** |
| Studio voice never starts | No gesture yet, the model download failed, or the browser blocks WASM | Click once inside the studio, check the network to `huggingface.co`, then reload. The status line names the fallback if it switched engines |
| Voice sounds rushed at the end of words | Long chunks or a fast engine | Keep the language baseline, lower **Speech pace**, or use **Test voice** to compare voices |
| Story text looks cropped or too small | The card is wider/narrower than the headline needs | Open **Arrange on stage**, choose **Story card** in the target picker, drag a corner to change its width (text reflows), then **Done**. **Reset placement** clears the offsets. |
| Voice works locally, not in OBS | OBS Browser source (CEF) throttles audio/WASM, or system TTS is not captured | Capture a real browser window and add Desktop Audio / Audio Output Capture (monitor sink) |
| Black 3D canvas | WebGL unavailable in headless Chromium | Add `--enable-unsafe-swiftshader --use-angle=swiftshader` |
| Stream connects then drops | Bitrate too high or CPU overloaded | Lower `BITRATE`, `FPS`, or `RES` |
| Anchor walks off-centre | A walk action is running | Wait for it to finish, or press an action button such as **Present** |
| Lower-third looks close to the presenter | Very narrow preview or a custom overlay in the lower-left safe area | Use a 16:9 window and `shot=wide`; keep custom graphics out of the lower-left |
| Story card grows too tall | A long headline is shown in full inside a compact card | Use `cardSize=wide` or raise the card with `cardLevel=high`; shorten the source headline if it still reaches the top third |
| Presenter head is cropped | `modelSize=large` in the `close` shot | Use `medium`, switch to `shot=wide`, or lower the model with `modelLevel=low` |
| Ticker looks empty | Old cached CSS, or reduced motion used to disable the animation | Hard-refresh the page. The current ticker starts visible and still runs slowly under reduced motion. |
| Breaking banner or sponsor card stays blank | The feature is on but its text fields are empty | Fill **Headline**/**Summary** or **Sponsor text** in the panel, or untick the feature |
| Override banner is silent | The model is still downloading, the broadcast is paused, or a device-voice channel has no installed voice | Wait for the progress line, press Play, and test the voice in **Voice**; the override reads when the channel is live |
| Desk media does not show | The **Image screen** layer is off, the file was cleared, or a remote URL is not `https:` | Enable **Image screen**, re-attach the file, and use an `https:` URL on a static host (the local CSP also allows `blob:` uploads) |
| Enlarged video is silent | **Full screen + audio** is off, or the browser blocked audible autoplay | Tick the per-topic checkbox; if the browser still blocks sound, the video plays muted and its native controls stay visible for unmuting |
| Photo or video keeps playing/reappearing | An old tab is still open on the same desk | Close other studio tabs; the desk is browser-local and each tab owns its own presentation timer |
| Music does not duck | Music ducking is off, or `duckVolume` is close to `1` | Tick **Music ducking** and lower `duckVolume` (for example `0.18`) |
| Sponsor slot never appears | Auto-advance is off, or fewer than `sponsorEvery` stories have finished | Enable auto-advance, lower **Every N stories**, or use **Show sponsor** to preview |
| Photo mode shows a gradient | The current article has no usable image, or `images=0` | Use a story with a publisher photo and keep `images` on; the gradient is the safe fallback |
| Stream key exposed | Key pasted into a public URL or repo | Rotate the key in YouTube Studio immediately |

---

## 7. What to check before going live

1. Open the studio URL in the exact browser you will stream from.
2. Confirm the clock, LIVE bug, lower-third, wall screen and ticker are visible; the ticker must show text and scroll, and the subtitle must appear while the anchor is speaking.
3. Confirm the lower-third and wall screen do not cover the presenter in the wide shot, the photo is on the screen rather than in the lower-third, and the full photo is visible without cropping.
4. Let it read several stories so you see the wall screen update, the subtitles change with each spoken chunk, and the transition poses move through the rotation. Move the mouse and confirm the operator panel does **not** appear; click the studio and confirm it does.
5. If you enabled optional features, open the **Studio** tab's **Features** group and verify each one: switch the channel in **Broadcast**, check the voice in **Voice & audio**, open **Override desk** and put one image and one video topic on air to check the wall media, the enlarged moment, and the automatic return to the rundown, duck the music during a story, check the brand/watermark, reorder one rundown item, preview the sponsor and offline cards, and try the selected template, subtitle style, and look. Disable anything the show does not need before capturing.
6. With `stream=1`, confirm the cursor and status line stay hidden and a stage click does not open the panel; press `C` to confirm the panel still opens.
7. Record 30 seconds with `OUTPUT=/tmp/test.mp4 ./tools/stream.sh`.
8. Play the file: picture sharp, voice audible, no cursor or control panel.
9. Only then add the stream key and start the public stream.
