import { execFile } from 'node:child_process';
import { access, mkdtemp, readdir, rm, rmdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { ProjectError } from './editor-project.mjs';

const run = promisify(execFile);
export const bundlePattern = /^[a-f0-9]{12}-[a-f0-9]{8}$/;

async function findTool(candidates) {
  for (const path of candidates.filter(Boolean)) {
    if (await access(path).then(() => true, () => false)) return path;
  }
  return null;
}

export async function findFFmpeg(root) {
  const ffmpegRoot = join(root, '.local-render/ffmpeg');
  const installs = await readdir(ffmpegRoot, { withFileTypes: true }).catch(() => []);
  const bins = installs.filter((entry) => entry.isDirectory()).map(({ name }) => join(ffmpegRoot, name, 'bin'));
  return Promise.all([
    findTool([process.env.VIDEO_STUDIO_FFMPEG, ...bins.map((bin) => join(bin, 'ffmpeg.exe'))]),
    findTool([process.env.VIDEO_STUDIO_FFPROBE, ...bins.map((bin) => join(bin, 'ffprobe.exe'))]),
  ]);
}

export function findChrome() {
  return findTool([process.env.VIDEO_STUDIO_CHROME,
    join(process.env.ProgramFiles ?? 'C:/Program Files', 'Google/Chrome/Application/chrome.exe')]);
}

export function findPython(root) {
  return findTool([process.env.VIDEO_STUDIO_PYTHON, join(root, '.local-render/venv/Scripts/python.exe')]);
}

async function toolchain(root) {
  const [python, chrome, [ffmpeg, ffprobe]] = await Promise.all([
    findPython(root),
    findChrome(),
    findFFmpeg(root),
  ]);
  if (!python || !chrome || !ffmpeg || !ffprobe) {
    throw new ProjectError(503, 'Export requires the local Python, Chrome, FFmpeg, and FFprobe toolchain.');
  }
  return { python, chrome, ffmpeg, ffprobe };
}

export async function exportRevision({ root, projectDirectory, cleanVideo, mediaDirectory, snapshot }) {
  const { python, chrome, ffmpeg, ffprobe } = await toolchain(root);
  const directory = await mkdtemp(join(projectDirectory, 'export-'));
  const savedFile = join(directory, 'editor_project.json');
  try {
    await writeFile(savedFile, snapshot.source, 'utf8');
    const { stdout } = await run(python, [
      '-B', '-m', 'scripts.render_pilot_captions', '--chrome', chrome, '--ffmpeg', ffmpeg, '--ffprobe', ffprobe,
      '--saved-project', savedFile, '--expect-revision', snapshot.revision, '--clean-video', cleanVideo,
      '--output-directory', mediaDirectory, '--json-result',
    ], { cwd: root, timeout: 600_000, windowsHide: true });
    const result = JSON.parse(stdout);
    if (result.revision !== snapshot.revision || !bundlePattern.test(result.bundle)) {
      throw new Error('Exporter returned an invalid bundle');
    }
    return result;
  } catch (error) {
    if (error.code === 2 && error.stdout) {
      let diagnostic;
      try {
        diagnostic = JSON.parse(error.stdout);
      } catch (parseError) {
        if (!(parseError instanceof SyntaxError)) throw parseError;
      }
      if (typeof diagnostic?.inputError === 'string') throw new ProjectError(422, diagnostic.inputError);
    }
    if (error.stderr?.includes('Caption exceeds its safe area')) {
      throw new ProjectError(422, 'A subtitle is too long for the export layout. Shorten it and save again.');
    }
    process.stderr.write(`Editor export failed: ${error.stderr || error.message}\n`);
    throw new ProjectError(500, 'Export failed. See the local server terminal for details.');
  } finally {
    await rm(savedFile, { force: true });
    await rmdir(directory);
  }
}
