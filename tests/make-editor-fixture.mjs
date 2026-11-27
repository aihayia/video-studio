import { execFile } from 'node:child_process';
import { constants } from 'node:fs';
import { copyFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const directory = process.argv[2];
if (!directory) throw new Error('Pass the destination for the editor test fixture');

await mkdir(directory, { recursive: true });
await run(process.env.VIDEO_STUDIO_FFMPEG ?? 'ffmpeg', [
  '-v', 'error', '-nostdin', '-n',
  '-f', 'lavfi', '-i', 'testsrc2=size=270x480:rate=30:duration=90',
  '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=90',
  '-vf', 'scale=1080:1920:flags=neighbor',
  '-c:v', 'libx264', '-threads:v', '2', '-preset', 'ultrafast', '-crf', '29', '-g', '30', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart',
  join(directory, 'database-index-clean-preview.mp4'),
]);
await copyFile(new URL('./fixtures/editor-pilot.vtt', import.meta.url),
  join(directory, 'database-index-synthetic.vtt'), constants.COPYFILE_EXCL);
