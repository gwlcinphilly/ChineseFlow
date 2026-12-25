# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

ChineseFlow — an interactive Chinese-learning web app (character learning 识字, word learning 词语, article reading with speech recognition/synthesis, quizzes, per-user progress tracking). Backend: Python FastAPI. Frontend: React 19 + TypeScript + Vite + Tailwind.

## Commands

### Local development
```bash
./start.sh              # starts backend + frontend in separate terminal windows
./start-backend.sh      # backend only  -> http://localhost:8000
./start-frontend.sh     # frontend only -> http://localhost:5173
```
Manual equivalent:
```bash
cd backend && pip install -r requirements.txt && python main.py
cd frontend && npm install && npm run dev
```

### Frontend (`frontend/`)
```bash
npm run dev        # vite dev server
npm run build      # tsc -b && vite build
npm run lint       # eslint .
npm run preview    # preview production build
```
There is no test script/framework configured for either frontend or backend — don't assume Jest/Vitest/pytest exist.

### Deployment (mirror server, production)
```bash
./deploy.sh              # full stack deploy (backend + frontend + tts) to mirror
./deploy.sh frontend-only # frontend only, faster
./deploy.sh status        # container/health status
./deploy.sh logs           # backend logs
./deploy.sh logs-web       # frontend logs
./deploy.sh logs-tts       # MeloTTS logs
./deploy.sh restart
```
Production runs as Docker containers `chineseflow-api` (port 8090), `chineseflow-web` (port 8082), and `chineseflow-tts` (internal-only, no host port) on host `mirror`, directory `/q/Docker/chineseflow`. See `DEPLOY_MIRROR.md`.

Other deploy targets (Render, Vercel+Render, Fly.io) exist but mirror is the primary one in active use — see `BACKEND_DEPLOY.md`, `BACKEND_DEPLOY_COMPARISON.md`, `DEPLOY.md`.

## Architecture

### Backend (`backend/`)
- `main.py` — single FastAPI app with all routes (characters, words, users, AI generation, settings). Pydantic models are defined inline above their route groups rather than in a separate schemas module.
- `db_manager.py` — `get_db_type()` always returns `postgresql` (SQLite code paths still exist but are legacy/unreachable through normal app flow — see `migrate_to_postgres.py`). `get_postgres_url()` reads `DATABASE_URL` env var, falling back to `backend/data/settings.json`'s `database.postgresql_url`; raises `RuntimeError` if neither is set (no hardcoded default — see Credentials below). `get_db()` connects with `connect_timeout=10` (a stalled connection must fail fast, not hang — it previously froze the whole app for ~10 minutes since routes are `async def` but this call is blocking) and falls back to `get_fallback_postgres_url()` (`NEON_DATABASE_URL` env var, only set on mirror) if the primary connection raises `psycopg2.OperationalError`. Provides `PostgresConnectionWrapper`/`PostgresCursorWrapper` so the rest of the code can use sqlite3-style `?` placeholders (translated to `%s` for Postgres).
- `database.py` — all data-access functions (characters, words, users, per-user progress, reading history, articles/sentences, learning stats). Local dev and Render point at Neon directly; mirror points at a local Postgres with Neon as fallback (see Database section below) — SQLite is a legacy/emergency-only fallback (see `DATABASE.md`).
- `ai_service.py` — pluggable AI provider layer for content generation (儿歌/字源/名句 for characters, article translation) and image generation. Providers implemented: Kimi/Moonshot, OpenRouter, OpenAI (DALL-E 3), SiliconFlow, MiniMax, plus free Pollinations.ai image generation. Each provider has its own `_call_<provider>` / `generate_<provider>_image` function; provider choice comes from settings, not env vars. As of 2026-07-12 the Settings UI only exposes MiniMax — the other four providers' code paths are untouched and still work if `settings.json`'s `provider` is set to one of them directly, but there's no in-app way to pick them anymore. `_strip_thinking_block()` strips `<think>...</think>` reasoning-model output (MiniMax-M2 always emits this, even with `thinking: disabled`) before JSON parsing.
- `settings_manager.py` — reads/writes `backend/data/settings.json` (AI provider + API key + database config).
- `image_generator.py` — character illustration generation/storage; generated files are saved under `frontend/public/images/characters/` with timestamp-based filenames (so re-generating a character doesn't destroy the old image).
- `file_storage.py` — generic storage for user-uploaded/recorded media (audio recordings, uploaded pictures) plus generated TTS audio. Files are saved to disk in their original format under `backend/data/uploads/{audio,images,tts}/` — **never as database blobs**; only the returned `/media/...` URL path should be stored in Postgres. Served via a `StaticFiles` mount at `/media` in `main.py`. User-upload filenames are timestamp-prefixed (never overwrite); no upload endpoints wired up yet as of 2026-07-06 — this is the storage/serving primitive, endpoints come with the specific feature that needs them.
- `tts_service.py` — server-side text-to-speech, an alternative to the frontend's browser-only Web Speech API (`useSpeechSynthesis.ts`). Dispatches on a `tts.engine` setting (`browser` | `edge-tts` | `melotts`): `edge-tts` calls the free, keyless `edge-tts` package (Microsoft's neural voices) in-process; `melotts` calls the separate `chineseflow-tts` container (self-hosted MeloTTS Chinese model — see Deployment below) over HTTP via `MELOTTS_SERVICE_URL`. Output is cached under `file_storage.py`'s `TTS_DIR`, keyed by a content hash of `(engine, voice, text)` rather than a timestamp — unlike uploads, the same input always produces the same audio, so repeat sentence reads hit the cache instead of re-synthesizing. `browser` needs no backend call at all; the frontend's `useSpeech.ts` hook picks between `window.speechSynthesis` and fetching from `POST /api/tts/speak` based on this same setting.
- `migrate_to_postgres.py` — one-off SQLite → Neon Postgres migration script.

### Frontend (`frontend/src/`)
- `App.tsx` — tab-based shell (character learning / word learning / article reader / progress).
- `contexts/UserContext.tsx` — global current-user state (multi-user support): loads users, tracks `currentUser`, exposes `switchUser`/`createUser`. Components read progress/learning state scoped to `currentUser.id`.
- `components/UserSelector.tsx` — header dropdown to switch or create users, backed by `UserContext`.
- `components/CharacterLearning.tsx`, `WordLearning.tsx` — CRUD + AI-generation UI for characters/words, keyed by user progress.
- `components/ArticleReader.tsx` — reading practice using the Web Speech API for recognition, and the `useSpeech` hook (browser / Edge TTS / MeloTTS, selectable in Settings) for synthesis; pinyin/translation toggles.
- `hooks/useSpeech.ts` — wraps `useSpeechSynthesis.ts` (kept as-is, still the `browser` engine's implementation) behind the same `speak/stop/pause/resume` shape, adding two server-rendered engines that fetch an audio clip from `POST /api/tts/speak` and play it via a plain `Audio` element. Word-boundary highlighting is exact for the browser engine (native `onboundary` events) but only estimated by playback-time fraction for the two audio-based engines — there's no equivalent event stream for a static file.
- `components/ProgressTracker.tsx` — per-user stats/history (recently expanded significantly alongside the multi-user feature).
- `components/WordTooltip.tsx` — inline word definition popovers.
- `components/Settings.tsx` — AI provider config (MiniMax-only as of 2026-07-12; the Kimi/OpenRouter/OpenAI/SiliconFlow picker buttons, model lists, and per-provider "how to get a key" instructions were removed to declutter the page — `AISettings.provider` in this file and in `types.ts` is now typed as the literal `'minimax'`), its own separate user-management tab (add/edit/switch/delete users via direct `fetch` calls, not `UserContext`), and AI prompt reference. Be careful with JSX comments in this file (`{/* ... */}`) — a malformed one previously swallowed a whole conditional tab block silently.
- `api.ts` — single API client; base URL falls back to `http://localhost:8000/api` if `VITE_API_URL` isn't set. As of 2026-07-06, `frontend/.env.development` sets `VITE_API_URL=http://mirror:8090/api` so local dev (`npm run dev`) talks directly to the mirror-hosted production backend by default — no local backend needed for day-to-day frontend work, but also no isolated local dataset (reads/writes mirror's data). `deploy.sh` still passes `VITE_API_URL` inline for production builds (see `frontend/.env.example`).
- `types.ts` — shared TypeScript interfaces mirroring the backend Pydantic models.

### Database
Local dev and Render connect directly to **Neon PostgreSQL**. The mirror-hosted production deployment connects to a **local Postgres instead** (mirror's existing `door-db` container, shared with mirror's other apps, using a dedicated `chineseflow` database/user) and only falls back to Neon if that local connection fails (`db_manager.py`'s `get_db()`/`get_fallback_postgres_url()`) — this replaced the earlier single-shared-Neon-everywhere design after a hung, timeout-less `psycopg2.connect()` froze the whole app for ~10 minutes. Local Postgres and Neon are **not** kept in sync automatically past the initial one-time data copy — that's a known, deliberately deferred gap. Full details in `DATABASE.md`.

### Text-to-Speech
Three reading engines, selectable in Settings (`tts.engine` in `backend/data/settings.json`, default `browser`): the original browser Web Speech API (no backend involved), Edge TTS (free, keyless, calls Microsoft's endpoint directly from `chineseflow-api` — lightweight enough to live in the main backend), and MeloTTS (self-hosted, open-source Chinese model). MeloTTS runs as its own container, `chineseflow-tts` (`tts-service/`, a small FastAPI wrapper around the `melo` package), rather than inside `chineseflow-api` — it pulls in torch plus a model checkpoint, and `deploy.sh` rebuilds the backend image with `--no-cache` on every deploy, so bundling it there would turn every unrelated backend fix into a multi-GB rebuild. `chineseflow-api` reaches it over the internal Docker network at `MELOTTS_SERVICE_URL` (default `http://chineseflow-tts:8000`); it has no host port mapping. MeloTTS's PyPI release (`melotts` 0.1.1) is broken (missing `requirements.txt` in the sdist, and its old checkpoint-hosting S3 bucket now 403s) — `tts-service/requirements.txt` installs straight from the GitHub repo instead, which fetches the current Chinese checkpoint from Hugging Face (`myshell-ai/MeloTTS-Chinese`) on first startup; that download is cached in a mounted volume (`tts-service/cache`) so container restarts don't repeat it. Local dev has no MeloTTS story — that engine is mirror-only; Edge TTS and the browser engine both work locally.

### Credentials
The Neon `DATABASE_URL` (and any other real secrets) must live only in a repo-root `.env` (gitignored, never committed — see `.env.example` for the format). `start-backend.sh`, `start-backend.bat`, `start-background.sh`, `deploy.sh`, and `docker-compose.yml` all read `DATABASE_URL` from this `.env` (or an already-exported shell env var) and fail loudly if it's missing — none of them hardcode a fallback connection string anymore. `deploy.sh` additionally requires `MIRROR_DATABASE_URL` (the local mirror `door-db` connection string, used as the mirror container's primary `DATABASE_URL`, with the Neon URL passed through as `NEON_DATABASE_URL` fallback). `backend/data/settings.json` (gitignored) can also carry a `database.postgresql_url` as a secondary source, and holds the live AI provider API key — never commit it.

A real Neon password was previously hardcoded across several files and pushed to this public repo; history was rewritten with `git-filter-repo` (replacing the leaked password) and force-pushed. The owner chose not to rotate the Neon password itself. If you add a new script or doc that needs the DB URL, source it from `.env` — don't reintroduce a literal connection string.

**Mirror's `settings.json` can silently drift from local dev's.** `deploy.sh` excludes `data/*.json` from its rsync and the file lives in a bind-mounted volume (`./backend/data:/app/data`), so it's meant to survive redeploys — but on 2026-07-12 mirror's copy was found reverted to the old pre-MiniMax defaults (`provider: kimi`, empty `apiKey`, no `tts` key at all), meaning the running `chineseflow-api` container was serving a build from before the MiniMax-default/TTS work in this repo landed there. Don't assume `GET http://mirror:8090/api/settings` matches local `backend/data/settings.json` — check both when the Settings page misbehaves in a way the frontend code doesn't explain.

## Key docs already in the repo
- `README.md` — user-facing quick start and feature tour.
- `DATABASE.md` — Neon Postgres config, schema, SQLite fallback, troubleshooting.
- `DEPLOY_MIRROR.md` — mirror server deployment (primary production target).
- `DEPLOY.md`, `BACKEND_DEPLOY.md`, `BACKEND_DEPLOY_COMPARISON.md` — alternate cloud deploy options (Render, Vercel, Fly.io).
- `DATABASE_MIGRATION.md` — SQLite → Postgres migration notes.
- `CUSTOMIZATION.md` — how to add articles/customize theme/speech settings.
- `TTS_OPTIONS.md` — the three Chinese reading engines (browser / Edge TTS / MeloTTS), how to switch between them, caching, and MeloTTS deployment.
