"""Assemble local Kokoro phrase clips on the 90-second pilot timeline."""

import argparse
import json
from pathlib import Path
import subprocess
import wave

import av
import numpy as np

from scripts.render_database_index import DURATION, OUTPUT, ROOT
from scripts.render_pilot_captions import load_cues


SAMPLE_RATE = 48_000
SILENCE_MARGIN = round(0.045 * SAMPLE_RATE)
SYNTHETIC = OUTPUT / 'synthetic'


def load_phrase(path):
    with av.open(str(path)) as source:
        resampler = av.AudioResampler(format='flt', layout='mono', rate=SAMPLE_RATE)
        chunks = [part.to_ndarray().flatten() for frame in source.decode(audio=0)
                  for part in resampler.resample(frame)]
        chunks.extend(part.to_ndarray().flatten() for part in resampler.resample(None))
    samples = np.concatenate(chunks)
    if not np.all(np.isfinite(samples)):
        raise ValueError(f'Invalid PCM samples: {path.name}')
    activity = np.flatnonzero(np.abs(samples) >= 0.002)
    if not len(activity):
        raise ValueError(f'No audible samples: {path.name}')
    first = max(0, activity[0] - SILENCE_MARGIN)
    last = activity[-1] + 1 + SILENCE_MARGIN
    return samples[first:last]


def fit_phrase(samples, slot, ffmpeg):
    target = slot - round(0.14 * SAMPLE_RATE)
    speed = max(0.85, len(samples) / target)
    adjusted = subprocess.run(
        [ffmpeg, '-v', 'error', '-f', 'f32le', '-ar', str(SAMPLE_RATE), '-ac', '1', '-i', 'pipe:0',
         '-af', f'atempo={speed:.6f}', '-f', 'f32le', 'pipe:1'],
        input=samples.astype('<f4', copy=False).tobytes(), stdout=subprocess.PIPE, check=True,
    )
    fitted = np.frombuffer(adjusted.stdout, dtype='<f4')
    if not 0 < len(fitted) <= slot or not np.all(np.isfinite(fitted)):
        raise ValueError(f'Unable to fit synthetic phrase in {slot / SAMPLE_RATE:.3f}s')
    return fitted, speed


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--fit-review', action='store_true')
    parser.add_argument('--ffmpeg', default='ffmpeg')
    options = parser.parse_args()
    phrases = json.loads((SYNTHETIC / 'phrases.json').read_text(encoding='utf-8'))
    timeline = json.loads((OUTPUT / 'narration-timing.json').read_text(encoding='utf-8'))
    script = (ROOT / 'fixtures/database-index/caption-phrases.txt').read_text(encoding='utf-8').splitlines()
    if not len(phrases) == len(timeline) == len(script) == 6:
        raise ValueError('Expected six pilot scenes')
    track = np.zeros(DURATION * SAMPLE_RATE, dtype=np.float32)
    cues = []
    review = load_cues() if options.fit_review else []
    for scene, clips, line in zip(timeline, phrases, script):
        if [clip['text'] for clip in clips] != [part.strip() for part in line.split('|')]:
            raise ValueError(f"Phrase text differs from the approved scene {scene['scene']}")
        start = scene['startSeconds'] * SAMPLE_RATE
        end = scene['endSeconds'] * SAMPLE_RATE
        head = start + round(0.11 * SAMPLE_RATE)
        for clip in clips:
            text = clip['text']
            samples = load_phrase(SYNTHETIC / clip['file'])
            cue = None
            if options.fit_review:
                cue = review[len(cues)]
                if cue['text'] != text:
                    raise ValueError(f'Review cue differs from synthetic phrase {text!r}')
                head = round(cue['start'] * SAMPLE_RATE)
                slot = round(cue['end'] * SAMPLE_RATE) - head
                samples, speed = fit_phrase(samples, slot, options.ffmpeg)
                cue = dict(cue, speechEnd=round((head + len(samples)) / SAMPLE_RATE, 3), tempo=round(speed, 3))
            tail = head + len(samples)
            if head < start or tail > end:
                raise ValueError(f"Scene {scene['scene']} exceeds its window by {(tail - end) / SAMPLE_RATE:.2f}s")
            track[head:tail] = samples
            cues.append(cue or dict(text=text, start=round(head / SAMPLE_RATE, 3), end=round(tail / SAMPLE_RATE, 3)))
            pause = 0.22 if text.endswith(('.', '?', '!')) else 0.10
            head = tail + round(pause * SAMPLE_RATE)
        print(f"Scene {scene['scene']}: last phrase ends at {tail / SAMPLE_RATE:.3f}s "
              f"({(end - tail) / SAMPLE_RATE:.3f}s before the cut)")

    peak = np.max(np.abs(track))
    pcm = np.rint(track * (0.85 / peak) * 32767).astype('<i2')
    suffix = '-synced' if options.fit_review else ''
    destination = OUTPUT / f'narration-synthetic{suffix}.wav'
    with wave.open(str(destination), 'wb') as output:
        output.setparams((1, 2, SAMPLE_RATE, len(pcm), 'NONE', 'not compressed'))
        output.writeframes(pcm.tobytes())
    (OUTPUT / f'synthetic-cues{suffix}.json').write_text(json.dumps(cues, indent=2) + '\n', encoding='utf-8')
    print(f'Wrote {len(cues)} timed phrases to {destination}')


if __name__ == '__main__':
    main()
