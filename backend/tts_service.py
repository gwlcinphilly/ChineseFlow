"""
Server-side text-to-speech generation, as an alternative to the browser's
built-in Web Speech API (see frontend/src/hooks/useSpeechSynthesis.ts).

Two engines are supported:
- edge-tts: free, keyless neural Mandarin voices via Microsoft's Edge TTS
  endpoint (unofficial but widely used). Runs in-process here since the
  edge-tts package is pure Python and lightweight.
- melotts: a self-hosted open-source Chinese TTS model, too heavy (torch +
  model checkpoint) to bundle into this API's Docker image, so it runs as
  its own container (see tts-service/) and is called over HTTP.

Output is cached on disk under file_storage.TTS_DIR, keyed by a content hash
of (engine, voice, text) rather than a timestamp (unlike file_storage.py's
uploads, which are non-deterministic user content) - since the same sentence
read with the same engine/voice always produces the same audio, repeat reads
become a cache hit instead of a re-synthesis. Like the uploads directory,
this cache has no expiry/cleanup; that's an accepted, deliberately deferred
gap for now.
"""
import hashlib
import os

import edge_tts
import requests

from file_storage import TTS_DIR

MELOTTS_SERVICE_URL = os.environ.get("MELOTTS_SERVICE_URL", "http://chineseflow-tts:8000")

# edge-tts produces mp3; the MeloTTS microservice produces wav (soundfile's default
# output format) - the cache file extension must match the actual bytes on disk so
# the /media StaticFiles mount serves the correct Content-Type.
_ENGINE_EXTENSIONS = {"edge-tts": "mp3", "melotts": "wav"}


def _cache_paths(text: str, engine: str, voice: str):
    key = hashlib.sha256(f"{engine}:{voice}:{text}".encode("utf-8")).hexdigest()
    filename = f"{key}.{_ENGINE_EXTENSIONS[engine]}"
    return TTS_DIR / filename, f"/media/tts/{filename}"


async def _synthesize_edge_tts(text: str, voice: str, out_path) -> None:
    communicate = edge_tts.Communicate(text, voice)
    await communicate.save(str(out_path))


def _synthesize_melotts(text: str, voice: str, out_path) -> None:
    response = requests.post(
        f"{MELOTTS_SERVICE_URL}/synthesize",
        json={"text": text, "voice": voice},
        timeout=30,
    )
    response.raise_for_status()
    out_path.write_bytes(response.content)


async def synthesize(text: str, engine: str, voice: str) -> str:
    """Generate (or reuse cached) audio for text and return its /media/tts/... URL."""
    if engine not in _ENGINE_EXTENSIONS:
        raise ValueError(f"Unknown TTS engine: {engine}")

    cache_path, cache_url = _cache_paths(text, engine, voice)
    if cache_path.exists():
        return cache_url

    if engine == "edge-tts":
        await _synthesize_edge_tts(text, voice, cache_path)
    else:
        _synthesize_melotts(text, voice, cache_path)

    return cache_url
