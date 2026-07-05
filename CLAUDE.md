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
./deploy.sh              # full stack deploy (backend + frontend) to mirror
./deploy.sh frontend-only # frontend only, faster
./deploy.sh status        # container/health status
./deploy.sh logs           # backend logs
./deploy.sh logs-web       # frontend logs
./deploy.sh restart
```
Production runs as Docker containers `chineseflow-api` (port 8090) and `chineseflow-web` (port 8082) on host `mirror`, directory `/q/Docker/chineseflow`. See `DEPLOY_MIRROR.md`.

Other deploy targets (Render, Vercel+Render, Fly.io) exist but mirror is the primary one in active use — see `BACKEND_DEPLOY.md`, `BACKEND_DEPLOY_COMPARISON.md`, `DEPLOY.md`.

## Architecture

### Backend (`backend/`)
- `main.py` — single FastAPI app with all routes (characters, words, users, AI generation, settings). Pydantic models are defined inline above their route groups rather than in a separate schemas module.
- `db_manager.py` — `get_db_type()` always returns `postgresql` (SQLite code paths still exist but are legacy/unreachable through normal app flow — see `migrate_to_postgres.py`). `get_postgres_url()` reads `DATABASE_URL` env var, falling back to `backend/data/settings.json`'s `database.postgresql_url`; raises `RuntimeError` if neither is set (no hardcoded default — see Credentials below). Provides `get_db()`, `PostgresConnectionWrapper`/`PostgresCursorWrapper` so the rest of the code can use sqlite3-style `?` placeholders (translated to `%s` for Postgres).
- `database.py` — all data-access functions (characters, words, users, per-user progress, reading history, learning stats). Every environment (local, mirror, Render) is configured to point at the **same Neon PostgreSQL database** — there is intentionally no per-environment data isolation. SQLite is a legacy/emergency-only fallback (see `DATABASE.md`).
- `ai_service.py` — pluggable AI provider layer for content generation (儿歌/字源/名句 for characters) and image generation. Providers: Kimi/Moonshot, OpenRouter, OpenAI (DALL-E 3), SiliconFlow, plus free Pollinations.ai image generation. Each provider has its own `_call_<provider>` / `generate_<provider>_image` function; provider choice comes from settings, not env vars.
- `settings_manager.py` — reads/writes `backend/data/settings.json` (AI provider + API key + database config).
- `image_generator.py` — character illustration generation/storage; generated files are saved under `frontend/public/images/characters/` with timestamp-based filenames (so re-generating a character doesn't destroy the old image).
- `migrate_to_postgres.py` — one-off SQLite → Neon Postgres migration script.

### Frontend (`frontend/src/`)
- `App.tsx` — tab-based shell (character learning / word learning / article reader / progress).
- `contexts/UserContext.tsx` — global current-user state (multi-user support): loads users, tracks `currentUser`, exposes `switchUser`/`createUser`. Components read progress/learning state scoped to `currentUser.id`.
- `components/UserSelector.tsx` — header dropdown to switch or create users, backed by `UserContext`.
- `components/CharacterLearning.tsx`, `WordLearning.tsx` — CRUD + AI-generation UI for characters/words, keyed by user progress.
- `components/ArticleReader.tsx` — reading practice using the Web Speech API (recognition + synthesis), pinyin/translation toggles.
- `components/ProgressTracker.tsx` — per-user stats/history (recently expanded significantly alongside the multi-user feature).
- `components/WordTooltip.tsx` — inline word definition popovers.
- `components/Settings.tsx` — AI provider config, its own separate user-management tab (add/edit/switch/delete users via direct `fetch` calls, not `UserContext`), and AI prompt reference. Be careful with JSX comments in this file (`{/* ... */}`) — a malformed one previously swallowed a whole conditional tab block silently.
- `api.ts` — single API client; base URL is `http://localhost:8000/api` locally, overridden via `VITE_API_URL` in `.env.production` for deployed builds (see `frontend/.env.example`).
- `types.ts` — shared TypeScript interfaces mirroring the backend Pydantic models.

### Database
Neon PostgreSQL is the single shared database across local, mirror, and any cloud deployment — this is a deliberate choice for data consistency, not an oversight. Full details in `DATABASE.md`.

### Credentials
The Neon `DATABASE_URL` (and any other real secrets) must live only in a repo-root `.env` (gitignored, never committed — see `.env.example` for the format). `start-backend.sh`, `start-backend.bat`, `start-background.sh`, `deploy.sh`, and `docker-compose.yml` all read `DATABASE_URL` from this `.env` (or an already-exported shell env var) and fail loudly if it's missing — none of them hardcode a fallback connection string anymore. `backend/data/settings.json` (gitignored) can also carry a `database.postgresql_url` as a secondary source, and holds the live AI provider API key — never commit it.

A real Neon password was previously hardcoded across several files and pushed to this public repo; history was rewritten with `git-filter-repo` (replacing the leaked password) and force-pushed. The owner chose not to rotate the Neon password itself. If you add a new script or doc that needs the DB URL, source it from `.env` — don't reintroduce a literal connection string.

## Key docs already in the repo
- `README.md` — user-facing quick start and feature tour.
- `DATABASE.md` — Neon Postgres config, schema, SQLite fallback, troubleshooting.
- `DEPLOY_MIRROR.md` — mirror server deployment (primary production target).
- `DEPLOY.md`, `BACKEND_DEPLOY.md`, `BACKEND_DEPLOY_COMPARISON.md` — alternate cloud deploy options (Render, Vercel, Fly.io).
- `DATABASE_MIGRATION.md` — SQLite → Postgres migration notes.
- `CUSTOMIZATION.md` — how to add articles/customize theme/speech settings.
