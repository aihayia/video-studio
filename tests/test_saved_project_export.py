from hashlib import sha256
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from scripts.render_pilot_captions import load_saved_project, vtt_text


class SavedExportTests(unittest.TestCase):
    def test_hook_narration_reference_is_optional_and_validated(self):
        with TemporaryDirectory() as directory:
            path = Path(directory) / 'editor_project.json'
            project = {
                'schemaVersion': 1, 'projectId': 'database-index', 'profileId': 'production_portrait',
                'scenes': [{'startFrame': 0, 'endFrame': 2700}], 'subtitles': [],
            }
            path.write_text(json.dumps(project), encoding='utf-8')
            self.assertIsNone(load_saved_project(path, 30).hook_audio)
            project['hookAudio'] = '1' * 32
            path.write_text(json.dumps(project), encoding='utf-8')
            self.assertEqual(load_saved_project(path, 30).hook_audio, '1' * 32)
            project['hookAudio'] = '../take'
            path.write_text(json.dumps(project), encoding='utf-8')
            with self.assertRaisesRegex(ValueError, 'invalid Hook audio reference'):
                load_saved_project(path, 30)

    def test_trim_clips_cues_and_closes_the_gap(self):
        with TemporaryDirectory() as directory:
            path = Path(directory) / 'editor_project.json'
            path.write_text(json.dumps({
                'schemaVersion': 1, 'projectId': 'database-index', 'profileId': 'production_portrait',
                'scenes': [
                    {'startFrame': 0, 'endFrame': 150},
                    {'startFrame': 150, 'endFrame': 600, 'inFrame': 180, 'outFrame': 570},
                    {'startFrame': 600, 'endFrame': 2700},
                ],
                'subtitles': [
                    {'id': '1', 'startMs': 4500, 'endMs': 6500, 'text': 'Crosses the cut'},
                    {'id': '2', 'startMs': 19200, 'endMs': 19800, 'text': 'Removed'},
                    {'id': '3', 'startMs': 20000, 'endMs': 21000, 'text': 'Later'},
                ],
            }), encoding='utf-8')
            saved = load_saved_project(path, 30)
            self.assertEqual(saved.frame_count, 2640)
            self.assertEqual(saved.cues, [
                {'start': 4.5, 'end': 5, 'text': 'Crosses the cut'},
                {'start': 5, 'end': 5.5, 'text': 'Crosses the cut'},
                {'start': 18, 'end': 19, 'text': 'Later'},
            ])

    def test_snapshot_preserves_edited_text_timing_and_revision(self):
        with TemporaryDirectory() as directory:
            file = Path(directory) / 'editor_project.json'
            project = {
                'schemaVersion': 1, 'projectId': 'database-index', 'profileId': 'production_portrait',
                'scenes': [{'name': 'Pilot', 'startFrame': 0, 'endFrame': 2700}],
                'subtitles': [{'id': 'cue-1', 'startMs': 200, 'endMs': 1000, 'text': 'A < B & C'}],
            }
            data = json.dumps(project).encode()
            file.write_bytes(data)
            revision = sha256(data).hexdigest()
            snapshot = load_saved_project(file, 30, revision)
            self.assertEqual(snapshot.revision, revision)
            self.assertEqual(snapshot.cues, [{'start': 0.2, 'end': 1, 'text': 'A < B & C'}])
            self.assertEqual(vtt_text(snapshot.cues), 'WEBVTT\n\n00:00:00.200 --> 00:00:01.000\nA &lt; B &amp; C\n')
            with self.assertRaisesRegex(ValueError, 'revision'):
                load_saved_project(file, 30, 'stale')

            project['subtitles'].append({'id': 'cue-2', 'startMs': 999, 'endMs': 2000, 'text': 'Overlap'})
            file.write_text(json.dumps(project), encoding='utf-8')
            with self.assertRaisesRegex(ValueError, 'overlapping'):
                load_saved_project(file, 30)
