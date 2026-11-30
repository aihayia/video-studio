import { execFile } from 'node:child_process';
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

import { ProjectError } from './editor-project.mjs';
import { findFFmpeg } from './editor-export.mjs';

const run = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url));
const kokoro = join(root, '.local-render/narrator/node_modules/kokoro-js/dist/kokoro.js');
const voices = [
  { id: 'kokoro', label: 'Kokoro-82M · Heart', language: 'English', preset: 'af_heart' },
  { id: 'vieneu', label: 'VieNeu-TTS v3 Turbo ONNX FP32 · Hải Đăng', language: 'Vietnamese',
    preset: 'Hải Đăng', executable: 'VIDEO_STUDIO_VIENEU_PYTHON', module: 'vieneu' },
  { id: 'zerotts', label: 'ZeroTTS · Mai Chi', language: 'Vietnamese',
    preset: 'maichi', executable: 'VIDEO_STUDIO_ZEROTTS_PYTHON', module: 'zerotts' },
];
const options = { cwd: root, windowsHide: true, timeout: 15_000 };
let kokoroModel;
let pendingKokoro = Promise.resolve();

function interpreter(engine) {
  return process.env[engine.executable] || join(root, '.local-render/narrator', engine.id,
    process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
}

export async function listNarrationVoices() {
  const [ffmpeg] = await findFFmpeg(root);
  return Promise.all(voices.map(async (engine) => {
    const { id, label, language, executable, module } = engine;
    if (!ffmpeg) return { id, label, language, available: false, reason: 'Install FFmpeg to prepare PCM WAV takes.' };
    try {
      if (id === 'kokoro') {
        await access(kokoro);
      } else {
        const python = interpreter(engine);
        if (!isAbsolute(python)) throw new Error('Expected an absolute interpreter path');
        await run(python, ['-c', `import importlib.util, sys; sys.exit(importlib.util.find_spec('${module}') is None)`], options);
      }
      return { id, label, language, available: true };
    } catch {
      const reason = id === 'kokoro' ? 'Install Kokoro in .local-render/narrator.' :
        `Set ${executable} to an absolute Python path with ${module} installed.`;
      return { id, label, language, available: false, reason };
    }
  }));
}

export async function synthesizeNarration({ text, voice }) {
  const preset = voices.find(({ id }) => id === voice);
  if (!preset) throw new ProjectError(400, 'Choose a narration voice.');
  const directory = await mkdtemp(join(tmpdir(), 'studio-speech-'));
  const output = join(directory, 'take.wav');
  const pcm = join(directory, 'pcm.wav');
  try {
    if (voice === 'kokoro') {
      const next = pendingKokoro.then(async () => {
        const { KokoroTTS } = await import(pathToFileURL(kokoro).href);
        kokoroModel ??= await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
          dtype: 'q8', device: 'cpu',
        });
        const audio = await kokoroModel.generate(text, { voice: preset.preset });
        await audio.save(output);
      });
      pendingKokoro = next.catch(() => {});
      await next;
    } else {
      const input = join(directory, 'narration.txt');
      await writeFile(input, text, 'utf8');
      await run(interpreter(preset), [
        '-B', '-m', 'scripts.synthesize_scene_narration', voice, preset.preset, input, output,
      ], { ...options, timeout: 600_000, env: {
        ...process.env, PYTHONUTF8: '1',
        HF_HOME: process.env.HF_HOME || join(root, '.local-render/narrator/models/huggingface'),
      } });
    }
    const [ffmpeg] = await findFFmpeg(root);
    await run(ffmpeg, ['-nostdin', '-v', 'error', '-i', output, '-map', '0:a:0',
      '-ac', '1', '-ar', '48000', '-c:a', 'pcm_s16le', pcm], options);
    return await readFile(pcm);
  } catch {
    throw new ProjectError(502, `${preset.label} could not generate narration. Check the local runtime and model files, then retry.`);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

export function pcmWaveDuration(bytes) {
  const invalid = () => new ProjectError(502, 'The voice engine did not produce a valid PCM WAV.');
  if (!Buffer.isBuffer(bytes) || bytes.length < 44 || bytes.length > 128 * 1024 * 1024 ||
      bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WAVE' ||
      bytes.readUInt32LE(4) !== bytes.length - 8) throw invalid();
  let rate = 0;
  let alignment = 0;
  let data = 0;
  for (let offset = 12; offset + 8 <= bytes.length;) {
    const type = bytes.toString('ascii', offset, offset + 4);
    const size = bytes.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (start + size > bytes.length) throw invalid();
    if (type === 'fmt ' && size >= 16) {
      const channels = bytes.readUInt16LE(start + 2);
      const bits = bytes.readUInt16LE(start + 14);
      alignment = bytes.readUInt16LE(start + 12);
      rate = bytes.readUInt32LE(start + 4);
      if (bytes.readUInt16LE(start) !== 1 || ![8, 16, 24, 32].includes(bits) ||
          !channels || alignment !== channels * bits / 8 || bytes.readUInt32LE(start + 8) !== rate * alignment) {
        throw invalid();
      }
    } else if (type === 'data') {
      data = size;
    }
    offset = start + size + size % 2;
  }
  if (!rate || !alignment || !data || data % alignment) throw invalid();
  return data / (rate * alignment);
}
