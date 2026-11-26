import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [configPath] = process.argv.slice(2);
const config = JSON.parse(await readFile(configPath, 'utf8'));
const { chromium } = await import(pathToFileURL(resolve('.local-render/browser/node_modules/playwright-core/index.mjs')));
const browser = await chromium.launch({ executablePath: config.chrome, headless: true });

try {
  const page = await browser.newPage({ viewport: { width: config.width, height: config.height } });
  const output = config.output;
  const samples = [0, 29, 89, 120, 179];
  const saved = new Map();
  const framePath = (index) => join(output, `frame-${String(index).padStart(4, '0')}.png`);
  const liveSource = await readFile(config.live, 'utf8');
  const mount = async (travel, source = liveSource) => {
    await page.goto(pathToFileURL(config.page).href);
    await page.addScriptTag({ content: source });
    await page.evaluate((args) => window.mountFixture(args), {
      theme: config.theme,
      frames: config.frames.map((path) => pathToFileURL(path).href),
      fps: config.fps,
      travel,
    });
  };
  const seek = (index) => page.evaluate((frame) => window.seekFrame(frame), index);
  await mkdir(output, { recursive: true });
  await mount(56);
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    const canvas = document.createElement('canvas').getContext('2d');
    const width = (family, fallback) => {
      canvas.font = `22px ${family}, ${fallback}`;
      return canvas.measureText('Hybrid render 123').width;
    };
    return {
      interDetected: width('Inter', 'monospace') === width('Inter', 'serif'),
    };
  });
  const captureStart = performance.now();
  for (let index = 0; index < config.frames.length; index++) {
    if (index > 0) await page.evaluate(() => window.nextFrame());
    const png = await page.screenshot({ path: framePath(index) });
    if (samples.includes(index)) saved.set(index, png);
  }
  const captureSeconds = (performance.now() - captureStart) / 1000;
  await page.exposeFunction('checkPlaybackFrame', async (index) => {
    assert((await page.screenshot()).equals(saved.get(index)), `Playback mismatch at frame ${index}`);
  });
  await page.evaluate((indices) => window.playFixture(async (index) => {
    if (indices.includes(index)) await window.checkPlaybackFrame(index);
  }), samples);
  for (const index of [120, 0, 179, 29, 89]) {
    await seek(index);
    assert((await page.screenshot()).equals(saved.get(index)), `Seek mismatch at frame ${index}`);
  }
  const edited = liveSource.replace('theme.highlight', 'theme.error');
  assert.notEqual(edited, liveSource, 'Fixture SVG edit did not change the source');
  await mount(56, edited);
  assert(!(await page.screenshot()).equals(saved.get(0)), 'Live SVG edit did not change the frame');
  await mount(0);
  await seek(89);
  assert(!(await page.screenshot()).equals(saved.get(89)), 'Transform edit did not change the frame');
  await writeFile(config.report, JSON.stringify({
    browser: browser.version(), captureSeconds, samples, fonts,
  }, null, 2));
} finally {
  await browser.close();
}
