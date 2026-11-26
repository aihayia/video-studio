"""Composite the Chromium caption layer over the local Database Index animatic."""

import argparse
import json
import math
from pathlib import Path
import re
from shutil import copyfile
import subprocess
from tempfile import TemporaryDirectory
import wave

import numpy as np

from scripts.render_database_index import DURATION, OUTPUT, ROOT


FIXTURE = ROOT / 'fixtures/database-index'
STORYBOARD = ROOT / 'docs/planning/tasks/ph02/storyboard/plan.md'
FPS = 15
WINDOWS_WORD_CLOCK = 16000


def pcm(path):
    with wave.open(str(path)) as wav:
        if (wav.getnchannels(), wav.getsampwidth()) != (1, 2):
            raise ValueError(f'Expected mono 16-bit PCM in {path}')
        return wav.getframerate(), np.frombuffer(wav.readframes(wav.getnframes()), dtype='<i2')


def load_cues():
    narration = json.loads((OUTPUT / 'narration-words.json').read_text(encoding='utf-8-sig'))
    storyboard = re.findall(r'^\| (0[1-6]) [^|]+\| (\d+)–(\d+) s \| ([^|]+) \|',
                            STORYBOARD.read_text(encoding='utf-8'), re.MULTILINE)
    phrase_rows = (FIXTURE / 'caption-phrases.txt').read_text(encoding='utf-8').splitlines()
    if not len(narration) == len(storyboard) == len(phrase_rows) == 6:
        raise ValueError('Caption timing expects six storyboard scenes')

    cues = []
    for measured, (scene, start, end, script), line in zip(narration, storyboard, phrase_rows):
        phrases = [phrase.strip() for phrase in line.split('|')]
        if measured['scene'] != scene or ' '.join(phrases) != script.strip() or measured['text'] != script.strip():
            raise ValueError(f'Caption text or timing differs from storyboard scene {scene}')
        rate, scratch = pcm(OUTPUT / f'scratch-{scene}.wav')
        timed_rate, timed = pcm(OUTPUT / f'timed-{scene}.wav')
        if (rate, len(scratch)) != (timed_rate, len(timed)) or not np.corrcoef(scratch, timed)[0, 1] > 0.999:
            raise ValueError(f'The timing read diverges from scratch scene {scene}')

        # On this Windows speech engine, progress reports use a 16 kHz clock for the 22.05 kHz WAV.
        word_times = {word['Offset']: word['Seconds'] * WINDOWS_WORD_CLOCK / rate for word in measured['words']}
        offset = 0
        starts = []
        for phrase in phrases:
            if offset not in word_times:
                raise ValueError(f'Missing timestamp for {phrase!r} in scene {scene}')
            starts.append(round(int(start) + word_times[offset], 3))
            offset += len(phrase) + 1
        ends = starts[1:] + [round(int(start) + len(scratch) / rate, 3)]
        for phrase, first, last in zip(phrases, starts, ends):
            if not int(start) <= first < last <= int(end):
                raise ValueError(f'Invalid caption interval in scene {scene}')
            cues.append(dict(text=phrase, start=first, end=last))
    return cues


def timestamp(seconds):
    minutes, milliseconds = divmod(round(seconds * 1000), 60_000)
    whole, remainder = divmod(milliseconds, 1000)
    return f'00:{minutes:02}:{whole:02}.{remainder:03}'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--chrome', required=True)
    parser.add_argument('--ffmpeg', default='ffmpeg')
    options = parser.parse_args()
    cues = load_cues()
    theme = json.loads((ROOT / 'configs/themes/default.json').read_text(encoding='utf-8'))
    with TemporaryDirectory(prefix='captions-', dir=OUTPUT) as directory:
        staging = Path(directory)
        manifest = staging / 'browser.json'
        manifest.write_text(json.dumps(dict(chrome=options.chrome, page=str(FIXTURE / 'captions.html'),
                                            images=str(staging), theme=theme, cues=cues)), encoding='utf-8')
        subprocess.run(['node', str(ROOT / 'scripts/capture-pilot-captions.mjs'), str(manifest)],
                       check=True, cwd=ROOT)
        overlays = [staging / 'blank.png'] * (DURATION * FPS)
        for index, cue in enumerate(cues):
            start_frame = math.ceil(cue['start'] * FPS)
            end_frame = math.ceil(cue['end'] * FPS)
            overlays[start_frame:end_frame] = [staging / f'{index}.png'] * (end_frame - start_frame)
        for index, overlay in enumerate(overlays):
            copyfile(overlay, staging / f'frame-{index:04}.png')

        export = staging / 'database-index-captioned.mp4'
        vtt = staging / 'database-index.vtt'
        subtitles = '\n\n'.join(f"{timestamp(cue['start'])} --> {timestamp(cue['end'])}\n{cue['text']}" for cue in cues)
        vtt.write_text(f'WEBVTT\n\n{subtitles}\n', encoding='utf-8')
        subprocess.run(
            [options.ffmpeg, '-v', 'error', '-i', str(OUTPUT / 'database-index-animatic.mp4'),
             '-framerate', str(FPS), '-i', str(staging / 'frame-%04d.png'),
             '-filter_complex', '[0:v][1:v]overlay', '-map', '0:a:0',
             '-c:v', 'libx264', '-crf', '15', '-pix_fmt', 'yuv420p', '-c:a', 'copy',
             '-movflags', '+faststart', str(export)],
            check=True,
        )
        export.replace(OUTPUT / export.name)
        vtt.replace(OUTPUT / vtt.name)
        print(f'Exported {len(cues)} captions over {DURATION * FPS} frames.')


if __name__ == '__main__':
    main()
