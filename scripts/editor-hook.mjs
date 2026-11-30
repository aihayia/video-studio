import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';

import { findFFmpeg } from './editor-export.mjs';
import { ProjectError } from './editor-project.mjs';

const run = promisify(execFile);
export function hookVideo(projectDirectory, id) {
  return join(projectDirectory, 'hooks', id, 'video.mp4');
}

export async function renderInContainer(source, { label = 'Hook', args = [] } = {}) {
  const container = `video-studio-manim-${randomUUID().replaceAll('-', '')}`;
  const process = run('docker', [
    'run', '--rm', '-i', '--name', container, '--pull=never', '--network=none',
    '--read-only', '--tmpfs', '/tmp:rw,nosuid,nodev,size=512m,mode=1777',
    '--cap-drop=ALL', '--security-opt=no-new-privileges', '--user=65534:65534',
    '--memory=1g', '--cpus=2', '--pids-limit=128', '--env', 'HOME=/tmp',
    '--env', 'OPENBLAS_NUM_THREADS=2', 'video-studio-hook:local', ...args,
  ], { encoding: 'buffer', maxBuffer: 32 * 1024 * 1024, timeout: 180_000, windowsHide: true });
  process.child.stdin.on('error', () => {});
  process.child.stdin.end(source, 'utf8');
  try {
    return (await process).stdout;
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 125) {
      throw new ProjectError(503, 'Start Docker and build the local Manim worker image before rendering.');
    }
    if (error.killed || error.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') {
      throw new ProjectError(422, `The ${label} render exceeded its time or output limit.`);
    }
    throw new ProjectError(422, error.stderr?.toString().trim().slice(-4000) || `The ${label} render failed.`);
  } finally {
    if (process.child.killed) {
      await run('docker', ['rm', '-f', container], { timeout: 10_000, windowsHide: true }).catch(() => {});
    }
  }
}

async function streamsOf(ffprobe, file) {
  const { stdout } = await run(ffprobe, [
    '-v', 'error', '-show_entries', 'stream=codec_type,width,height,avg_frame_rate,nb_frames,start_time,duration',
    '-of', 'json', file,
  ]);
  return JSON.parse(stdout).streams;
}

function matchesPortrait(stream, frames) {
  return stream?.width === 1080 && stream.height === 1920 && stream.avg_frame_rate === '30/1' &&
    Number(stream.nb_frames) === frames && Number(stream.start_time) === 0 &&
    Number(stream.duration) === frames / 30;
}

export async function renderHook({ root, cleanVideo, source, output }) {
  const [ffmpeg, ffprobe] = await findFFmpeg(root);
  if (!ffmpeg || !ffprobe) throw new ProjectError(503, 'FFmpeg and FFprobe are required to replace the Hook.');
  const picture = join(dirname(output), 'hook.mp4');
  await writeFile(picture, await renderInContainer(source));
  try {
    const hookStreams = await streamsOf(ffprobe, picture);
    if (!matchesPortrait(hookStreams.find(({ codec_type }) => codec_type === 'video'), 150)) {
      throw new ProjectError(422, 'The Hook must render 150 portrait frames at 30 fps.');
    }
    await run(ffmpeg, [
      '-v', 'error', '-i', cleanVideo, '-i', picture,
      '-filter_complex', '[0:v]trim=start_frame=150,setpts=PTS-STARTPTS[rest];' +
        '[1:v][rest]concat=n=2:v=1:a=0,setpts=N/(30*TB)[video]',
      '-map', '[video]', '-map', '0:a:0', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '12',
      '-r', '30', '-pix_fmt', 'yuv420p', '-c:a', 'copy', '-movie_timescale', '48000', '-movflags', '+faststart', output,
    ], { timeout: 180_000, windowsHide: true });
    const streams = await streamsOf(ffprobe, output);
    const narration = streams.find(({ codec_type }) => codec_type === 'audio');
    if (!matchesPortrait(streams.find(({ codec_type }) => codec_type === 'video'), 2700) ||
        Number(narration?.start_time) !== 0 || Number(narration?.duration) !== 90) {
      throw new ProjectError(422, 'The replacement must preserve the 90-second pilot picture and narration timing.');
    }
  } catch (error) {
    if (error instanceof ProjectError) throw error;
    throw new ProjectError(422, 'The rendered Hook could not be composed with the original pilot.');
  }
}

export function readHookSource(root, projectDirectory, id) {
  return readFile(id
    ? join(projectDirectory, 'hooks', id, 'source.py')
    : join(root, 'fixtures/database-index/hook.py'), 'utf8');
}
