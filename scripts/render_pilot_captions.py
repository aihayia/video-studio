"""Composite the Chromium caption layer over the local Database Index animatic."""

import argparse
from dataclasses import dataclass
from fractions import Fraction
from hashlib import sha256
from html import escape
import json
from pathlib import Path
import re
from shutil import copyfile
import subprocess
from sys import float_info
from tempfile import TemporaryDirectory
import tomllib
from uuid import uuid4
import wave

import numpy as np

from scripts.render_database_index import DRAFT_PROFILE, DURATION, OUTPUT, PRODUCTION_PROFILE, ROOT, pilot_filename


FIXTURE = ROOT / 'fixtures/database-index'
STORYBOARD = ROOT / 'docs/planning/tasks/ph02/storyboard/plan.md'
CAPTION_BAND_TOP = 550
WINDOWS_WORD_CLOCK = 16000
SAVED_PROJECT = ROOT / '.local-render/editor/database-index/editor_project.json'


class ExportInputError(ValueError):
    pass


@dataclass(frozen=True)
class SavedExport:
    revision: str
    cues: list[dict]
    ranges: list[tuple[int, int]]
    frame_count: int
    framing: list[tuple[int, int, list[dict]]]
    hook: str | None
    hook_audio: str | None


def load_saved_project(path, fps, expected_revision=None):
    try:
        source = path.read_bytes()
        project = json.loads(source)
    except (OSError, ValueError) as error:
        raise ExportInputError(f'{path.name} is unreadable or contains invalid JSON') from error
    revision = sha256(source).hexdigest()
    if expected_revision is not None and revision != expected_revision:
        raise ExportInputError('Saved project revision differs from the requested revision')
    if not isinstance(project, dict) or (project.get('schemaVersion'), project.get('projectId'), project.get('profileId')) != (
        1, 'database-index', PRODUCTION_PROFILE
    ):
        raise ExportInputError('The saved editor project format is unsupported')
    if not isinstance(project.get('scenes'), list) or not project['scenes']:
        raise ExportInputError('The saved editor project has no valid scene list')
    if not isinstance(project.get('subtitles'), list):
        raise ExportInputError('The saved editor project has no valid subtitle list')
    hook = project.get('hook')
    if 'hook' in project and (not isinstance(hook, str) or not re.fullmatch(r'[a-f0-9]{32}', hook)):
        raise ExportInputError('The saved editor project has an invalid Hook reference')
    hook_audio = project.get('hookAudio')
    if 'hookAudio' in project and (not isinstance(hook_audio, str) or not re.fullmatch(r'[a-f0-9]{32}', hook_audio)):
        raise ExportInputError('The saved editor project has an invalid Hook audio reference')
    frame = 0
    ranges = []
    framing = []
    for index, scene in enumerate(project['scenes'], 1):
        label = f'Scene {index}'
        if not isinstance(scene, dict):
            raise ExportInputError(f'{label} has invalid scene data')
        if isinstance(scene.get('name'), str):
            label += f" ({scene['name']})"
        start, end = scene.get('startFrame'), scene.get('endFrame')
        if type(start) is not int or type(end) is not int or start != frame or end <= start:
            raise ExportInputError(f'{label} has an invalid source range')
        first, last = scene.get('inFrame', start), scene.get('outFrame', end)
        if type(first) is not int or type(last) is not int or not start <= first < last <= end:
            raise ExportInputError(f'{label} has an invalid trim range')
        if ranges and ranges[-1][1] == first:
            ranges[-1] = (ranges[-1][0], last)
        else:
            ranges.append((first, last))
        if 'keyframes' in scene:
            keys = scene['keyframes']
            if (not isinstance(keys, list) or len(keys) != 2 or
                any(not isinstance(key, dict) or type(key.get('frame')) is not int or
                    not start <= key['frame'] < end or
                    not all(finite_number(key.get(field)) for field in ('x', 'y', 'scale')) or
                    key['scale'] <= 0 for key in keys) or keys[0]['frame'] == keys[1]['frame']):
                raise ExportInputError(f'{label} has invalid picture keyframes')
            framing.append((first, last, sorted(keys, key=lambda key: key['frame'])))
        frame = end
    if frame != DURATION * fps:
        raise ExportInputError(f'{label} ends at frame {frame}. Expected the clean pilot to end at frame {DURATION * fps}')

    subtitles = []
    ids = set()
    previous_end = 0
    for index, subtitle in enumerate(project['subtitles'], 1):
        label = f'Subtitle {index}'
        if not isinstance(subtitle, dict):
            raise ExportInputError(f'{label} has invalid cue data')
        start, end, text, cue_id = (subtitle.get(key) for key in ('startMs', 'endMs', 'text', 'id'))
        if type(start) is not int or type(end) is not int or not previous_end <= start < end <= DURATION * 1000:
            raise ExportInputError(f'{label} has invalid or overlapping times')
        if not isinstance(text, str) or not text.strip() or len(text) > 1000:
            raise ExportInputError(f'{label} has invalid text')
        if not isinstance(cue_id, str) or not cue_id or cue_id in ids:
            raise ExportInputError(f'{label} has a missing or duplicate cue ID')
        ids.add(cue_id)
        subtitles.append((Fraction(start, 1000), Fraction(end, 1000), text))
        previous_end = end
    cues = []
    output_frame = 0
    for first, last in ranges:
        source_start, source_end = Fraction(first, fps), Fraction(last, fps)
        offset = Fraction(output_frame - first, fps)
        for start, end, text in subtitles:
            retained_start, retained_end = max(start, source_start), min(end, source_end)
            if retained_start < retained_end:
                cues.append(dict(start=float(retained_start + offset), end=float(retained_end + offset), text=text))
        output_frame += last - first
    return SavedExport(revision, cues, ranges, output_frame, framing, hook, hook_audio)


def finite_number(value):
    return type(value) in (float, int) and abs(value) <= float_info.max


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


def vtt_text(cues):
    blocks = []
    for cue in cues:
        content = '\n'.join(escape(line, quote=False) if line.strip() else '\u00a0'
                            for line in cue['text'].splitlines())
        blocks.append(f"{timestamp(cue['start'])} --> {timestamp(cue['end'])}\n{content}")
    return 'WEBVTT\n\n' + '\n\n'.join(blocks) + '\n'


def verify_saved_export(path, profile, ffprobe, frame_count):
    probe = subprocess.check_output([ffprobe, '-v', 'error', '-show_streams', '-of', 'json', str(path)])
    video, audio = json.loads(probe)['streams']
    if (video['codec_type'], audio['codec_type'], video['width'], video['height'],
        Fraction(video['avg_frame_rate']), int(video['nb_frames'])) != (
        'video', 'audio', profile['width'], profile['height'], profile['fps'], frame_count
    ):
        raise ValueError(f"Export does not match the saved portrait profile "
                         f"({video['width']}x{video['height']}, {video['avg_frame_rate']} fps, "
                         f"{video['nb_frames']} frames, expected {frame_count} frames)")
    duration = Fraction(frame_count, profile['fps'])
    if any(Fraction(stream['start_time']) != 0 or abs(Fraction(stream['duration']) - duration) > Fraction(1, 1000)
           for stream in (video, audio)):
        raise ValueError('Both exported streams must span the edited project')


def verify_clean_video(path, profile, ffprobe):
    try:
        if not path.is_file():
            raise ExportInputError(f'{path.name} is missing')
        if not path.stat().st_size:
            raise ExportInputError(f'{path.name} is empty')
        probe = subprocess.run([ffprobe, '-v', 'error', '-show_streams', '-of', 'json', str(path)],
                               check=True, capture_output=True, timeout=30)
        streams = json.loads(probe.stdout)['streams']
    except ExportInputError:
        raise
    except (OSError, ValueError, KeyError, subprocess.SubprocessError) as error:
        raise ExportInputError(f'{path.name} is unreadable as a video') from error

    video = next((stream for stream in streams if stream['codec_type'] == 'video'), None)
    audio = next((stream for stream in streams if stream['codec_type'] == 'audio'), None)
    if video is None:
        raise ExportInputError(f'{path.name} is missing its picture stream')
    if audio is None:
        raise ExportInputError(f'{path.name} is missing its narration stream')
    try:
        matches_profile = (
            (video['width'], video['height'], Fraction(video['avg_frame_rate'])) ==
            (profile['width'], profile['height'], profile['fps'])
        )
    except (KeyError, ValueError, ZeroDivisionError):
        matches_profile = False
    if not matches_profile:
        raise ExportInputError(f"{path.name} picture must be {profile['width']}x{profile['height']} at {profile['fps']} fps")
    for stream in (video, audio):
        try:
            correct_timing = Fraction(stream['start_time']) == 0 and Fraction(stream['duration']) == DURATION
            if stream is video:
                correct_timing = correct_timing and int(stream['nb_frames']) == DURATION * profile['fps']
        except (KeyError, ValueError, ZeroDivisionError):
            correct_timing = False
        if not correct_timing:
            label = 'picture' if stream is video else 'narration'
            raise ExportInputError(f'{path.name} {label} must span 0-{DURATION} seconds at the pilot timing')


def picture_filter(first, keys):
    left, right = keys
    progress = f"clip((N+({first - left['frame']}))/{right['frame'] - left['frame']},0,1)"

    def interpolate(field):
        return f"({left[field]}*(1-ld(0))+{right[field]}*ld(0))"

    # Inverse-map each output pixel to the source. Keep the buffer size fixed even
    # for a large zoom, and use the same center pivot for luma and chroma.
    def plane(channel, subsample, black):
        x = f"(X+0.5-W/2-{interpolate('x')}/{subsample})/ld(1)+W/2"
        y = f"(Y+0.5-H/2-{interpolate('y')}/{subsample})/ld(1)+H/2"
        return (f"{channel}='st(0,{progress});st(1,{interpolate('scale')});st(2,{x});st(3,{y});"
                f"if(gte(ld(2),0)*lt(ld(2),W)*gte(ld(3),0)*lt(ld(3),H),"
                f"{channel}(ld(2)-0.5,ld(3)-0.5),{black})'")

    return 'format=yuv420p,geq=' + ':'.join(plane(*args) for args in (
        ('lum', 1, 16), ('cb', 2, 128), ('cr', 2, 128),
    ))


def trim_filters(ranges, fps, framing=(), *, trim_audio=True):
    filters = []
    parts = []
    picture = []
    for first, last in ranges:
        cursor = first
        for start, end, keys in framing:
            if not first <= start < last:
                continue
            if cursor < start:
                picture.append((cursor, start, None))
            picture.append((start, end, keys))
            cursor = end
        if cursor < last:
            picture.append((cursor, last, None))
    for index, (first, last, keys) in enumerate(picture):
        transform = ',' + picture_filter(first, keys) if keys else ''
        filters.append(f'[0:v]trim=start_frame={first}:end_frame={last},setpts=PTS-STARTPTS{transform}[v{index}]')
        parts.append(f'[v{index}]')
    filters.append(f'{"".join(parts)}concat=n={len(parts)}:v=1:a=0[joined]')
    filters.append(f'[joined]settb=1/{fps},setpts=N[cut]')
    if not trim_audio:
        return ';'.join(filters)
    audio = []
    for index, (first, last) in enumerate(ranges):
        filters.append(
            f'[0:a]atrim=start={first / fps:.9f}:end={last / fps:.9f},asetpts=PTS-STARTPTS[a{index}]'
        )
        audio.append(f'[a{index}]')
    filters.append(f'{"".join(audio)}concat=n={len(audio)}:v=0:a=1[audio]')
    return ';'.join(filters)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--chrome', required=True)
    parser.add_argument('--ffmpeg', default='ffmpeg')
    parser.add_argument('--ffprobe', default='ffprobe')
    parser.add_argument('--profile', choices=(DRAFT_PROFILE, PRODUCTION_PROFILE))
    source = parser.add_mutually_exclusive_group()
    source.add_argument('--synthetic', action='store_true', help='Use the fitted synthetic take')
    source.add_argument('--saved-project', type=Path, nargs='?', const=SAVED_PROJECT,
                        help='Export a saved editor project, defaulting to the local pilot')
    parser.add_argument('--expect-revision', help='Require this exact saved project hash')
    parser.add_argument('--clean-video', type=Path, help='Override the clean pilot input for a saved project')
    parser.add_argument('--output-directory', type=Path, help='Write saved-project exports under this directory')
    parser.add_argument('--json-result', action='store_true', help='Print a machine-readable export result')
    options = parser.parse_args()
    if options.expect_revision and not options.saved_project:
        parser.error('--expect-revision requires --saved-project')
    if options.clean_video and not options.saved_project:
        parser.error('--clean-video requires --saved-project')
    if options.output_directory and not options.saved_project:
        parser.error('--output-directory requires --saved-project')
    if options.saved_project and options.profile not in (None, PRODUCTION_PROFILE):
        parser.error('The saved pilot uses the production portrait profile')
    profiles = tomllib.loads((ROOT / 'configs/render_profiles/defaults.toml').read_text(encoding='utf-8'))
    profile_name = PRODUCTION_PROFILE if options.saved_project else options.profile or DRAFT_PROFILE
    profile = profiles[profile_name]
    fps = profile['fps']
    scale = profile['width'] // 360
    if profile['width'] != 360 * scale or profile['height'] != 640 * scale:
        raise ValueError('The caption compositor requires an integer scale of the draft portrait canvas')
    clean_video = (options.clean_video or (OUTPUT / 'database-index-clean-preview.mp4')).resolve()
    saved = None
    if options.saved_project:
        try:
            saved = load_saved_project(options.saved_project, fps, options.expect_revision)
            if saved.hook_audio and not options.clean_video:
                clean_video = (options.saved_project.parent / 'hook-audio' / saved.hook_audio /
                               f'{saved.hook or "original"}.mp4').resolve()
            elif saved.hook and not options.clean_video:
                clean_video = (options.saved_project.parent / 'hooks' / saved.hook / 'video.mp4').resolve()
            verify_clean_video(clean_video, profile, options.ffprobe)
        except ExportInputError as error:
            if options.json_result:
                print(json.dumps({'inputError': str(error)}))
                parser.exit(2)
            parser.exit(2, f'{error}\n')
    cues = saved.cues if saved else load_cues()
    frame_count = saved.frame_count if saved else DURATION * fps
    trimmed = saved and frame_count != DURATION * fps
    output_directory = (options.output_directory or (clean_video.parent if options.clean_video else OUTPUT)) if saved else OUTPUT
    if options.synthetic:
        fitted = json.loads((OUTPUT / 'synthetic-cues-synced.json').read_text(encoding='utf-8'))
        if [{key: cue[key] for key in ('text', 'start', 'end')} for cue in fitted] != cues:
            raise ValueError('The fitted take does not match the reviewed caption and animation cues')
        narration = OUTPUT / 'narration-synthetic-synced.wav'
        with wave.open(str(narration)) as audio:
            if (audio.getnchannels(), audio.getframerate(), audio.getnframes()) != (1, 48000, DURATION * 48000):
                raise ValueError('The fitted narration must be 90 seconds of 48 kHz mono audio')
    theme = json.loads((ROOT / 'configs/themes/default.json').read_text(encoding='utf-8'))
    with TemporaryDirectory(prefix='captions-', dir=output_directory) as directory:
        staging = Path(directory)
        manifest = staging / 'browser.json'
        manifest.write_text(json.dumps(dict(chrome=options.chrome, page=str(FIXTURE / 'captions.html'),
                                            images=str(staging), theme=theme, cues=cues,
                                            scale=scale, bandTop=CAPTION_BAND_TOP)), encoding='utf-8')
        subprocess.run(['node', str(ROOT / 'scripts/capture-pilot-captions.mjs'), str(manifest)],
                       check=True, cwd=ROOT)
        overlays = [staging / 'blank.png'] * frame_count
        for index, cue in enumerate(cues):
            start_frame = min(frame_count, int(np.ceil(cue['start'] * fps - 1e-7)))
            end_frame = min(frame_count, int(np.ceil(cue['end'] * fps - 1e-7)))
            overlays[start_frame:end_frame] = [staging / f'{index}.png'] * (end_frame - start_frame)
        for index, overlay in enumerate(overlays):
            copyfile(overlay, staging / f'frame-{index:04}.png')

        bundle = staging
        if saved:
            bundle = staging / 'export'
            bundle.mkdir()
            export = bundle / 'database-index.mp4'
            vtt = bundle / 'database-index.vtt'
            input_video = clean_video
        else:
            kind = 'synthetic' if options.synthetic else 'captioned'
            export = bundle / pilot_filename(kind, profile_name)
            vtt = bundle / ('database-index-synthetic.vtt' if options.synthetic else 'database-index.vtt')
            input_video = OUTPUT / pilot_filename('animatic', profile_name)
        vtt.write_text(vtt_text(cues), encoding='utf-8')
        command = [options.ffmpeg, '-v', 'error', '-i', str(input_video),
                   '-framerate', str(fps), '-i', str(staging / 'frame-%04d.png')]
        if options.synthetic:
            command.extend(['-i', str(narration)])
        video_filter = '[0:v]'
        if saved and (trimmed or saved.framing):
            video_filter = trim_filters(saved.ranges, fps, saved.framing, trim_audio=trimmed) + ';[cut]'
        command.extend(['-filter_complex', f'{video_filter}[1:v]overlay=y={CAPTION_BAND_TOP * scale}[captioned]',
                        '-map', '[captioned]', '-c:v', 'libx264', '-crf', '15', '-pix_fmt', 'yuv420p'])
        if options.synthetic:
            command.extend(['-map', '2:a:0', '-c:a', 'aac', '-b:a', '96k'])
        elif trimmed:
            command.extend(['-map', '[audio]', '-c:a', 'aac', '-b:a', '96k'])
        else:
            command.extend(['-map', '0:a:0', '-c:a', 'copy'])
        command.extend(['-movie_timescale', '48000', '-movflags', '+faststart', str(export)])
        subprocess.run(command, check=True)
        if saved:
            verify_saved_export(export, profile, options.ffprobe, frame_count)
            (bundle / 'export.json').write_text(
                json.dumps(dict(revision=saved.revision, profile=profile_name, cueCount=len(cues)), indent=2) + '\n',
                encoding='utf-8',
            )
            folder = output_directory / 'exports' / f'{saved.revision[:12]}-{uuid4().hex[:8]}'
            folder.parent.mkdir(exist_ok=True)
            bundle.rename(folder)
        else:
            folder = OUTPUT
            export.replace(folder / export.name)
            vtt.replace(folder / vtt.name)
        if options.json_result:
            print(json.dumps(dict(revision=saved.revision if saved else None, bundle=folder.name)))
        else:
            if saved:
                print(f'Saved revision {saved.revision}')
            print(f'Exported {len(cues)} captions over {frame_count} frames: {folder / export.name}')


if __name__ == '__main__':
    main()
