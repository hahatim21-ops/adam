// 3. Looking through Adam's binoculars: the screen is dark with two lens holes that open on the
// savanna, the focus hunts and locks (the scenes show a pre-blurred copy, see lensBlur), then the
// lenses grow until the savanna fills the screen. No painted binocular frame, no white paper.
import { lens as L, scenes } from '../config.js';
import { ease, progress, lerp } from '../util.js';

const NS = 'http://www.w3.org/2000/svg';

/** How blurred the savanna should look through the lenses at time t (0 = sharp). */
export function lensBlur(t) {
  const local = t - scenes.binos;
  const f = L.focus;
  if (local <= f[0][0]) return 1;
  for (let i = 1; i < f.length; i++) {
    if (local < f[i][0]) return lerp(f[i - 1][1], f[i][1], ease('sine.inOut')(progress(local, f[i - 1][0], f[i][0] - f[i - 1][0])));
  }
  return 0;
}

/** Gentle hand-held sway while looking through the lenses, fading out as they open up. */
export function lensSway(t) {
  const local = t - scenes.binos;
  const a = 1 - ease('power2.in')(progress(local, L.expandAt - 0.3, L.expandDur));
  if (local < 0 || a <= 0) return { x: 0, y: 0, r: 0 };
  return { x: a * (6 * Math.sin(local * 1.1) + 3 * Math.sin(local * 2.3)), y: a * 4 * Math.sin(local * 1.4 + 1), r: a * 0.5 * Math.sin(local * 0.9 + 0.5) };
}

export function createLens({ stageEl }) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'lens-veil');
  svg.innerHTML = `<defs><mask id="lensHoles" maskUnits="userSpaceOnUse">
      <rect class="lv-all" fill="#fff"/><circle class="lv-h" fill="#000"/><circle class="lv-h" fill="#000"/>
    </mask></defs>
    <rect class="lv-all" fill="#120c08" mask="url(#lensHoles)"/>
    <circle class="lv-rim" fill="none" stroke="#3b2a1f"/><circle class="lv-rim" fill="none" stroke="#3b2a1f"/>`;
  stageEl.insertBefore(svg, stageEl.querySelector('#dark'));
  const all = svg.querySelectorAll('.lv-all'), holes = svg.querySelectorAll('.lv-h'), rims = svg.querySelectorAll('.lv-rim');

  return {
    render(t) {
      const local = t - scenes.binos;
      const on = local >= 0 && local < L.expandAt + L.expandDur;
      svg.style.display = on ? 'block' : 'none';
      if (!on) return;
      const vw = stageEl.clientWidth, vh = stageEl.clientHeight;
      svg.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
      for (const r of all) { r.setAttribute('width', vw); r.setAttribute('height', vh); }
      const r0 = Math.min(vw * 0.235, vh * 0.3);
      const open = ease('power2.out')(progress(local, 0, L.irisDur));
      const grow = ease('power2.in')(progress(local, L.expandAt, L.expandDur));
      const r = r0 * open + grow * Math.hypot(vw, vh);
      const sw = lensSway(t);
      const cy = vh * 0.47 + sw.y, gap = r0 * 1.04 * (1 - grow * 0.6);
      [vw / 2 - gap + sw.x, vw / 2 + gap + sw.x].forEach((cx, i) => {
        for (const c of [holes[i], rims[i]]) { c.setAttribute('cx', cx); c.setAttribute('cy', cy); c.setAttribute('r', Math.max(0, r)); }
        rims[i].setAttribute('stroke-width', r0 * 0.09);
      });
      for (const rim of rims) rim.style.opacity = (open * Math.max(0, 1 - grow * 2.2)).toFixed(3);   // rims fade before the lenses overlap
    },
  };
}
