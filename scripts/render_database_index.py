"""Render the Database Index portrait animatic with local scratch narration."""

import argparse
from fractions import Fraction
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import wave

from src.engines.contracts import RenderJob
from src.engines.registry import resolve_engine


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / '.local-render/database-index'
SOURCE = ROOT / 'fixtures/database-index/native.py'
DURATION = 90
DRAFT_PROFILE = 'draft_portrait'
PRODUCTION_PROFILE = 'production_portrait'


def pilot_filename(kind, profile):
    suffix = '-1080p-review' if profile == PRODUCTION_PROFILE else ''
    return f'database-index-{kind}{suffix}.mp4'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--ffmpeg', default='ffmpeg')
    parser.add_argument('--ffprobe', default='ffprobe')
    parser.add_argument('--profile', choices=(DRAFT_PROFILE, PRODUCTION_PROFILE), default=DRAFT_PROFILE)
    options = parser.parse_args()

    narration = OUTPUT / 'narration-scratch.wav'
    with wave.open(str(narration)) as audio:
        if (audio.getnchannels(), audio.getframerate(), audio.getnframes()) != (1, 48000, 48000 * DURATION):
            raise ValueError('Scratch narration must be 90 seconds of 48 kHz mono audio')

    adapter = resolve_engine('manim', ffprobe=options.ffprobe)
    with TemporaryDirectory(prefix='animatic-', dir=OUTPUT) as directory:
        staging = Path(directory)
        result = adapter.render(RenderJob(SOURCE, 'DatabaseIndex', options.profile, staging))
        if result.artifact is None:
            raise RuntimeError(result.diagnostics)
        if result.artifact.duration != DURATION:
            raise ValueError(f'Expected {DURATION}s picture, got {result.artifact.duration}s')

        preview = staging / pilot_filename('animatic', options.profile)
        subprocess.run(
            [options.ffmpeg, '-v', 'error', '-i', str(result.artifact.path), '-i', str(narration),
             '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '96k',
             '-movflags', '+faststart', str(preview)],
            check=True,
        )
        probe = subprocess.check_output(
            [options.ffprobe, '-v', 'error', '-show_streams', '-of', 'json', str(preview)]
        )
        video, audio = json.loads(probe)['streams']
        if (video['codec_type'], audio['codec_type']) != ('video', 'audio'):
            raise ValueError('The animatic must contain one video stream and one audio stream')
        if any(Fraction(stream['duration']) != DURATION or Fraction(stream['start_time']) != 0
               for stream in (video, audio)):
            raise ValueError('The picture and narration must both span 0–90 seconds')
        destination = OUTPUT / preview.name
        preview.replace(destination)
        print(destination)


if __name__ == '__main__':
    main()
