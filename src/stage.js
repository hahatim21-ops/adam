// One camera for everything: positions are source-image pixels, mapped to the screen here.
import { geometry, camera as cfg } from './config.js';
import { clamp } from './util.js';

const [W, H] = geometry.size;

export const view = { vw: 1, vh: 1, portrait: false, base: 1, anchorY: 0.5 };

export function measure(stageEl) {
  view.vw = stageEl.clientWidth;
  view.vh = stageEl.clientHeight;
  view.portrait = view.vw / view.vh < 0.9;
  // Portrait (9:16 phones): z = 1 fills the screen height, trimming the painted paper edge.
  view.base = view.portrait ? (view.vh / H) * cfg.portraitFill : Math.max(view.vw / W, view.vh / H);
  view.anchorY = 0.5;
  return view;
}

export const cams = () => (view.portrait ? cfg.portrait : cfg.landscape);

/** Keep the view inside the painting where the painting is big enough to fill it. */
export function resolve(c) {
  const s = view.base * c.z;
  let { x, y } = c;
  const hw = view.vw / (2 * s);
  if (W * s >= view.vw) x = clamp(x, hw, W - hw);
  const top = (view.anchorY * view.vh) / s, bottom = ((1 - view.anchorY) * view.vh) / s;
  if (H * s >= view.vh) y = clamp(y, top, H - bottom);
  return { x, y, s };
}

/** Camera at the end of the dive into the right binocular lens (lens fills the screen). */
export function lensCam() {
  const R = geometry.binoculars.right;
  const s = (1.1 * Math.hypot(view.vw, view.vh)) / (2 * R.r);
  return { x: R.cx, y: R.cy, z: s / view.base };
}

/** First savanna frame: close on the giraffes, tight enough that the painting already
 *  fills the lens while it fades in (so its paper edges never show), then we pull back. */
export function savannaEntryCam() {
  const c = (view.portrait ? cfg.portrait : cfg.landscape).savannaEntry;
  const lensS = view.base * lensCam().z;
  return { x: c.x, y: c.y, z: Math.max(c.z, (0.82 * lensS) / view.base) };
}

/** Screen transform for the world element. */
export function apply(worldEl, c) {
  const r = resolve(c);
  const tx = view.vw / 2 - r.x * r.s;
  const ty = view.anchorY * view.vh - r.y * r.s;
  worldEl.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${r.s})`;
  return r;
}
