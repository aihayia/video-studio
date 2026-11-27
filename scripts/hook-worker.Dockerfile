FROM python:3.13-slim@sha256:7249d5587b78209a006dc4a3b5340678f84ea729239193aa559962cd8c1fce50

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential pkg-config libcairo2-dev libpango1.0-dev ffmpeg fonts-liberation \
    && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir manim==0.22.1

WORKDIR /worker
COPY configs configs
COPY src/engines src/engines
COPY scripts/hook-worker.py scripts/hook-worker.py
USER 65534:65534
ENTRYPOINT ["python", "-B", "-m", "scripts.hook-worker"]
