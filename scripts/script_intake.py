"""Initialize and review a storyboard for an existing narration script."""

import argparse
from io import BytesIO
import json
from math import isfinite
from pathlib import Path
import sys
from xml.etree import ElementTree
from zipfile import BadZipFile, ZipFile


NARRATION = 'narration.txt'
STORYBOARD = 'storyboard.json'
ARTICLE = 'source-article.txt'
DOCUMENT = 'source-document.docx'
DOCUMENT_TEXT = 'source-document.txt'
WORD_NAMESPACES = (
    'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
    'http://purl.oclc.org/ooxml/wordprocessingml/main',
)


def document_blocks(container, namespace):
    def tag(name):
        return f'{{{namespace}}}{name}'

    def paragraph_text(element):
        if element.tag == tag('t'):
            return element.text or ''
        if element.tag == tag('tab'):
            return '\t'
        if element.tag in (tag('br'), tag('cr')):
            return '\n'
        if element.tag in (tag('drawing'), tag('pict'), tag('object'), tag('del')):
            return ''
        return ''.join(map(paragraph_text, element))

    for block in container:
        if block.tag == tag('p'):
            yield paragraph_text(block)
        elif block.tag == tag('tbl'):
            for row in block.findall(tag('tr')):
                yield '\t'.join('\n'.join(document_blocks(cell, namespace)) for cell in row.findall(tag('tc')))
        elif block.tag == tag('sdt'):
            content = block.find(tag('sdtContent'))
            if content is not None:
                yield from document_blocks(content, namespace)


def read_document(path):
    label = f'Word document ({path})'
    if path.suffix.lower() != '.docx':
        raise ValueError(f'{label} must have a .docx extension.')
    try:
        raw = path.read_bytes()
        with ZipFile(BytesIO(raw)) as archive:
            body_file = archive.getinfo('word/document.xml')
            if body_file.file_size > 16 * 1024 * 1024:
                raise ValueError(f'{label} body XML exceeds 16 MiB.')
            root = ElementTree.fromstring(archive.read(body_file))
    except (OSError, BadZipFile, KeyError, ElementTree.ParseError, RuntimeError, NotImplementedError) as error:
        raise ValueError(f'{label} could not be read as a .docx. {error}') from error

    namespace = next((uri for uri in WORD_NAMESPACES if root.tag == f'{{{uri}}}document'), None)
    body = root.find(f'{{{namespace}}}body') if namespace else None
    if body is None:
        raise ValueError(f'{label} is missing its main body.')
    text = '\n'.join(document_blocks(body, namespace))
    if not text.strip():
        raise ValueError(f'{label} has no extractable body text.')
    return raw, text + '\n'


def decode_script(raw, label='Narration'):
    try:
        text = raw.decode('utf-8')
    except UnicodeDecodeError as error:
        raise ValueError(f'{label} must be UTF-8 (invalid byte at offset {error.start}).') from error
    if not text.strip():
        raise ValueError(f'{label} is empty.')
    return text


def read_source_text(path, kind):
    label = f'{kind} ({path})'
    try:
        raw = path.read_bytes()
    except OSError as error:
        raise ValueError(f'{label} could not be read. {error.strerror}.') from error
    decode_script(raw, label)
    return raw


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


def load_storyboard(draft):
    text = decode_script((draft / NARRATION).read_bytes())
    storyboard = draft / STORYBOARD
    return review_storyboard(storyboard, storyboard.read_bytes(), text)


def initialize(script, proposal, destination, *, article=None, document=None, topic=None, research_notes=None):
    if topic is not None and research_notes is None:
        raise ValueError('--topic requires --research-notes.')
    if topic is None and research_notes is not None:
        raise ValueError('--research-notes requires --topic.')
    raw = script.read_bytes()
    text = decode_script(raw)
    # Validate and persist the same proposal snapshot.
    proposal_text = proposal.read_bytes()
    review_storyboard(proposal, proposal_text, text)
    files = [(NARRATION, raw), (STORYBOARD, proposal_text)]
    if article is not None:
        files.append((ARTICLE, read_source_text(article, 'Article')))
    elif document is not None:
        document_raw, document_text = read_document(document)
        files.extend(((DOCUMENT, document_raw), (DOCUMENT_TEXT, document_text.encode('utf-8'))))
    elif topic is not None:
        if not topic.strip():
            raise ValueError('Topic is empty.')
        files.extend((('source-topic.txt', topic.encode('utf-8')),
                      ('research-notes.md', read_source_text(research_notes, 'Research notes'))))
    try:
        destination.mkdir()
    except FileExistsError as error:
        raise ValueError(f'{destination} already exists. Choose a new draft directory.') from error

    created = []
    try:
        for name, contents in files:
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
    source = init.add_mutually_exclusive_group()
    source.add_argument('--article', type=Path, help='Save the original UTF-8 article with the draft')
    source.add_argument('--document', type=Path, help='Save a Word document and its body text with the draft')
    source.add_argument('--topic', help='Save the programming topic with the draft')
    init.add_argument('--research-notes', type=Path, help='UTF-8 research notes for --topic')
    extract = commands.add_parser('extract-document', help='Print the body text of a Word document')
    extract.add_argument('document', type=Path)
    for name, help_text in (
        ('validate', 'Check the saved scene breakdown'),
        ('review', 'Show the saved scene breakdown and narration excerpts as JSON'),
    ):
        command = commands.add_parser(name, help=help_text)
        command.add_argument('draft', type=Path)

    options = parser.parse_args()
    try:
        if options.command == 'init':
            initialize(options.script, options.proposal, options.draft,
                       article=options.article, document=options.document,
                       topic=options.topic, research_notes=options.research_notes)
            print(f'Created draft at {options.draft}')
        elif options.command == 'extract-document':
            _, text = read_document(options.document)
            sys.stdout.reconfigure(encoding='utf-8')
            print(text, end='')
        else:
            result = load_storyboard(options.draft)
            if options.command == 'review':
                sys.stdout.reconfigure(encoding='utf-8', errors='backslashreplace')
                print(json.dumps(result, ensure_ascii=False, indent=2))
            else:
                print(f"Valid storyboard with {len(result['scenes'])} scenes.")
    except (OSError, ValueError) as error:
        parser.exit(2, f'{error}\n')


if __name__ == '__main__':
    main()
