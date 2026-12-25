"""
Small FastAPI wrapper around MeloTTS (self-hosted Chinese neural TTS), run
as its own container (see ../deploy.sh) so the heavy torch + model checkpoint
dependency doesn't bloat the main chineseflow-api image/build.

Called internally by backend/tts_service.py over the Docker network.
"""
import os
import tempfile

from fastapi import FastAPI, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel

app = FastAPI(title="ChineseFlow TTS (MeloTTS)")

DEVICE = os.environ.get("MELOTTS_DEVICE", "auto")

# Loaded once at startup, not per-request - MeloTTS's model init (downloading
# and loading the checkpoint) is too slow to repeat on every call.
_model = None
_speaker_ids = None


@app.on_event("startup")
def load_model():
    global _model, _speaker_ids
    from melo.api import TTS

    _model = TTS(language="ZH", device=DEVICE)
    _speaker_ids = _model.hps.data.spk2id


class SynthesizeRequest(BaseModel):
    text: str
    voice: str = "ZH"


@app.get("/")
def health():
    return {"status": "ok", "model_loaded": _model is not None}


@app.post("/synthesize")
def synthesize(request: SynthesizeRequest):
    if _model is None:
        raise HTTPException(status_code=503, detail="Model still loading")

    # _speaker_ids is MeloTTS's own HParams type, not a plain dict - it has no .get()
    if request.voice not in _speaker_ids:
        raise HTTPException(status_code=400, detail=f"Unknown voice: {request.voice}")
    speaker_id = _speaker_ids[request.voice]

    with tempfile.NamedTemporaryFile(suffix=".wav") as tmp:
        _model.tts_to_file(request.text, speaker_id, output_path=tmp.name)
        tmp.seek(0)
        audio_bytes = tmp.read()

    return Response(content=audio_bytes, media_type="audio/wav")
