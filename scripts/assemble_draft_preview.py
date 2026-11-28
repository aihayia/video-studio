"""Assemble the rendered scenes from a storyboard draft into one picture preview."""

import argparse
from fractions import Fraction
import json
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import tomllib
from uuid import uuid4

from scripts.render_draft_scene import PORTRAIT_PROFILES, scene_artifact, validate_scene_id
from scripts.script_intake import load_storyboard
from scripts.webvtt import vtt_text
from src.engines.registry import CONFIGS


AUDIO_RATE = 48000


def run_media(arguments, label):
    try:
        result = subprocess.run(arguments, capture_output=True, encoding='utf-8', errors='replace')
    except FileNotFoundError as error:
        raise ValueError(f'{label}: executable is unavailable: {arguments[0]}') from error
    if result.returncode or result.stderr.strip():
        detail = result.stderr.strip() or f'tool exited with status {result.returncode}'
        raise ValueError(f'{label}: {detail}')
    return result.stdout


def count_frames(path, profile, ffprobe, label):
    if not path.is_file():
        raise ValueError(f'{label}: render is missing at {path}.')
    data = run_media([
        ffprobe, '-v', 'error', '-count_frames', '-select_streams', 'v:0',
        '-show_entries', 'stream=width,height,avg_frame_rate,nb_read_frames', '-of', 'json', path,
    ], label)
    try:
        stream, = json.loads(data)['streams']
        width, height, fps = stream['width'], stream['height'], Fraction(stream['avg_frame_rate'])
        frames = int(stream['nb_read_frames'])
    except (ValueError, KeyError, ZeroDivisionError) as error:
        raise ValueError(f'{label}: could not read video frames from {path}.') from error
    if (width, height, fps) != (profile['width'], profile['height'], profile['fps']):
        raise ValueError(f"{label}: expected {profile['width']}x{profile['height']} at {profile['fps']} fps.")
    if frames <= 0:
        raise ValueError(f'{label}: video has no frames.')
    return frames


def render_identity(path):
    info = path.stat()
    return info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns


def audio_stream(path, ffprobe, label, input_options=()):
    data = run_media([
        ffprobe, '-v', 'error', *input_options, '-select_streams', 'a',
        '-show_entries', 'stream=codec_name,sample_rate,channels,time_base,start_pts,duration_ts',
        '-of', 'json', path,
    ], label)
    try:
        stream, = json.loads(data)['streams']
        duration = Fraction(stream['time_base']) * int(stream['duration_ts'])
    except (ValueError, KeyError, ZeroDivisionError) as error:
        raise ValueError(f'{label}: could not read audio duration.') from error
    return stream, duration


def narration_filters(directory, scenes, fps, ffprobe, inputs, input_stats):
    filters = []
    for index, scene in enumerate(scenes):
        scene_id = scene['id']
        path = directory / f'scene-{scene_id}.wav'
        try:
            input_stats[path] = render_identity(path)
        except FileNotFoundError as error:
            raise ValueError(f'Scene {scene_id}: narration take is missing at {path}.') from error

        label = f'Scene {scene_id}: expected a PCM WAV at {path}'
        stream, duration = audio_stream(path, ffprobe, label, ('-f', 'wav'))
        if not stream.get('codec_name', '').startswith('pcm_') or duration <= 0:
            raise ValueError(f'{label} with nonempty audio.')
        maximum = Fraction(scene['frame_count'], fps)
        if duration > maximum:
            raise ValueError(f'Scene {scene_id}: {path.name} must be at most {float(maximum):.6f} seconds.')
        samples = scene['frame_count'] * AUDIO_RATE // fps
        inputs.extend(['-f', 'wav', '-i', path])
        filters.append(
            f'[{len(scenes) + index}:a:0]aformat=sample_rates={AUDIO_RATE}:channel_layouts=mono,'
            f'apad,atrim=end_sample={samples},asetpts=N/SR/TB[a{index}]'
        )
    segments = ''.join(f'[a{index}]' for index in range(len(scenes)))
    filters.append(f'{segments}concat=n={len(scenes)}:v=0:a=1,asetpts=N/SR/TB[narration]')
    return filters


def load_captions(path, scenes, fps):
    try:
        source = json.loads(path.read_text(encoding='utf-8'))
    except ValueError as error:
        raise ValueError(f'Caption file {path} must contain valid UTF-8 JSON. {error}') from error
    if not isinstance(source, dict):
        raise ValueError('Captions must be a JSON object keyed by scene ID.')
    unknown = source.keys() - {scene['id'] for scene in scenes}
    if unknown:
        raise ValueError(f'Captions reference unknown scene IDs: {", ".join(sorted(unknown))}.')

    result = []
    for scene in scenes:
        label = f"Scene {scene['id']}"
        cues = source.get(scene['id'], [])
        if not isinstance(cues, list):
            raise ValueError(f'{label}: expected a list of caption cues.')
        offset = Fraction(scene['start_frame'], fps)
        duration = Fraction(scene['frame_count'], fps)
        previous_end = 0
        for index, cue in enumerate(cues, 1):
            cue_label = f'{label}, cue {index}'
            if not isinstance(cue, dict):
                raise ValueError(f'{cue_label}: expected a caption object.')
            start, end, text = cue.get('start_ms'), cue.get('end_ms'), cue.get('text')
            if not isinstance(text, str) or not text.strip() or '\0' in text:
                raise ValueError(f'{cue_label}: expected nonempty caption text without NUL characters.')
            if type(start) is not int or type(end) is not int or not 0 <= start < end:
                raise ValueError(f'{cue_label}: expected increasing nonnegative integer milliseconds.')
            if start < previous_end:
                raise ValueError(f'{cue_label}: cues must be ordered and cannot overlap.')
            if Fraction(end, 1000) > duration:
                raise ValueError(f'{cue_label}: caption ends after the rendered scene.')
            result.append({'start': offset + Fraction(start, 1000), 'end': offset + Fraction(end, 1000), 'text': text})
            previous_end = end
    return result


def assemble(draft, profile_name, ffmpeg, ffprobe, narration_dir=None, captions=None):
    if captions is not None and narration_dir is None:
        raise ValueError('--captions requires --narration-dir.')
    storyboard = load_storyboard(draft)
    with (CONFIGS / 'render_profiles' / 'defaults.toml').open('rb') as file:
        profile = tomllib.load(file)[profile_name]
    fps = profile['fps']
    count = 0
    scenes = []
    inputs = []
    input_stats = {}
    seen = set()
    for scene in storyboard['scenes']:
        scene_id = scene['id']
        validate_scene_id(scene_id)
        if scene_id.casefold() in seen:
            raise ValueError(f'Scene IDs must differ by more than letter case to assemble {scene_id}.')
        seen.add(scene_id.casefold())
        path = scene_artifact(draft, profile_name, scene_id)
        try:
            input_stats[path] = render_identity(path)
        except FileNotFoundError as error:
            raise ValueError(f'Scene {scene_id}: render is missing at {path}.') from error
        frames = count_frames(path, profile, ffprobe, f'Scene {scene_id}')
        scenes.append({'id': scene_id, 'start_frame': count, 'frame_count': frames})
        inputs.extend(['-i', path])
        count += frames

    filters = [f'[{index}:v:0]settb=1/{fps},setpts=N,setsar=1,format=yuv420p[v{index}]'
               for index in range(len(scenes))]
    segments = ''.join(f'[v{index}]' for index in range(len(scenes)))
    filters.append(f'{segments}concat=n={len(scenes)}:v=1:a=0,settb=1/{fps},setpts=N[preview]')
    audio_options = []
    filename = 'storyboard-preview.mp4'
    if narration_dir is not None:
        filters.extend(narration_filters(narration_dir, scenes, fps, ffprobe, inputs, input_stats))
        audio_options = ['-map', '[narration]', '-c:a', 'aac', '-b:a', '96k', '-movie_timescale', str(AUDIO_RATE)]
        filename = 'storyboard-preview-narrated.mp4'
    destination = path.with_name(filename)
    cues = load_captions(captions, scenes, fps) if captions is not None else None
    report = {'path': str(destination), 'frame_count': count, 'duration_seconds': count / fps, 'scenes': scenes}
    with TemporaryDirectory(prefix='.preview-', dir=destination.parent) as directory:
        workspace = Path(directory)
        if cues is not None:
            workspace /= 'bundle'
            workspace.mkdir()
            (workspace / 'captions.vtt').write_text(vtt_text(cues), encoding='utf-8', newline='\n')
        staged = workspace / destination.name
        run_media([
            ffmpeg, '-nostdin', '-v', 'error', '-xerror', *inputs, '-filter_complex', ';'.join(filters),
            '-map', '[preview]', '-r', str(fps), '-c:v', 'libx264', *audio_options, '-movflags', '+faststart', staged,
        ], 'Preview assembly failed')
        if count_frames(staged, profile, ffprobe, 'Assembled preview') != count:
            raise ValueError(f'Assembled preview does not contain the expected {count} frames.')
        if narration_dir is not None:
            stream, duration = audio_stream(staged, ffprobe, 'Assembled narration')
            if (stream.get('start_pts'), stream.get('sample_rate'), stream.get('channels'), duration) != (
                0, str(AUDIO_RATE), 1, Fraction(count, fps)
            ):
                raise ValueError('Assembled narration does not match the picture timeline.')
        for path, original in input_stats.items():
            try:
                current = render_identity(path)
            except FileNotFoundError:
                current = None
            if current != original:
                raise ValueError(f'An input changed during assembly: {path.name}. Run assembly again.')
        if cues is None:
            staged.replace(destination)
        else:
            bundle = destination.parent / f'preview-{uuid4().hex}'
            workspace.rename(bundle)
            report.update(path=str(bundle / destination.name), captions=str(bundle / 'captions.vtt'))
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('draft', type=Path)
    parser.add_argument('--narration-dir', type=Path, help='Directory containing scene-<id>.wav takes')
    parser.add_argument('--captions', type=Path, help='JSON file with caption cues keyed by scene ID')
    parser.add_argument('--profile', choices=PORTRAIT_PROFILES, default=PORTRAIT_PROFILES[0])
    for tool in ('ffmpeg', 'ffprobe'):
        parser.add_argument(f'--{tool}', default=os.environ.get(f'VIDEO_STUDIO_{tool.upper()}', tool))
    options = parser.parse_args()
    try:
        result = assemble(options.draft, options.profile, options.ffmpeg, options.ffprobe,
                          options.narration_dir, options.captions)
    except (OSError, ValueError) as error:
        parser.exit(2, f'{error}\n')
    print(json.dumps(result, indent=2))


if __name__ == '__main__':
    main()
