import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';

import { findFFmpeg } from './editor-export.mjs';
import { ProjectError } from './editor-project.mjs';

const run = promisify(execFile);
const maxWaveBytes = 16 * 1024 * 1024;

export function audioVideo(directory, take, hook) {
  return join(directory, 'hook-audio', take, `${hook ?? 'original'}.mp4`);
}

export async function readWave(request) {
  if (request.headers['content-type'] !== 'audio/wav') {
    throw new ProjectError(415, 'Choose a PCM WAV recording.');
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length <= maxWaveBytes) chunks.push(chunk);
  }
  if (length > maxWaveBytes) throw new ProjectError(413, 'Choose a WAV recording under 16 MiB.');
  return Buffer.concat(chunks);
}

export async function prepareAudioVideo({ root, picture, output, wave }) {
  const [ffmpeg, ffprobe] = await findFFmpeg(root);
  if (!ffmpeg || !ffprobe) throw new ProjectError(503, 'FFmpeg and FFprobe are required to replace Hook narration.');
  const directory = dirname(output);
  const take = join(directory, 'take.wav');
  const temporary = join(directory, `${randomUUID()}.mp4`);
  const options = { timeout: 60_000, windowsHide: true };
  try {
    if (wave) {
      await mkdir(directory, { recursive: true });
      await writeFile(take, wave, { flag: 'wx' });
      const { stdout } = await run(ffprobe, [
        '-v', 'error', '-f', 'wav', '-show_entries', 'stream=codec_type,codec_name,duration',
        '-of', 'json', take,
      ], options);
      const streams = JSON.parse(stdout).streams;
      const duration = Number(streams[0]?.duration);
      if (streams.length !== 1 || streams[0].codec_type !== 'audio' ||
          !streams[0].codec_name?.startsWith('pcm_') || !(duration > 0)) {
        throw new ProjectError(422, 'Choose a valid PCM WAV recording.');
      }
      if (duration > 5) throw new ProjectError(422, 'The Hook recording must be at most 5 seconds.');
    }
    await run(ffmpeg, [
      '-nostdin', '-n', '-v', 'error', '-xerror', '-i', picture, '-f', 'wav', '-i', take,
      '-filter_complex',
      '[1:a]aformat=sample_rates=48000:channel_layouts=mono,apad,atrim=end_sample=240000,asetpts=N/SR/TB[hook];' +
        // AAC decoders can expose padding from the last packet beyond the pilot timeline.
        '[0:a]aformat=sample_rates=48000:channel_layouts=mono,atrim=start_sample=240000:end_sample=4320000,asetpts=N/SR/TB[rest];' +
        '[hook][rest]concat=n=2:v=0:a=1[audio]',
      '-map', '0:v:0', '-map', '[audio]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '96k',
      '-movie_timescale', '48000', '-movflags', '+faststart', temporary,
    ], options);
    const { stdout } = await run(ffprobe, [
      '-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=start_time,duration',
      '-of', 'json', temporary,
    ], options);
    const [audio] = JSON.parse(stdout).streams;
    if (Number(audio?.start_time) !== 0 || Number(audio?.duration) !== 90) {
      throw new ProjectError(422, 'The replacement must preserve the pilot’s 90-second audio timeline.');
    }
    await rename(temporary, output);
  } catch (error) {
    if (error instanceof ProjectError) throw error;
    throw new ProjectError(422, 'Could not prepare Hook narration. Check the PCM WAV and pilot media.');
  } finally {
    await rm(temporary, { force: true });
  }
}
