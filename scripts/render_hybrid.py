"""Render and verify the 12-second PH01 fixture from the repository root."""

import argparse
import hashlib
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from time import perf_counter
import tomllib

import av
import numpy as np

from src.engines.contracts import RenderJob
from src.engines.registry import resolve_engine


ROOT = Path(__file__).resolve().parents[1]
FIXTURE = ROOT / 'fixtures/hybrid'
THEME = ROOT / 'configs/themes/default.json'
PROFILE_CONFIG = ROOT / 'configs/render_profiles/defaults.toml'
PROFILE_ID = 'draft_portrait'
FRAME_COUNT = 180


def run(*arguments):
    subprocess.run(arguments, check=True, cwd=ROOT)


def native_frames(work, adapter, ffmpeg):
    digest = hashlib.sha256()
    digest.update(adapter.capabilities().version.encode())
    for path in (FIXTURE / 'native.py', THEME, PROFILE_CONFIG, ROOT / 'configs/engine_registry.toml',
                 ROOT / 'src/engines/manim/adapter.py'):
        digest.update(hashlib.sha256(path.read_bytes()).digest())
    cache = work / 'native' / digest.hexdigest()
    cache.parent.mkdir(parents=True, exist_ok=True)
    paths = [cache / f'native-{index:04}.png' for index in range(FRAME_COUNT)]
    movie = cache / 'HybridNative.mov'
    if movie.is_file() and all(path.is_file() for path in paths):
        return movie, paths, True

    with TemporaryDirectory(prefix='native-', dir=work) as temporary:
        staging = Path(temporary)
        result = adapter.render(RenderJob(FIXTURE / 'native.py', 'HybridNative', PROFILE_ID, staging, transparent=True))
        if result.artifact is None:
            raise RuntimeError(result.diagnostics)
        run(ffmpeg, '-v', 'error', '-i', result.artifact.path, '-pix_fmt', 'rgba', '-start_number', '0',
            staging / 'native-%04d.png')
        if len(list(staging.glob('native-*.png'))) != FRAME_COUNT:
            raise RuntimeError('Unexpected native frame count')
        staging.rename(cache)
    return movie, paths, False


def verify(output, movie, frames, samples, theme, profile):
    with av.open(str(movie)) as native:
        source = iter(native.decode(video=0))
        first = next(source).to_ndarray(format='rgba')
        second = next(source).to_ndarray(format='rgba')
    if first[50, 50, 3] != 0 or first[320, 202, 3] != 255 or np.array_equal(first, second):
        raise RuntimeError('Native artifact lacks expected alpha or motion')

    with av.open(str(output)) as export:
        stream = export.streams.video[0]
        if (stream.width, stream.height, stream.average_rate) != (profile['width'], profile['height'], profile['fps']):
            raise RuntimeError('Export does not match the portrait profile')
        errors = {}
        count = 0
        for count, frame in enumerate(export.decode(video=0), start=1):
            index = count - 1
            if index in samples:
                with av.open(str(frames / f'frame-{index:04}.png')) as capture:
                    expected = next(capture.decode(video=0)).to_ndarray(format='rgb24').astype(np.int16)
                actual = frame.to_ndarray(format='rgb24')
                errors[index] = round(float(np.abs(actual - expected).mean()), 4)
                if errors[index] > 3:
                    raise RuntimeError(f'Frame {index} exceeds the MP4 mean RGB error tolerance: {errors[index]}')
        if count != FRAME_COUNT:
            raise RuntimeError(f'Export has {count} frames, expected {FRAME_COUNT}')

    with av.open(str(frames / 'frame-0000.png')) as capture:
        first = next(capture.decode(video=0)).to_ndarray(format='rgb24')
    for x, y, token in [(50, 320, 'secondary'), (157, 320, 'primary'), (202, 320, 'highlight')]:
        expected = np.array(list(bytes.fromhex(theme[token][1:])))
        if np.max(np.abs(first[y, x] - expected)) > 2:
            raise RuntimeError(f'Unexpected layer order at ({x}, {y}) for {token}: {first[y, x]}')
    return errors


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for tool in ('chrome', 'ffmpeg', 'ffprobe'):
        parser.add_argument(f'--{tool}', required=True, type=lambda value: Path(value).resolve())
    tools = parser.parse_args()
    work = ROOT / '.local-render/hybrid'
    work.mkdir(parents=True, exist_ok=True)
    theme = json.loads(THEME.read_text(encoding='utf-8'))
    profile = tomllib.loads(PROFILE_CONFIG.read_text(encoding='utf-8'))[PROFILE_ID]
    adapter = resolve_engine('manim', ffprobe=str(tools.ffprobe))
    started = perf_counter()
    movie, frames, reused = native_frames(work, adapter, tools.ffmpeg)
    native_seconds = perf_counter() - started
    before = (movie.stat().st_mtime_ns, hashlib.sha256(movie.read_bytes()).hexdigest())

    with TemporaryDirectory(prefix='capture-', dir=work) as temporary:
        staging = Path(temporary)
        frame_dir = staging / 'frames'
        report_path = staging / 'browser.json'
        config = dict(profile, chrome=str(tools.chrome), theme=theme, frames=list(map(str, frames)),
                      live=str(FIXTURE / 'live.js'), page=str(FIXTURE / 'index.html'),
                      output=str(frame_dir), report=str(report_path))
        config_path = staging / 'config.json'
        config_path.write_text(json.dumps(config), encoding='utf-8')
        run('node', ROOT / 'scripts/capture-hybrid.mjs', config_path)
        report = json.loads(report_path.read_text(encoding='utf-8'))
        started = perf_counter()
        export = staging / 'hybrid.mp4'
        run(tools.ffmpeg, '-v', 'error', '-framerate', str(profile['fps']), '-i', frame_dir / 'frame-%04d.png',
            '-c:v', 'libx264', '-crf', '15', '-pix_fmt', 'yuv420p', export)
        report['encodeSeconds'] = perf_counter() - started
        report['meanRgbError'] = verify(export, movie, frame_dir, report['samples'], theme, profile)
        same_movie, _, cache_hit = native_frames(work, adapter, tools.ffmpeg)
        after = (same_movie.stat().st_mtime_ns, hashlib.sha256(same_movie.read_bytes()).hexdigest())
        if not cache_hit or before != after:
            raise RuntimeError('Composition-only edits did not reuse the native artifact')
        export.replace(work / 'hybrid.mp4')

    report.update(nativeSeconds=native_seconds, nativeCacheHit=reused, compositionEditsReusedNative=cache_hit)
    print(json.dumps(report, indent=2))


if __name__ == '__main__':
    main()
