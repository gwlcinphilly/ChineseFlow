# Database Configuration

ChineseFlow uses **PostgreSQL**. Local dev connects directly to **Neon** (cloud). The
mirror-hosted production deployment connects to a **local Postgres instead** (the
`door-db` container mirror already runs for its other apps, with a dedicated
`chineseflow` database/user), and falls back to Neon only if that local connection
fails — see `db_manager.py`'s `get_db()` / `get_fallback_postgres_url()`.

## Database URL

Local dev and Render both use the same Neon PostgreSQL database:

```
postgresql://user:password@host/dbname?sslmode=require&channel_binding=require
```

The real connection string lives in a repo-root `.env` file (gitignored, never committed) — see `.env.example` for the format.

The mirror deployment additionally needs `MIRROR_DATABASE_URL` in `.env`, pointing at
the `chineseflow` database inside mirror's `door-db` Postgres container. `./deploy.sh`
sets the mirror container's `DATABASE_URL` to this local URL and `NEON_DATABASE_URL`
to the Neon URL above (fallback only, not used unless the local connection fails).

## Environments

### 1. Local Development

**Using start script:**
```bash
./start-backend.sh
```
The script automatically sets `DATABASE_URL` environment variable.

**Using Docker:**
```bash
docker-compose up
```

**Manual:**
```bash
cd backend
export DATABASE_URL="postgresql://user:password@host/dbname?sslmode=require&channel_binding=require"
python main.py
```

### 2. Mirror Server (Production)

Deployed automatically via `./deploy.sh`:
```bash
./deploy.sh
```

The deployment script sets `chineseflow-api`'s `DATABASE_URL` to `MIRROR_DATABASE_URL`
(local `door-db` Postgres, same host as the container) and `NEON_DATABASE_URL` to
`DATABASE_URL` (Neon, fallback only). The container joins mirror's existing
`door-network` so it can reach `door-db` by container name. If the local connection
fails (`psycopg2.OperationalError`), `get_db()` automatically retries against Neon.

**Services:**
- Frontend: http://mirror:8082
- Backend: http://mirror:8090
- Local DB: `door-db` container, database `chineseflow`, user `chineseflow_user`

**Note:** local Postgres and Neon are not kept in sync automatically after the initial
one-time data copy — this is a known gap, to be addressed separately.

### 3. Render (Cloud)

Set environment variable in Render Dashboard:
```
DATABASE_URL=postgresql://user:password@host/dbname?sslmode=require&channel_binding=require
```

## Legacy SQLite Support

The codebase still contains SQLite fallback code for emergency use only. To use SQLite:

1. Modify `db_manager.py`:
```python
def get_db_type() -> str:
    return 'sqlite'  # Force SQLite
```

2. Or set environment variable:
```bash
unset DATABASE_URL  # Remove PostgreSQL URL
```

**Note:** SQLite is not recommended as it doesn't support concurrent access well.

## Database Schema

### Tables

- **characters** - Character learning data
- **words** - Word definitions and translations  
- **users** - User accounts
- **character_progress** - Learning progress tracking
- **character_schedule** - Learning schedule
- **user_character_progress** - Per-user progress
- **articles**, **article_sentences** - reading practice content

### Media (audio/images) — kept out of the database

Uploaded/recorded media (mp3 recordings, uploaded pictures) is stored on disk under
`backend/data/uploads/{audio,images}/` in its original format (see `backend/file_storage.py`),
served at `/media/...` via a `StaticFiles` mount in `main.py`. **Never store these as
database blobs** — a table should only ever reference the `/media/...` URL path, not
the file bytes. This keeps Postgres rows small and lets files be served directly
without round-tripping through the app or the DB.

### Migration from SQLite

If you have data in local SQLite that needs to be migrated to Neon:

```bash
cd backend
python migrate_to_postgres.py --force
```

This will copy all data from SQLite to Neon PostgreSQL.

## Troubleshooting

### Connection Failed

1. Check if `DATABASE_URL` is set:
```bash
echo $DATABASE_URL
```

2. Verify Neon database is active:
- Login to https://neon.tech
- Check project status

3. Check SSL settings:
The URL must include `sslmode=require`

### Data Not Syncing

All environments share the same database, so data is automatically synced. If you don't see data:

1. Check which database is being used:
```bash
ssh alu@mirror "docker logs chineseflow-api | grep -i database"
```

2. Should show: `Database initialized (postgresql)`

3. If it shows `Database initialized (sqlite)`, redeploy:
```bash
./deploy.sh
```
