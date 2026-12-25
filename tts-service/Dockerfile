FROM python:3.11-slim

WORKDIR /app

# git: MeloTTS is installed straight from GitHub, not PyPI - the PyPI 0.1.1
# release ships a broken sdist (setup.py reads a requirements.txt that isn't
# packaged) and its checkpoint download URLs return 403. gcc/g++: build a few
# of MeloTTS's C-extension dependencies (e.g. mecab-python3).
RUN apt-get update && apt-get install -y \
    git \
    gcc \
    g++ \
    curl \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
RUN python -m unidic download

COPY main.py .

# Model checkpoints are downloaded from Hugging Face on first startup (see
# melo.api.TTS / melo.download_utils), not baked into the image - mount a
# volume at this path (see deploy.sh) so restarts don't re-download ~200MB+.
ENV HF_HOME=/app/cache/huggingface
RUN mkdir -p /app/cache

ENV PYTHONUNBUFFERED=1
EXPOSE 8000

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
