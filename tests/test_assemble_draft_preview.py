from array import array
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest


FFMPEG = os.environ.get('VIDEO_STUDIO_FFMPEG') or shutil.which('ffmpeg')
FFPROBE = os.environ.get('VIDEO_STUDIO_FFPROBE') or shutil.which('ffprobe')


@unittest.skipUnless(FFMPEG and FFPROBE, 'FFmpeg and FFprobe required')
class AssembleDraftPreviewTests(unittest.TestCase):
    def setUp(self):
        workspace = TemporaryDirectory()
        self.addCleanup(workspace.cleanup)
        self.draft = Path(workspace.name)
        self.output = self.draft / 'renders' / 'draft_portrait'
        self.output.mkdir(parents=True)
        self.preview = self.output / 'storyboard-preview.mp4'

    def storyboard(self, *ids):
        (self.draft / 'narration.txt').write_text('x' * len(ids), encoding='utf-8')
        scenes = [dict(id=scene, start=index, end=index + 1, goal='Explain',
                       visual_intent='Show a color', estimated_seconds=3) for index, scene in enumerate(ids)]
        (self.draft / 'storyboard.json').write_text(json.dumps(dict(version=1, scenes=scenes)), encoding='utf-8')

    def scene(self, name, color, frames, size='360x640'):
        path = self.output / f'scene-{name}.mp4'
        subprocess.run([FFMPEG, '-y', '-v', 'error', '-f', 'lavfi', '-i', f'color={color}:s={size}:r=15',
                        '-frames:v', str(frames), '-c:v', 'libx264', path], check=True, capture_output=True)
        return path

    def cli(self, *options):
        return subprocess.run(
            [sys.executable, '-B', '-m', 'scripts.assemble_draft_preview', self.draft,
             '--ffmpeg', FFMPEG, '--ffprobe', FFPROBE, *options],
            capture_output=True, encoding='utf-8', errors='replace',
        )

    def test_joins_in_storyboard_order_and_preserves_previous_preview_on_failure(self):
        self.storyboard('zebra', 'apple')
        self.scene('zebra', 'red', 3)
        second = self.scene('apple', 'blue', 6)
        result = self.cli()
        self.assertEqual(result.returncode, 0, result.stderr)
        report = json.loads(result.stdout)
        self.assertEqual(Path(report['path']), self.preview)
        self.assertEqual((report['frame_count'], report['duration_seconds']), (9, 0.6))
        self.assertEqual(report['scenes'], [
            dict(id='zebra', start_frame=0, frame_count=3),
            dict(id='apple', start_frame=3, frame_count=6),
        ])
        pixels = subprocess.check_output([
            FFMPEG, '-v', 'error', '-i', self.preview, '-vf', 'scale=1:1,format=rgb24',
            '-f', 'rawvideo', '-threads:v', '1', 'pipe:1',
        ])
        self.assertEqual(len(pixels), 27)
        for frame in range(9):
            red, _, blue = pixels[frame * 3:frame * 3 + 3]
            self.assertTrue(red > 200 and blue < 30 if frame < 3 else blue > 200 and red < 30)
        original = self.preview.read_bytes()
        self.scene('apple', 'blue', 6, size='180x320')
        failed = self.cli()
        self.assertEqual(failed.returncode, 2, failed.stderr)
        self.assertIn('apple', failed.stderr)
        self.assertIn('360x640', failed.stderr)
        second.unlink()
        missing = self.cli()
        self.assertEqual(missing.returncode, 2, missing.stderr)
        self.assertIn('apple', missing.stderr)
        self.assertEqual(self.preview.read_bytes(), original)

    def test_single_scene_preserves_its_frame_count(self):
        self.storyboard('solo')
        self.scene('solo', 'green', 5)
        result = self.cli()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout)['frame_count'], 5)
        self.take('solo', 440, 0.2)
        narrated = self.cli('--narration-dir', self.draft)
        self.assertEqual(narrated.returncode, 0, narrated.stderr)
        self.assertEqual(json.loads(narrated.stdout)['frame_count'], 5)

    def take(self, scene, frequency, duration):
        path = self.draft / f'scene-{scene}.wav'
        subprocess.run([
            FFMPEG, '-y', '-v', 'error', '-f', 'lavfi', '-i',
            f'sine=frequency={frequency}:sample_rate=44100:duration={duration}', '-c:a', 'pcm_s16le', path,
        ], check=True, capture_output=True)
        return path

    def test_caption_bundle_uses_the_rendered_timeline(self):
        self.storyboard('first', 'second', 'third')
        for scene, color in [('first', 'red'), ('second', 'blue'), ('third', 'green')]:
            self.scene(scene, color, 5)
            self.take(scene, 440, 0.1)
        captions = self.draft / 'cues.json'
        cues = {'second': [{'start_ms': 0, 'end_ms': 100, 'text': 'Next scene'}],
                'first': [{'start_ms': 200, 'end_ms': 333, 'text': 'A < B & C'}]}
        options = ('--narration-dir', self.draft, '--captions', captions)
        captions.write_text(json.dumps(cues), encoding='utf-8')
        result = self.cli(*options)
        self.assertEqual(result.returncode, 0, result.stderr)
        report = json.loads(result.stdout)
        video, vtt = Path(report['path']), Path(report['captions'])
        self.assertEqual(video.parent, vtt.parent)
        self.assertEqual(video.parent.parent, self.output)
        self.assertEqual([scene['start_frame'] for scene in report['scenes']], [0, 5, 10])
        self.assertEqual(report['frame_count'], 15)
        self.assertEqual(vtt.read_text(encoding='utf-8'),
                         'WEBVTT\n\n00:00:00.200 --> 00:00:00.333\nA &lt; B &amp; C\n\n'
                         '00:00:00.333 --> 00:00:00.433\nNext scene\n')
        original = video.read_bytes(), vtt.read_bytes()
        invalid_inputs = [
            ('{', 'JSON'),
            (json.dumps({'unknown': []}), 'unknown'),
            (json.dumps({'first': [{'start_ms': 0, 'end_ms': 334, 'text': 'Late'}]}), 'first'),
            (json.dumps({'first': [{**cues['first'][0], 'text': ' '}]}), 'text'),
            (json.dumps({'first': cues['first'] * 2}), 'overlap'),
        ]
        for data, message in invalid_inputs:
            captions.write_text(data, encoding='utf-8')
            failure = self.cli(*options)
            self.assertEqual(failure.returncode, 2, failure.stderr)
            self.assertIn(message, failure.stderr)
            self.assertEqual((video.read_bytes(), vtt.read_bytes()), original)

    def test_narration_starts_at_cuts_and_bad_takes_preserve_preview(self):
        self.storyboard('first', 'second')
        self.scene('first', 'red', 15)
        self.scene('second', 'blue', 15)
        self.take('first', 440, 0.5)
        second = self.take('second', 880, 1)
        result = self.cli('--narration-dir', self.draft)
        self.assertEqual(result.returncode, 0, result.stderr)
        report = json.loads(result.stdout)
        preview = self.output / 'storyboard-preview-narrated.mp4'
        self.assertEqual(Path(report['path']), preview)
        self.assertEqual(report['frame_count'], 30)
        self.assertEqual([scene['start_frame'] for scene in report['scenes']], [0, 15])
        streams = json.loads(subprocess.check_output([
            FFPROBE, '-v', 'error', '-show_entries', 'stream=codec_type,duration,start_time', '-of', 'json', preview,
        ]))['streams']
        self.assertEqual({stream['codec_type'] for stream in streams}, {'video', 'audio'})
        self.assertTrue(all(float(stream['duration']) == 2 and float(stream['start_time']) == 0 for stream in streams))
        pcm = array('h', subprocess.check_output([
            FFMPEG, '-v', 'error', '-i', preview, '-map', '0:a:0', '-f', 's16le', 'pipe:1',
        ]))

        def crossings(first, last):
            samples = pcm[first:last]
            return sum(a < 0 <= b for a, b in zip(samples, samples[1:]))

        self.assertIn(crossings(4800, 14400), range(86, 90))
        self.assertLess(max(map(abs, pcm[28800:47000])), 50)
        self.assertIn(crossings(52800, 62400), range(174, 178))
        original = preview.read_bytes()
        self.take('second', 880, 1.1)
        for message in ('at most', 'PCM WAV', 'missing'):
            failed = self.cli('--narration-dir', self.draft)
            self.assertEqual(failed.returncode, 2, failed.stderr)
            self.assertIn('second', failed.stderr)
            self.assertIn(message, failed.stderr)
            self.assertEqual(preview.read_bytes(), original)
            if message == 'at most':
                second.write_bytes(b'invalid')
            elif message == 'PCM WAV':
                second.unlink()
