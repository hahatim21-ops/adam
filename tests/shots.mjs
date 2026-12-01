// Screenshots at key moments (deterministic: the timeline is paused and seeked), on phone and desktop.
//   node tests/shots.mjs                      # all sizes, default moments
//   node tests/shots.mjs --sizes=desktop --times=0.5,2,4
//   node tests/shots.mjs --video              # also record real-time videos (test-output/video)
// Expects the dev server on http://127.0.0.1:5173 (npm run dev) unless --url is given.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] || d;
const URL_ = arg('url', 'http://127.0.0.1:5173/');
const SIZES = {
  phone: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  'phone-lg': { width: 430, height: 932, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  'phone-916': { width: 405, height: 720, deviceScaleFactor: 2, isMobile: true, hasTouch: true },   // exactly 9:16
  desktop: { width: 1440, height: 900, deviceScaleFactor: 1 },
};
const sizes = arg('sizes', Object.keys(SIZES).join(',')).split(',');
const times = arg('times', '0.6,1.6,2.6,3.6,4.4,5.0,5.6,6.4,7.2,7.75,8.6,9.3,10.2,11.3,12.2,12.7,14.5,17.5,19.2,20.5,21.4,22.2,23.2,24.0,26').split(',').map(Number);
const video = process.argv.includes('--video');

// Playwright's own Chromium can't play H.264 video, so use installed Edge/Chrome (override with --channel=chrome)
const browser = await chromium.launch({ channel: arg('channel', 'msedge') });
for (const name of sizes) {
  const vp = SIZES[name];
  const dir = `test-output/${name}`;
  mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.deviceScaleFactor, isMobile: !!vp.isMobile, hasTouch: !!vp.hasTouch });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  await page.goto(URL_ + '?nosound', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__wild, null, { timeout: 30000 });
  await page.screenshot({ path: `${dir}/00-start.png` });
  await page.evaluate(() => document.querySelector('#start').classList.add('gone'));
  await page.waitForTimeout(800);
  for (const t of times) {
    await page.evaluate((t) => window.__wild.seek(t), t);
    await page.waitForTimeout(120);
    await page.screenshot({ path: `${dir}/t${String(t.toFixed(2)).padStart(6, '0')}.png` });
  }
  console.log(name, 'done', errors.length ? '\n  ' + errors.join('\n  ') : '(no console errors)');
  await ctx.close();

  if (video) {
    mkdirSync('test-output/video', { recursive: true });
    const vctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, recordVideo: { dir: `test-output/video/${name}`, size: { width: vp.width, height: vp.height } } });
    const vp2 = await vctx.newPage();
    await vp2.goto(URL_ + '?nosound', { waitUntil: 'networkidle' });
    await vp2.waitForFunction(() => window.__wild);
    await vp2.click('#startBtn', { force: true });   // the button gently "breathes", so it's never "stable"
    await vp2.waitForTimeout(27000);
    await vctx.close();
  }
}
await browser.close();
