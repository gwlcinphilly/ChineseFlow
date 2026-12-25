# Chinese Text-to-Speech Options

ChineseFlow can read Chinese text aloud (article "播放全部"/"播放此句" buttons) using
one of three engines. Pick one in **Settings → 朗读引擎** — the choice is saved per
deployment (in `backend/data/settings.json`) and applies to every user of that
backend, not per-browser.

## The three engines

| Engine | Where it runs | Cost | Setup | Voice quality |
|--------|--------------|------|-------|----------------|
| 浏览器默认 (Browser default) | Your browser, via the Web Speech API | Free | None — default | Depends entirely on your OS/browser's installed Mandarin voice. Can be quite robotic (e.g. some Linux/Chrome combos), or decent (macOS Safari, Windows Edge). |
| Edge TTS | ChineseFlow's backend, calls Microsoft's free neural voice endpoint | Free, no account/API key | None — works as soon as the backend has outbound internet access | Neural quality, consistently good — same voices as Edge browser's built-in "Read Aloud" feature (Xiaoxiao, Yunxi, Xiaoyi, etc.) |
| MeloTTS 本地 (self-hosted) | A dedicated container (`chineseflow-tts`) next to the backend | Free, fully offline after the model downloads once | Requires deploying the `chineseflow-tts` container (see below) | Good open-source neural quality; single Chinese voice |

If you're not sure which to pick: **Edge TTS** is the best default upgrade over the
browser — free, no setup beyond what's already deployed, and noticeably better
pronunciation than most browsers' built-in voices. Use **MeloTTS** only if you
specifically want zero dependency on Microsoft's endpoint (e.g. offline, air-gapped,
or reliability concerns about an unofficial API).

## How switching works

Go to **Settings → 朗读引擎** and pick an engine:

- **浏览器默认** — no further options. Reading happens entirely in your browser tab;
  the backend is never called.
- **Edge TTS** — pick one of a few known-good Mandarin voices from the dropdown
  (晓晓/女声, 云希/男声, 晓伊/女声). Every "play" request goes to the backend, which
  fetches audio from Microsoft's endpoint (or serves a cached copy — see Caching
  below) and streams it back to your browser.
- **MeloTTS 本地** — no voice choice (the model currently ships one Chinese voice).
  Requires the `chineseflow-tts` container to be running (see Deploying MeloTTS,
  below) — if it isn't reachable, playback will fail with an error instead of
  silently falling back to another engine.

Settings save immediately to the backend and take effect for the next "play"
click — no restart needed.

## Caching

Both server-side engines cache generated audio on disk
(`backend/data/uploads/tts/`), keyed by a hash of the exact text + voice + engine.
Reading the same sentence again — even by a different user, or after switching back
and forth between sentences — reuses the cached file instead of re-synthesizing, so
repeated playback of the same article is fast and doesn't re-hit Microsoft's
endpoint or the MeloTTS container each time. There's currently no automatic
cleanup of this cache; it grows slowly over time (a few KB–tens of KB per unique
sentence/voice/engine combination read at least once).

## Word highlighting differences

The browser engine highlights the word currently being spoken using the Web Speech
API's native word-boundary events — this is exact. Edge TTS and MeloTTS produce a
pre-rendered audio clip with no equivalent event stream, so their highlighting is an
**estimate**: the highlighted position advances proportionally to elapsed playback
time versus the clip's total duration. It tracks along reasonably well but isn't
guaranteed to land exactly on the word being spoken at every instant.

## Deploying MeloTTS

MeloTTS is not available for local (`npm run dev` / `python main.py`) development —
it only runs as part of the mirror deployment, as its own container:

- Source: `tts-service/` in this repo (a small FastAPI wrapper around the
  open-source `MeloTTS` package).
- Deployed automatically by `./deploy.sh` (no separate step) as the
  `chineseflow-tts` container, reachable by the main backend at
  `http://chineseflow-tts:8000` — it has no host-exposed port, so it's not
  reachable directly from outside mirror.
- On first startup it downloads its model checkpoint from Hugging Face
  (`myshell-ai/MeloTTS-Chinese`) — this needs mirror to have outbound internet
  access, and can take a while the very first time. The downloaded model is
  cached in a mounted volume (`tts-service/cache`) so subsequent container
  restarts don't repeat the download.
- Check its health: `./deploy.sh logs-tts` or
  `ssh alu@mirror docker logs chineseflow-tts`.

See `DEPLOY_MIRROR.md` for the full mirror deployment picture and
`CLAUDE.md`'s "Text-to-Speech" section for the backend implementation details
(`backend/tts_service.py`, the `/api/tts/speak` endpoint, and why MeloTTS is a
separate container rather than bundled into the main API image).

## Related docs

- `CUSTOMIZATION.md` — adjusting speech rate and other per-hook tweaks for the
  browser engine specifically.
- `DEPLOY_MIRROR.md` — full mirror deployment reference, including the
  `chineseflow-tts` container.
- `CLAUDE.md` — architecture reference, including the `tts_service.py` module
  and the reasoning behind MeloTTS's container split.
