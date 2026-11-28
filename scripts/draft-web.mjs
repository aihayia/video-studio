import { chromium } from 'playwright-core';

import { findChrome } from './editor-export.mjs';
import { ProjectError } from './editor-project.mjs';
import { layerDocument, layerFramePolicy } from '../editor/scene-layer.mjs';

export async function checkDraftWeb(sources, frames, fps) {
  const layers = Object.entries({ Background: sources.background, 'Live web': sources.web })
    .filter(([, source]) => source.trim());
  if (!layers.length) return;
  const chrome = await findChrome();
  if (!chrome) throw new ProjectError(503, 'Configure Chrome to preview background and live web layers.');
  const browser = await chromium.launch({ executablePath: chrome, timeout: 15000 }).catch(() => {
    throw new ProjectError(503, 'Chrome could not start for scene validation.');
  });
  try {
    const page = await browser.newPage({ viewport: { width: 360, height: 640 } });
    const validationPage = 'http://studio-validation.invalid/';
    await page.route('**/*', (route) => route.request().url() === validationPage
      ? route.fulfill({ contentType: 'text/html', headers: { 'Content-Security-Policy': layerFramePolicy },
        body: '<!doctype html><meta charset="utf-8"><body></body>' })
      : route.abort());
    await page.goto(validationPage, { timeout: 10000 });
    for (const [label, source] of layers) {
      try {
        const handle = await page.evaluateHandle((srcdoc) => {
          const iframe = document.createElement('iframe');
          iframe.sandbox = 'allow-scripts';
          iframe.width = 360;
          iframe.height = 640;
          iframe.srcdoc = srcdoc;
          document.body.append(iframe);
          return iframe;
        }, layerDocument(source));
        const frame = await handle.asElement().contentFrame();
        await frame.waitForFunction(() => document.readyState === 'complete' &&
          typeof window.studioDrawFrame === 'function', undefined, { timeout: 5000 });
        for (const index of new Set([0, Math.floor(frames / 2), frames - 1])) {
          let timer;
          try {
            const result = await Promise.race([
              frame.evaluate(([frame, fps]) => window.studioDrawFrame(frame, fps), [index, fps]),
              new Promise((resolve) => { timer = setTimeout(() => resolve('Frame drawing timed out'), 3000); }),
            ]);
            if (result) throw new Error(result);
          } finally {
            clearTimeout(timer);
          }
        }
        await handle.evaluate((iframe) => iframe.remove());
      } catch (error) {
        throw new ProjectError(422, `${label} layer failed: ${error.message.split('\n')[0].slice(0, 300)}`);
      }
    }
  } finally {
    await browser.close();
  }
}
