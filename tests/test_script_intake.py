import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest


class ScriptIntakeTests(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        root = Path(temporary.name)
        self.source = root / 'input.txt'
        self.proposal = root / 'proposal.json'
        self.draft = root / 'draft'
        self.source.write_bytes('Café ☕.\r\n🚀 Go!\n'.encode())
        self.scenes = [
            dict(id='opening', start=0, end=9, goal='Introduce the idea',
                 visual_intent='Show a cup', estimated_seconds=2),
            dict(id='example', start=9, end=15, goal='Demonstrate',
                 visual_intent='Show a rocket', estimated_seconds=3, follows='opening'),
        ]
        self.write_proposal()

    def write_proposal(self):
        self.proposal.write_text(json.dumps({'version': 1, 'scenes': self.scenes}), encoding='utf-8')

    def cli(self, *args):
        return subprocess.run([sys.executable, '-B', '-m', 'scripts.script_intake', *args],
                              capture_output=True, encoding='utf-8')

    def initialize(self):
        return self.cli('init', self.source, self.proposal, self.draft)

    def test_preserves_source_and_reviews_an_independent_scene_edit(self):
        result = self.initialize()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual((self.draft / 'narration.txt').read_bytes(), self.source.read_bytes())
        before = json.loads(self.cli('review', self.draft).stdout)['scenes']
        self.assertEqual([scene['narration'] for scene in before], ['Café ☕.\r\n', '🚀 Go!\n'])
        self.scenes[1]['visual_intent'] = 'Show the launch path'
        manifest = self.draft / 'storyboard.json'
        manifest.write_text(json.dumps({'version': 1, 'scenes': self.scenes}), encoding='utf-8')
        self.assertEqual(self.cli('validate', self.draft).returncode, 0)
        after = json.loads(self.cli('review', self.draft).stdout)['scenes']
        self.assertEqual(after, [before[0], {**before[1], 'visual_intent': 'Show the launch path'}])

    def test_rejects_invalid_drafts_before_creating_the_destination(self):
        for field, value, expected in [
            ('start', 8, 'start'), ('start', 10, 'start'), ('end', 16, 'end'),
            ('end', 14, 'cover'), ('follows', 'missing', 'preceding scene'),
            ('id', 'opening', 'unique'), ('estimated_seconds', True, 'positive'),
        ]:
            with self.subTest(field=field, value=value):
                original = self.scenes[1][field]
                self.scenes[1][field] = value
                self.write_proposal()
                result = self.initialize()
                self.assertEqual(result.returncode, 2, result.stderr)
                self.assertIn(expected, result.stderr)
                self.assertFalse(self.draft.exists())
                self.scenes[1][field] = original
        self.write_proposal()
        for data, expected in [(b'\xff', 'UTF-8'), (b'  ', 'empty')]:
            self.source.write_bytes(data)
            result = self.initialize()
            self.assertEqual(result.returncode, 2, result.stderr)
            self.assertIn(expected, result.stderr)
            self.assertFalse(self.draft.exists())

    def test_initialization_refuses_to_overwrite_a_draft(self):
        result = self.initialize()
        self.assertEqual(result.returncode, 0, result.stderr)
        manifest = self.draft / 'storyboard.json'
        before = manifest.read_bytes()
        self.scenes[0]['goal'] = 'Changed goal'
        self.write_proposal()
        result = self.initialize()
        self.assertEqual(result.returncode, 2, result.stderr)
        self.assertIn('already exists', result.stderr)
        self.assertEqual(manifest.read_bytes(), before)
