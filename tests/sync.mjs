// Plays the film in real time and logs how far each visible video is from the master clock.
//   node tests/sync.mjs [--url=http://127.0.0.1:5173/] [--size=390x844]
import { chromium } from 'playwright';

const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d;
const url = arg('url', 'http://127.0.0.1:5173/');
const [w, h] = arg('size', '390x844').split('x').map(Number);
const browser = await chromium.launch({ channel: arg('channel', 'msedge') });
const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(url);
await page.waitForFunction(() => window.__wild && !document.querySelector('#startBtn').disabled, null, { timeout: 60000 });
await page.click('#startBtn', { force: true });
for (let i = 0; i < 26; i++) {
  await page.waitForTimeout(1000);
  const r = await page.evaluate(() => {
    const t = window.__wild.tl.time();
    const vids = [...document.querySelectorAll('.vids .vclip')].filter((c) => c.style.display !== 'none' && c.closest('.vids-frame'))
      .map((c) => { const v = c.querySelector('video.vmain'); return { ct: +v.currentTime.toFixed(2), paused: v.paused }; });
    return { t: +t.toFixed(2), vids };
  });
  console.log(r.t, JSON.stringify(r.vids));   // expected clip time: drive t, adam t-4.8, animals t-9.25 (holds at 9.95)
}
console.log(errors.length ? 'errors:\n' + errors.join('\n') : 'no errors');
await browser.close();
