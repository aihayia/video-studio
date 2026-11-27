import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve('.');
const local = join(root, '.local-render');
const output = join(local, 'database-index', 'synthetic');
const runtime = join(local, 'narrator', 'node_modules');
const { KokoroTTS } = await import(pathToFileURL(join(runtime, 'kokoro-js', 'dist', 'kokoro.js')));

const phrases = (await readFile(join(root, 'fixtures', 'database-index', 'caption-phrases.txt'), 'utf8'))
  .trim().split(/\r?\n/).map((line) => line.split('|').map((phrase) => phrase.trim()));
await mkdir(output, { recursive: true });
const model = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' })
  .catch((error) => {
    console.error(error.message, error.cause?.code ?? '');
    process.exit(1);
  });
const manifest = [];

for (const [scene, line] of phrases.entries()) {
  const clips = [];
  for (const [index, text] of line.entries()) {
    const file = `scene-${scene + 1}-phrase-${index + 1}.wav`;
    const audio = await model.generate(text, { voice: 'af_heart', speed: 0.92 });
    await audio.save(join(output, file));
    clips.push({ text, file });
  }
  manifest.push(clips);
  process.stdout.write(`Synthesized scene ${scene + 1} (${clips.length} phrases).\n`);
}
await writeFile(join(output, 'phrases.json'), JSON.stringify(manifest, null, 2) + '\n');
