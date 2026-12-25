"""
Generic file storage for user-uploaded/recorded media (audio, images).

Files are kept on disk in their original format under backend/data/uploads/ -
never as database blobs. Callers should only ever store the relative URL this
module returns in the database; large binary content stays out of Postgres.
"""
import re
from datetime import datetime
from pathlib import Path

DATA_DIR = Path(__file__).parent / "data"
UPLOADS_DIR = DATA_DIR / "uploads"
AUDIO_DIR = UPLOADS_DIR / "audio"
IMAGES_DIR = UPLOADS_DIR / "images"
TTS_DIR = UPLOADS_DIR / "tts"

for _dir in (AUDIO_DIR, IMAGES_DIR, TTS_DIR):
    _dir.mkdir(parents=True, exist_ok=True)

_UNSAFE_CHARS = re.compile(r'[^A-Za-z0-9._-]+')


def _timestamped_filename(original_filename: str) -> str:
    """Build a timestamp-prefixed, filesystem-safe filename, preserving the original extension.

    Timestamp prefix (not overwrite-in-place) matches the convention already used for
    AI-generated character images, so re-uploading never destroys a previous version.
    """
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S_%f")
    suffix = Path(original_filename).suffix.lower()
    stem = _UNSAFE_CHARS.sub('_', Path(original_filename).stem)[:60]
    return f"{timestamp}_{stem}{suffix}" if stem else f"{timestamp}{suffix}"


def save_audio_file(content: bytes, original_filename: str) -> str:
    """Save an audio recording (e.g. mp3/webm) to disk and return its public URL path."""
    filename = _timestamped_filename(original_filename)
    (AUDIO_DIR / filename).write_bytes(content)
    return f"/media/audio/{filename}"


def save_image_file(content: bytes, original_filename: str) -> str:
    """Save an uploaded image to disk and return its public URL path."""
    filename = _timestamped_filename(original_filename)
    (IMAGES_DIR / filename).write_bytes(content)
    return f"/media/images/{filename}"
