import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile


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

    def initialize(self, *options):
        return self.cli('init', self.source, self.proposal, self.draft, *options)

    def test_topic_draft_preserves_topic_and_research_notes(self):
        topic = 'How does a café menu use a hash table?'
        notes = self.source.with_name('notes.md')
        notes.write_bytes('Audience: débutants.\r\n'.encode())
        result = self.initialize('--topic', topic, '--research-notes', notes)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual((self.draft / 'source-topic.txt').read_bytes(), topic.encode())
        self.assertEqual((self.draft / 'research-notes.md').read_bytes(), notes.read_bytes())
        self.assertEqual(self.cli('validate', self.draft).returncode, 0)
        scenes = json.loads(self.cli('review', self.draft).stdout)['scenes']
        self.assertEqual(''.join(scene['narration'] for scene in scenes).encode(), self.source.read_bytes())

    def test_invalid_topic_inputs_leave_no_draft(self):
        notes = self.source.with_name('notes.md')
        for args, message in [
            (('--topic', 'hash tables'), '--research-notes'),
            (('--research-notes', notes), '--topic'),
            (('--topic', '  ', '--research-notes', notes), 'Topic is empty'),
            (('--topic', 'hash tables', '--research-notes', notes), 'could not be read'),
            (('--topic', 'hash tables', '--article', self.source), 'not allowed with argument'),
        ]:
            with self.subTest(args=args):
                result = self.initialize(*args)
                self.assertEqual(result.returncode, 2)
                self.assertIn(message, result.stderr)
                self.assertFalse(self.draft.exists())
        for data, message in [(b' ', 'empty'), (b'\xff', 'UTF-8')]:
            notes.write_bytes(data)
            result = self.initialize('--topic', 'hash tables', '--research-notes', notes)
            self.assertEqual(result.returncode, 2)
            self.assertIn(f'Research notes ({notes})', result.stderr)
            self.assertIn(message, result.stderr)
            self.assertFalse(self.draft.exists())

    def write_document(self, body):
        document = self.source.with_name('source.docx')
        with ZipFile(document, 'w') as archive:
            archive.writestr('word/document.xml',
                             '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
                             f'<w:body>{body}</w:body></w:document>')
        return document

    def test_document_extracts_in_body_order_and_saves_the_source(self):
        document = self.write_document(
            '<w:p><w:r><w:t>Café</w:t><w:tab/><w:t>menu</w:t><w:br/><w:t>today</w:t></w:r></w:p>'
            '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Tea</w:t></w:r></w:p></w:tc>'
            '<w:tc><w:p><w:r><w:t>Coffee</w:t></w:r></w:p></w:tc></w:tr></w:tbl>'
            '<w:p><w:r><w:t>Closing paragraph.</w:t></w:r></w:p>')
        extracted = self.cli('extract-document', document)
        self.assertEqual(extracted.returncode, 0, extracted.stderr)
        expected = 'Café\tmenu\ntoday\nTea\tCoffee\nClosing paragraph.\n'
        self.assertEqual(extracted.stdout, expected)
        result = self.initialize('--document', document)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual((self.draft / 'source-document.docx').read_bytes(), document.read_bytes())
        self.assertEqual((self.draft / 'source-document.txt').read_bytes(), expected.encode())
        scenes = json.loads(self.cli('review', self.draft).stdout)['scenes']
        self.assertEqual(''.join(scene['narration'] for scene in scenes).encode(), self.source.read_bytes())

    def test_document_intake_rejects_bad_inputs_before_creating_the_draft(self):
        result = self.initialize('--document', self.source)
        self.assertEqual(result.returncode, 2)
        self.assertIn('.docx extension', result.stderr)
        document = self.write_document('')
        self.assertIn('no extractable body text', self.cli('extract-document', document).stderr)
        result = self.initialize('--document', document)
        self.assertEqual(result.returncode, 2)
        self.assertIn('no extractable body text', result.stderr)
        document.write_bytes(b'bad archive')
        result = self.initialize('--document', document)
        self.assertEqual(result.returncode, 2)
        self.assertIn('Word document', result.stderr)
        result = self.initialize('--document', document, '--article', self.source)
        self.assertEqual(result.returncode, 2)
        self.assertIn('not allowed with argument', result.stderr)
        self.assertFalse(self.draft.exists())

    def test_article_is_saved_separately_from_the_reviewed_narration(self):
        article = self.source.with_name('article.txt')
        article.write_bytes('A longer article about café launches.\r\n'.encode())
        result = self.initialize('--article', article)
        self.assertEqual(result.returncode, 0, result.stderr)
        manifest = self.draft / 'storyboard.json'
        data = json.loads(manifest.read_bytes())
        data['scenes'][1]['visual_intent'] = 'Show the launch path'
        manifest.write_text(json.dumps(data), encoding='utf-8')
        self.assertEqual(self.cli('validate', self.draft).returncode, 0)
        scenes = json.loads(self.cli('review', self.draft).stdout)['scenes']
        self.assertEqual(''.join(scene['narration'] for scene in scenes).encode(), self.source.read_bytes())
        self.assertEqual((self.draft / 'source-article.txt').read_bytes(), article.read_bytes())
        self.assertEqual((self.draft / 'narration.txt').read_bytes(), self.source.read_bytes())
        self.assertEqual(scenes[0]['visual_intent'], 'Show a cup')
        self.assertEqual(scenes[1]['visual_intent'], 'Show the launch path')

    def test_invalid_or_missing_article_leaves_no_draft(self):
        article = self.source.with_name('article.txt')
        for data, message in [(None, 'read'), (b'  ', 'empty'), (b'\xff', 'UTF-8')]:
            with self.subTest(data=data):
                if data is not None:
                    article.write_bytes(data)
                result = self.initialize('--article', article)
                self.assertEqual(result.returncode, 2)
                self.assertIn('Article', result.stderr)
                self.assertIn(message, result.stderr)
                self.assertFalse(self.draft.exists())

    def test_preserves_source_and_reviews_an_independent_scene_edit(self):
        result = self.initialize()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertFalse((self.draft / 'source-article.txt').exists())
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
