import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const config = JSON.parse(await readFile(process.argv[2], 'utf8'));
const { chromium } = await import(pathToFileURL(resolve('.local-render/browser/node_modules/playwright-core/index.mjs')));
const browser = await chromium.launch({ executablePath: config.chrome });
try {
  const page = await browser.newPage({ viewport: { width: 360, height: 640 }, deviceScaleFactor: config.scale });
  await page.goto(pathToFileURL(config.page).href);
  await page.evaluate((args) => window.mountCaptions(args), config);
  const seek = (time) => page.evaluate((seconds) => window.seekCaption(seconds), time);
  assert.equal(await seek(-1), '');
  const capture = (name) => page.screenshot({
    path: join(config.images, name), omitBackground: true,
    clip: { x: 0, y: config.bandTop, width: 360, height: 640 - config.bandTop },
  });
  await capture('blank.png');
  for (const [index, cue] of config.cues.entries()) {
    const previous = config.cues[index - 1];
    const next = config.cues[index + 1];
    assert.equal(await seek(cue.start - 0.000001), previous?.end === cue.start ? previous.text : '');
    assert.equal(await seek(cue.end), next?.start === cue.end ? next.text : '');
    assert.equal(await seek(cue.start), cue.text);
    await page.evaluate(() => document.fonts.ready);
    const box = await page.locator('#caption').boundingBox();
    assert(box.x >= 20 && box.x + box.width <= 340 && box.y >= 555 && box.y + box.height <= 614,
      `Caption exceeds its safe area: ${cue.text}`);
    await capture(`${index}.png`);
  }
} finally {
  await browser.close();
}
