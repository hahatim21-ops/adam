import { gsap } from 'gsap';

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const progress = (t, start, dur) => clamp((t - start) / dur, 0, 1);

const easeCache = {};
export const ease = (name) => (easeCache[name] ||= gsap.parseEase(name));

export const lerpCam = (a, b, k) => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k) });

/** Small seeded RNG so particles are identical on every play (and when scrubbing). */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Create an element. `box` = [x0, y0, x1, y1] in source pixels positions it inside the world. */
export function el(tag, cls, parent, box) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (box) place(e, box);
  if (parent) parent.appendChild(e);
  return e;
}
export function place(e, [x0, y0, x1, y1]) {
  Object.assign(e.style, { left: x0 + 'px', top: y0 + 'px', width: x1 - x0 + 'px', height: y1 - y0 + 'px' });
}
