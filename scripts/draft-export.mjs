import { execFile } from 'node:child_process';
import { access, mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { chromium } from 'playwright-core';

import { draftFps } from '../editor/draft-export-state.mjs';
import { findChrome, findFFmpeg, findPython } from './editor-export.mjs';
import { ProjectError } from './editor-project.mjs';

const run = promisify(execFile);
const profile = 'draft_portrait';

async function captureFrame(page, scene, frame) {
  const fps = scene.preview.fps;
  await page.evaluate((index) => window.studioCaptureFrame(index), frame);
  const readiness = await page.waitForFunction(({ id, frame, fps }) => {
    const stage = document.querySelector('.scene-preview-stage');
    if (stage?.dataset.captureId !== id || Number(stage.dataset.frame) !== frame) return false;
    const error = stage.querySelector('.scene-layer-error');
    if (error) return { error: error.textContent };
    if ([...stage.querySelectorAll('iframe')].some((iframe) => iframe.dataset.readyFrame !== String(frame))) return false;
    const video = stage.querySelector('video');
    if (video && (video.readyState < 2 || video.seeking ||
      Math.abs(video.currentTime - (frame + .5) / fps) > .003)) return false;
    return { ready: true };
  }, { id: scene.id, frame, fps }, { timeout: 10000 });
  try {
    const result = await readiness.jsonValue();
    if (result.error) throw new Error(result.error);
  } finally {
    await readiness.dispose();
  }
}

export async function buildDraftExport({ root, draft, origin, output, captionsOutput, staging, narrationDirectory }) {
  const [python, chrome, [ffmpeg, ffprobe]] = await Promise.all([findPython(root), findChrome(), findFFmpeg(root)]);
  if (!python || !chrome || !ffmpeg || !ffprobe) {
    throw new ProjectError(503, 'Draft export needs the local Python, Chrome, FFmpeg, and FFprobe toolchain.');
  }
  const renders = join(staging, 'renders', profile);
  await mkdir(renders, { recursive: true });
  const command = { cwd: root, timeout: 600_000, windowsHide: true };
  for (const [index, scene] of draft.scenes.entries()) {
    const audio = join(narrationDirectory, scene.take.filename);
    if (!(await access(audio).then(() => true, () => false))) {
      throw new ProjectError(422, `Scene ${index + 1}: narration WAV is missing.`);
    }
  }

  const browser = await chromium.launch({ executablePath: chrome, timeout: 15000 }).catch(() => {
    throw new ProjectError(503, 'Chrome could not start for draft export.');
  });
  try {
    const page = await browser.newPage({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });
    const media = new Set(draft.scenes.map(({ preview }) => preview.manimUrl).filter(Boolean));
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      const allowed = url.origin === origin && (url.pathname === '/draft-capture' ||
        url.pathname.startsWith('/assets/') || media.has(url.pathname));
      return allowed ? route.continue() : route.abort();
    });
    try {
      const response = await page.goto(origin + '/draft-capture', { timeout: 15000 });
      if (!response?.ok()) throw new Error('Capture page unavailable');
      await page.waitForFunction(() => typeof window.studioCaptureScene === 'function', undefined, { timeout: 10000 });
    } catch {
      throw new ProjectError(503, 'The draft capture page did not load. Rebuild the editor and try again.');
    }
    const stage = page.locator('.scene-preview-stage');
    for (const [index, scene] of draft.scenes.entries()) {
      const frames = join(staging, `frames-${scene.id}`);
      await mkdir(frames);
      let frame = 0;
      try {
        await page.evaluate(({ preview, id }) => window.studioCaptureScene(preview, id),
          { preview: scene.preview, id: scene.id });
        for (; frame < scene.preview.frames; frame++) {
          await captureFrame(page, scene, frame);
          await stage.screenshot({ timeout: 10000, path: join(frames, `frame-${String(frame).padStart(5, '0')}.png`) });
        }
        await run(ffmpeg, ['-nostdin', '-v', 'error', '-xerror', '-framerate', String(draftFps),
          '-i', join(frames, 'frame-%05d.png'), '-an', '-c:v', 'libx264', '-preset', 'fast',
          '-crf', '12', '-pix_fmt', 'yuv420p', join(renders, `scene-${scene.id}.mp4`)], command);
      } catch (error) {
        const cause = (error.stderr?.trim() || error.message).split('\n')[0].slice(0, 400);
        throw new ProjectError(422, `Scene ${index + 1}, frame ${Math.min(frame, scene.preview.frames - 1)}: ${cause}`);
      } finally {
        await rm(frames, { recursive: true, force: true });
      }
    }
  } finally {
    await browser.close();
  }

  let end = 0;
  const scenes = draft.scenes.map((scene) => {
    const start = end;
    end += Array.from(scene.narration).length;
    return { id: scene.id, start, end, goal: scene.goal, visual_intent: scene.goal,
      estimated_seconds: scene.preview.frames / draftFps };
  });
  await Promise.all([
    writeFile(join(staging, 'narration.txt'), draft.approvedScript, 'utf8'),
    writeFile(join(staging, 'storyboard.json'), JSON.stringify({ version: 1, scenes }), 'utf8'),
  ]);
  const captions = join(staging, 'scene-captions.json');
  if (captionsOutput) {
    const cues = Object.fromEntries(draft.scenes.map((scene) => [scene.id, scene.captions ?? []]));
    await writeFile(captions, JSON.stringify(cues), 'utf8');
  }
  try {
    const { stdout } = await run(python, ['-B', '-m', 'scripts.assemble_draft_preview', staging,
      '--profile', profile, '--ffmpeg', ffmpeg, '--ffprobe', ffprobe, '--narration-dir', narrationDirectory,
      ...(captionsOutput ? ['--captions', captions] : [])], command);
    const report = JSON.parse(stdout);
    let start = 0;
    for (const [index, scene] of draft.scenes.entries()) {
      const actual = report.scenes[index];
      if (actual?.id !== scene.id || actual.start_frame !== start || actual.frame_count !== scene.preview.frames) {
        throw new Error(`Scene ${index + 1} frame range changed during assembly.`);
      }
      start += actual.frame_count;
    }
    if (report.frame_count !== start) throw new Error('The assembled draft frame count changed.');
    if (captionsOutput) await rename(report.captions, captionsOutput);
    await rename(report.path, output);
  } catch (error) {
    throw new ProjectError(422, (error.stderr?.trim() || error.message).slice(0, 600));
  }
}
