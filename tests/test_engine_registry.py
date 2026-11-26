import importlib.util
import os
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory
import unittest

from src.engines.contracts import RenderJob
from src.engines.registry import EngineUnavailableError, resolve_engine


FFPROBE = os.environ.get('VIDEO_STUDIO_FFPROBE') or shutil.which('ffprobe')


class EngineRegistryTests(unittest.TestCase):
    def test_unknown_and_planned_engines_fail_explicitly(self):
        with self.assertRaisesRegex(LookupError, 'unknown'):
            resolve_engine('missing')
        with self.assertRaisesRegex(EngineUnavailableError, 'planned'):
            resolve_engine('web')
        with self.assertRaisesRegex(EngineUnavailableError, 'FFprobe'):
            resolve_engine('manim', ffprobe='missing-ffprobe-for-test')

    @unittest.skipUnless(FFPROBE and importlib.util.find_spec('manim'), 'Manim and FFprobe required')
    def test_render_and_diagnostics(self):
        adapter = resolve_engine('manim', ffprobe=FFPROBE)
        self.assertIn('draft_portrait', adapter.capabilities().profiles)
        with TemporaryDirectory() as folder:
            root = Path(folder)
            source = root / 'smoke.py'
            output = root / 'output'
            missing = adapter.render(RenderJob(source, 'Smoke', 'draft_portrait', output))
            self.assertIsNone(missing.artifact)
            self.assertIn('scene file', missing.diagnostics)

            source.write_text(
                'from manim import Scene, Circle, Create\n'
                'class Smoke(Scene):\n'
                '    def construct(self):\n'
                '        self.play(Create(Circle(stroke_width=16)), run_time=1)\n',
                encoding='utf-8',
            )
            unknown = adapter.validate(RenderJob(source, 'Smoke', 'missing', output))
            self.assertIn('profile', unknown.diagnostics)

            job = RenderJob(source, 'Smoke', 'draft_portrait', output, transparent=True)
            result = adapter.render(job)
            self.assertEqual(result.diagnostics, '')
            artifact = result.artifact
            self.assertIsNotNone(artifact)
            self.assertEqual(artifact.path, output / 'Smoke.mov')
            self.assertTrue(artifact.path.is_file())
            self.assertEqual((artifact.width, artifact.height, artifact.fps, artifact.duration), (360, 640, 15, 1))

            source.write_text('raise RuntimeError("broken scene fixture")\n', encoding='utf-8')
            previous = artifact.path.read_bytes()
            failed = adapter.render(job)
            self.assertIsNone(failed.artifact)
            self.assertIn('broken scene fixture', failed.diagnostics)
            self.assertEqual(artifact.path.read_bytes(), previous)
