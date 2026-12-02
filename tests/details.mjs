// Screenshot the details card after the film (scrolled to it) at a size: node tests/details.mjs 390x844 [url]
import { chromium } from 'playwright';
const [w, h] = (process.argv[2] || '390x844').split('x').map(Number);
const url = process.argv[3] || 'http://127.0.0.1:5173/';
const b = await chromium.launch({ channel: 'msedge' });
const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
await p.goto(url);
await p.waitForFunction(() => window.__wild && !document.querySelector('#startBtn').disabled, null, { timeout: 60000 });
await p.click('#startBtn', { force: true });
await p.evaluate(() => window.__wild.tl.progress(1));
await p.waitForTimeout(1200);
await p.evaluate(() => document.querySelector('#details').scrollIntoView());
await p.waitForTimeout(800);
const r = await p.evaluate(() => { const c = document.querySelector('.details'), k = document.querySelector('.card').getBoundingClientRect(); return { h: c.offsetHeight, card: Math.round(k.height), right: Math.round(k.right), vw: innerWidth, vh: innerHeight, scrollW: document.documentElement.scrollWidth }; });
console.log(JSON.stringify(r));
await p.screenshot({ path: `test-output/details-${w}x${h}.png` });
await b.close();
