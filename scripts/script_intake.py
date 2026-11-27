"""Initialize and review a storyboard for an existing narration script."""

import argparse
import json
from math import isfinite
from pathlib import Path
import sys


NARRATION = 'narration.txt'
STORYBOARD = 'storyboard.json'


def decode_script(raw):
    try:
        text = raw.decode('utf-8')
    except UnicodeDecodeError as error:
        raise ValueError(f'Narration must be UTF-8 (invalid byte at offset {error.start}).') from error
    if not text.strip():
        raise ValueError('Narration is empty.')
    return text


def review_storyboard(path, raw, text):
    try:
        proposal = json.loads(raw.decode('utf-8'))
    except ValueError as error:
        raise ValueError(f'{path.name} must contain valid UTF-8 JSON. {error}') from error
    if (not isinstance(proposal, dict) or type(proposal.get('version')) is not int
            or proposal['version'] != 1 or not isinstance(proposal.get('scenes'), list) or not proposal['scenes']):
        raise ValueError(f'{path.name} needs version 1 and a nonempty scenes list.')

    reviewed = []
    ids = set()
    previous_id = None
    offset = 0
    for index, scene in enumerate(proposal['scenes'], 1):
        label = f'Scene {index}'
        if not isinstance(scene, dict):
            raise ValueError(f'{label} must be an object.')
        scene_id = scene.get('id')
        if not isinstance(scene_id, str) or not scene_id.strip() or scene_id in ids:
            raise ValueError(f'{label} needs a unique, nonempty id.')
        label += f' ({scene_id})'
        start, end = scene.get('start'), scene.get('end')
        if type(start) is not int or start != offset:
            raise ValueError(f'{label} must start at character offset {offset}.')
        if type(end) is not int or not start < end <= len(text):
            raise ValueError(f'{label} end must be an integer greater than {start} and at most {len(text)}.')
        for field in ('goal', 'visual_intent'):
            if not isinstance(scene.get(field), str) or not scene[field].strip():
                raise ValueError(f'{label} needs a nonempty {field}.')
        duration = scene.get('estimated_seconds')
        if type(duration) not in (int, float) or duration <= 0 or (type(duration) is float and not isfinite(duration)):
            raise ValueError(f'{label} needs a positive, finite estimated_seconds value.')
        if 'follows' in scene and (previous_id is None or scene['follows'] != previous_id):
            raise ValueError(f'{label} follows must name the preceding scene.')
        reviewed_scene = {field: scene[field] for field in ('id', 'start', 'end', 'goal', 'visual_intent',
                                                             'estimated_seconds', 'follows') if field in scene}
        reviewed.append({**reviewed_scene, 'narration': text[start:end]})
        ids.add(scene_id)
        previous_id, offset = scene_id, end

    if offset != len(text):
        raise ValueError(f'Scenes must cover all {len(text)} narration characters. The last scene ends at {offset}.')
    return {'version': 1, 'scenes': reviewed}


def initialize(script, proposal, destination):
    raw = script.read_bytes()
    text = decode_script(raw)
    # Validate and persist the same proposal snapshot.
    proposal_text = proposal.read_bytes()
    review_storyboard(proposal, proposal_text, text)
    try:
        destination.mkdir()
    except FileExistsError as error:
        raise ValueError(f'{destination} already exists. Choose a new draft directory.') from error

    created = []
    try:
        for name, contents in ((NARRATION, raw), (STORYBOARD, proposal_text)):
            path = destination / name
            with path.open('xb') as file:
                created.append(path)
                file.write(contents)
    except OSError:
        for path in reversed(created):
            path.unlink()
        if not any(destination.iterdir()):
            destination.rmdir()
        raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='command', required=True)
    init = commands.add_parser('init', help='Create a draft from a UTF-8 script and scene proposal')
    init.add_argument('script', type=Path)
    init.add_argument('proposal', type=Path)
    init.add_argument('draft', type=Path)
    for name, help_text in (
        ('validate', 'Check the saved scene breakdown'),
        ('review', 'Show the saved scene breakdown and narration excerpts as JSON'),
    ):
        command = commands.add_parser(name, help=help_text)
        command.add_argument('draft', type=Path)

    options = parser.parse_args()
    try:
        if options.command == 'init':
            initialize(options.script, options.proposal, options.draft)
            print(f'Created draft at {options.draft}')
        else:
            text = decode_script((options.draft / NARRATION).read_bytes())
            storyboard = options.draft / STORYBOARD
            result = review_storyboard(storyboard, storyboard.read_bytes(), text)
            if options.command == 'review':
                sys.stdout.reconfigure(encoding='utf-8', errors='backslashreplace')
                print(json.dumps(result, ensure_ascii=False, indent=2))
            else:
                print(f"Valid storyboard with {len(result['scenes'])} scenes.")
    except (OSError, ValueError) as error:
        parser.exit(2, f'{error}\n')


if __name__ == '__main__':
    main()
