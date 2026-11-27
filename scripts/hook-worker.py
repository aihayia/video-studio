"""Render a staged Hook source supplied on stdin and return its MP4 on stdout."""

from fractions import Fraction
from pathlib import Path
from shutil import copyfileobj, copytree
import subprocess
import sys
from tempfile import TemporaryDirectory

from src.engines.contracts import RenderJob
from src.engines.registry import resolve_engine


def main():
    with TemporaryDirectory() as directory:
        workspace = Path(directory)
        copytree('configs', workspace / 'configs')
        source = workspace / 'fixtures/database-index/hook.py'
        source.parent.mkdir(parents=True)
        source.write_bytes(sys.stdin.buffer.read(128 * 1024))
        adapter = resolve_engine('manim')
        result = adapter.render(RenderJob(source, 'Hook', 'production_portrait', workspace / 'output'))
        if result.diagnostics:
            sys.exit(result.diagnostics[-4000:])
        if result.artifact.duration != Fraction(5):
            sys.exit('The Hook must render exactly 5 seconds.')
        subprocess.run(
            ['ffmpeg', '-v', 'error', '-xerror', '-i', str(result.artifact.path),
             '-map', '0:v:0', '-f', 'null', '-'],
            check=True,
        )
        with result.artifact.path.open('rb') as video:
            copyfileobj(video, sys.stdout.buffer)


if __name__ == '__main__':
    main()
