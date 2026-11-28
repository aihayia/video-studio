import importlib.util
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest


FFPROBE = os.environ.get('VIDEO_STUDIO_FFPROBE') or shutil.which('ffprobe')


class RenderDraftSceneTests(unittest.TestCase):
    def setUp(self):
        workspace = TemporaryDirectory()
        self.addCleanup(workspace.cleanup)
        self.draft = Path(workspace.name)
        self.source = self.draft / 'smoke.py'
        self.source.write_text(
            'from manim import Scene, Circle, Create\n'
            'class Smoke(Scene):\n'
            '    def construct(self):\n'
            '        self.play(Create(Circle()), run_time=1)\n',
            encoding='utf-8',
        )
        (self.draft / 'narration.txt').write_bytes(b'Hi! Bye!')
        scenes = [
            dict(id='first', start=0, end=4, goal='Introduce', visual_intent='Draw a circle', estimated_seconds=2),
            dict(id='second', start=4, end=8, goal='Close', visual_intent='Fade out', estimated_seconds=2),
        ]
        (self.draft / 'storyboard.json').write_text(json.dumps({'version': 1, 'scenes': scenes}), encoding='utf-8')

    def cli(self, scene, *options):
        return subprocess.run(
            [sys.executable, '-B', '-m', 'scripts.render_draft_scene',
             self.draft, scene, self.source, 'Smoke', *options],
            capture_output=True, encoding='utf-8', errors='replace',
        )

    def test_unknown_path_unsafe_and_invalid_profile_are_rejected(self):
        for scene, options, diagnostic in [
            ('missing', [], 'Unknown scene'),
            ('../first', [], 'scene ID'),
            ('first', ['--profile', 'missing'], 'invalid choice'),
        ]:
            with self.subTest(scene=scene, options=options):
                result = self.cli(scene, *options)
                self.assertEqual(result.returncode, 2, result.stderr)
                self.assertIn(diagnostic, result.stderr)
                self.assertFalse((self.draft / 'renders').exists())

    @unittest.skipUnless(FFPROBE and importlib.util.find_spec('manim'), 'Manim and FFprobe required')
    def test_selective_render_and_failed_rerender_preserve_artifacts(self):
        output = self.draft / 'renders' / 'draft_portrait'
        output.mkdir(parents=True)
        other = output / 'scene-second.mp4'
        other.write_bytes(b'other-scene-artifact')
        result = self.cli('first', '--ffprobe', FFPROBE)
        self.assertEqual(result.returncode, 0, result.stderr)
        report = json.loads(result.stdout)
        artifact = output / 'scene-first.mp4'
        self.assertEqual(report, dict(path=str(artifact), width=360, height=640, fps=15, duration_seconds=1))
        probe = subprocess.check_output([
            FFPROBE, '-v', 'error', '-select_streams', 'v:0',
            '-show_entries', 'stream=width,height,avg_frame_rate,nb_frames,duration', '-of', 'json', artifact,
        ])
        self.assertEqual(json.loads(probe)['streams'], [
            dict(width=360, height=640, avg_frame_rate='15/1', duration='1.000000', nb_frames='15'),
        ])
        original = artifact.read_bytes()
        self.source.write_text('raise RuntimeError("broken scene fixture")\n', encoding='utf-8')
        failed = self.cli('first', '--ffprobe', FFPROBE)
        self.assertEqual(failed.returncode, 2, failed.stderr)
        self.assertIn('broken scene fixture', failed.stderr)
        self.assertEqual(artifact.read_bytes(), original)
        self.assertEqual(other.read_bytes(), b'other-scene-artifact')
        self.assertEqual(sorted(path.name for path in output.iterdir()), [artifact.name, other.name])
