# Mirror Server Deployment Guide

Deploy ChineseFlow full stack (backend + frontend) to mirror server using Docker.

## 🚀 Quick Deploy

```bash
# Deploy full stack (backend + frontend)
./deploy.sh

# Check status
./deploy.sh status

# View backend logs
./deploy.sh logs

# View frontend logs
./deploy.sh logs-web

# View TTS (MeloTTS) logs
./deploy.sh logs-tts

# Restart all
./deploy.sh restart

# Deploy frontend only (faster)
./deploy.sh frontend-only
```

## 📋 Configuration

| Service | Value |
|---------|-------|
| Server | `mirror` |
| User | `alu` |
| **Backend** | `http://mirror:8090` |
| **Frontend** | `http://mirror:8082` |
| Directory | `/q/Docker/chineseflow` |
| Backend Container | `chineseflow-api` |
| Frontend Container | `chineseflow-web` |
| TTS Container | `chineseflow-tts` (MeloTTS, internal-only, no host port) |
| Database | Local `door-db` Postgres (Neon fallback) |

## 🌐 Service URLs

After deployment:
- **Frontend**: http://mirror:8082
- **Backend API**: http://mirror:8090
- **API Docs**: http://mirror:8090/docs

## 🔗 Database

Mirror connects to a **local Postgres** (the `door-db` container mirror already runs,
via a dedicated `chineseflow` database/user), falling back to Neon only if that local
connection fails. Local dev and Render still use Neon directly. No local SQLite
fallback. `./deploy.sh` requires both `DATABASE_URL` (Neon) and `MIRROR_DATABASE_URL`
(local) in `.env` — it sets the container's primary connection to the local URL and
passes the Neon URL through as its fallback.

See `DATABASE.md` for more details.

## 🔊 Text-to-Speech

Article reading supports three engines, selectable in Settings: browser default
(client-side, no backend involved), Edge TTS (free Microsoft neural voices, calls
out to Microsoft's endpoint, no separate container), and MeloTTS (self-hosted,
runs as its own `chineseflow-tts` container since it needs torch + a model
checkpoint - too heavy to bundle into the main API image). `chineseflow-api`
reaches it internally at `http://chineseflow-tts:8000`; it has no host port
mapping, so it's not reachable directly from outside mirror. Its Hugging Face
model cache is persisted at `tts-service/cache` on the host so restarts don't
re-download the checkpoint.

## 🐳 Docker Commands

```bash
# SSH to mirror
ssh alu@mirror

# View all containers
docker ps | grep chineseflow

# View backend logs
docker logs -f chineseflow-api

# View frontend logs
docker logs -f chineseflow-web

# View TTS (MeloTTS) logs
docker logs -f chineseflow-tts

# Restart backend
docker restart chineseflow-api

# Restart frontend
docker restart chineseflow-web

# Stop all
cd /q/Docker/chineseflow && docker-compose down

# View all logs
cd /q/Docker/chineseflow && docker-compose logs -f
```

## 📁 Deployment Structure

```
/q/Docker/chineseflow/
├── backend/
│   ├── Dockerfile
│   ├── *.py
│   └── data/
├── tts-service/
│   ├── Dockerfile
│   ├── main.py
│   └── cache/          # persisted Hugging Face model cache
├── frontend/
│   ├── Dockerfile
│   └── dist/
└── docker-compose.yml
```

## 📝 Deployment Process

1. **Backend**
   - Sync Python files to `/q/Docker/chineseflow/backend`
   - Build Docker image with Python 3.11
   - Start container on port 8090

2. **Frontend**
   - Build locally with `npm run build`
   - Sync dist files to `/q/Docker/chineseflow/frontend`
   - Build Docker image with Nginx
   - Start container on port 8082

3. **Nginx Proxy**
   - Frontend serves static files
   - API requests (`/api/*`) proxied to backend
   - Handles client-side routing

## 🛠️ Troubleshooting

### Container won't start
```bash
ssh alu@mirror
cd /q/Docker/chineseflow
docker-compose logs
```

### Database connection failed
- Check `door-db` container is healthy: `docker ps --filter name=door-db`
- Verify `DATABASE_URL`/`NEON_DATABASE_URL` in docker-compose.yml
- Check `chineseflow-api` logs for which one it's using: `docker logs chineseflow-api | grep -i "falling back"`

### Port already in use
```bash
ssh alu@mirror
sudo lsof -i :8090  # backend
sudo lsof -i :8082  # frontend
sudo kill -9 <PID>
```

### Frontend 404 errors
```bash
# Rebuild and redeploy frontend only
./deploy.sh frontend-only
```

### TTS not working (Edge TTS or MeloTTS)
```bash
# Edge TTS: check chineseflow-api can reach Microsoft's endpoint (needs outbound internet)
docker logs chineseflow-api | grep -i tts

# MeloTTS: check the dedicated container is healthy - first startup can take a while
# since it downloads the model checkpoint from Hugging Face
docker logs -f chineseflow-tts
docker ps --filter name=chineseflow-tts
```

## ✅ Deployment Status

Run `./deploy.sh status` to see:
- Container status
- Service URLs
- Health check results
- Recent logs
