// Frame-exact capture of ad.html (needs `npx vite` running on :5288).
// node tools/render-ad.mjs --w 1920 --h 1080 --out ../astracad-ad/out/video_h.mp4 [--from 0 --to 30]
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const W = +arg('w', 1920), H = +arg('h', 1080);
const OUT = arg('out', 'ad.mp4');
const URL = arg('url', 'http://localhost:5288/ad.html?render');
const CHROME = arg('chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe');

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader=false',
    `--window-size=${W},${H}`, '--hide-scrollbars', '--force-color-profile=srgb'],
  defaultViewport: { width: W, height: H, deviceScaleFactor: 1 },
});
const page = await browser.newPage();
page.on('console', (m) => { if (m.type() === 'error') console.error('[page]', m.text()); });
page.on('pageerror', (e) => console.error('[pageerror]', e.message));
await page.goto(URL, { waitUntil: 'networkidle0' });
await page.waitForFunction('window.__ready === true', { timeout: 60000 });
const { FPS, DUR } = await page.evaluate(() => window.__ad);
const from = +arg('from', 0), to = +arg('to', DUR);
const gl = await page.evaluate(() => {
  const c = document.createElement('canvas').getContext('webgl2');
  const e = c && c.getExtension('WEBGL_debug_renderer_info');
  return e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown';
});
console.log('renderer:', gl);

const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '12', '-pix_fmt', 'yuv420p', '-r', String(FPS), OUT], { stdio: ['pipe', 'inherit', 'inherit'] });

const n0 = Math.round(from * FPS), n1 = Math.round(to * FPS);
// warm-up so spin/drag state matches a continuous play-through
for (let i = Math.max(0, n0 - 6); i < n0; i++) await page.evaluate((t) => window.__seek(t), i / FPS);
const t0 = Date.now();
for (let i = n0; i < n1; i++) {
  await page.evaluate((t) => window.__seek(t), i / FPS);
  const buf = await page.screenshot({ type: 'jpeg', quality: 97 });
  if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
  if (i % 48 === 0) console.log(`frame ${i}/${n1}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
ff.stdin.end();
await new Promise((r) => ff.on('close', r));
await browser.close();
console.log('wrote', OUT);
