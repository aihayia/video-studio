"""Render staged Manim source from stdin and return a video on stdout."""

import argparse
from fractions import Fraction
import json
from pathlib import Path
from shutil import copyfileobj, copytree
import subprocess
import sys
from tempfile import TemporaryDirectory

from src.engines.contracts import RenderJob
from src.engines.registry import resolve_engine


def transparent_preview(artifact, output, frames):
    fps = 15
    if round(artifact.duration * fps) > frames:
        sys.exit('Manim animation exceeds the scene duration. Shorten it or increase the scene estimate.')
    subprocess.run(
        ['ffmpeg', '-v', 'error', '-xerror', '-i', str(artifact.path), '-filter_threads', '1',
         '-vf', f'tpad=stop_mode=clone:stop={frames},format=yuva420p',
         '-map', '0:v:0', '-frames:v', str(frames), '-an', '-c:v', 'libvpx-vp9',
         '-threads', '2', '-auto-alt-ref', '0', '-crf', '22', '-b:v', '0', str(output)],
        check=True,
    )
    probe = subprocess.check_output(
        ['ffprobe', '-v', 'error', '-count_packets', '-select_streams', 'v:0',
         '-show_entries', 'stream=width,height,avg_frame_rate,nb_read_packets:stream_tags=alpha_mode',
         '-of', 'json', str(output)],
    )
    [stream] = json.loads(probe)['streams']
    if (stream['width'], stream['height'], stream['avg_frame_rate'],
        int(stream['nb_read_packets']), stream.get('tags', {}).get('alpha_mode')) != (360, 640, '15/1', frames, '1'):
        sys.exit('Manim did not produce the expected portrait frames with alpha.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--draft-frames', type=int, metavar='1..9000')
    frames = parser.parse_args().draft_frames
    if frames is not None and not 1 <= frames <= 9000:
        parser.error('--draft-frames must be in 1..9000')
    with TemporaryDirectory() as directory:
        workspace = Path(directory)
        copytree('configs', workspace / 'configs')
        source = workspace / ('draft_scene.py' if frames else 'fixtures/database-index/hook.py')
        source.parent.mkdir(parents=True, exist_ok=True)
        source.write_bytes(sys.stdin.buffer.read(128 * 1024))
        adapter = resolve_engine('manim')
        result = adapter.render(RenderJob(
            source, 'DraftScene' if frames else 'Hook',
            'draft_portrait' if frames else 'production_portrait',
            workspace / 'output', transparent=bool(frames),
        ))
        if result.diagnostics:
            sys.exit(result.diagnostics[-4000:])
        if frames:
            output = workspace / 'manim.webm'
            transparent_preview(result.artifact, output, frames)
            with output.open('rb') as video:
                copyfileobj(video, sys.stdout.buffer)
            return
        if result.artifact.duration != Fraction(5):
            sys.exit('The Hook must render exactly 5 seconds.')
        subprocess.run(
            ['ffmpeg', '-v', 'error', '-xerror', '-i', str(result.artifact.path),
             '-map', '0:v:0', '-f', 'null', '-'],
            check=True,
        )
        with result.artifact.path.open('rb') as video:
            copyfileobj(video, sys.stdout.buffer)


if __name__ == '__main__':
    main()
