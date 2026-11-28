"""Render a storyboard scene using trusted local Manim source."""

import argparse
import json
import os
from pathlib import Path
import re
from tempfile import TemporaryDirectory

from scripts.script_intake import load_storyboard
from src.engines.contracts import RenderJob
from src.engines.registry import EngineUnavailableError, resolve_engine


PORTRAIT_PROFILES = ('draft_portrait', 'preview_portrait', 'production_portrait')


def validate_scene_id(scene_id):
    if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_-]{0,119}', scene_id):
        raise ValueError('The scene ID must use 1–120 ASCII letters, digits, underscores, or hyphens and start with a letter or digit.')


def scene_artifact(draft, profile, scene_id):
    return draft.resolve() / 'renders' / profile / f'scene-{scene_id}.mp4'


def render_scene(draft, scene_id, source, scene_class, profile, ffprobe):
    validate_scene_id(scene_id)
    ids = [scene['id'] for scene in load_storyboard(draft)['scenes']]
    if scene_id not in ids:
        raise ValueError(f'Unknown scene: {scene_id}.')
    if sum(value.casefold() == scene_id.casefold() for value in ids) > 1:
        raise ValueError(f'Scene IDs must differ by more than letter case to render {scene_id}.')

    adapter = resolve_engine('manim', ffprobe=ffprobe)
    destination = scene_artifact(draft, profile, scene_id)
    output = destination.parent
    job = RenderJob(source.resolve(), scene_class, profile, output)
    validation = adapter.validate(job)
    if validation.diagnostics:
        raise ValueError(validation.diagnostics)
    output.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix='.scene-', dir=output) as directory:
        result = adapter.render(RenderJob(job.scene_file, scene_class, profile, Path(directory)))
        artifact = result.artifact
        if artifact is None or result.diagnostics:
            raise ValueError(result.diagnostics or 'Manim did not return a scene artifact.')
        artifact.path.replace(destination)

    return {
        'path': str(destination),
        'width': artifact.width,
        'height': artifact.height,
        'fps': float(artifact.fps),
        'duration_seconds': float(artifact.duration),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('draft', type=Path)
    parser.add_argument('scene_id')
    parser.add_argument('source', type=Path)
    parser.add_argument('scene_class')
    parser.add_argument('--profile', choices=PORTRAIT_PROFILES, default=PORTRAIT_PROFILES[0])
    parser.add_argument('--ffprobe', default=os.environ.get('VIDEO_STUDIO_FFPROBE', 'ffprobe'))
    options = parser.parse_args()
    try:
        report = render_scene(options.draft, options.scene_id, options.source, options.scene_class,
                              options.profile, options.ffprobe)
    except (OSError, ValueError, EngineUnavailableError) as error:
        parser.exit(2, f'{error}\n')
    print(json.dumps(report, indent=2))


if __name__ == '__main__':
    main()
