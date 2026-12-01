// Phones (9:16): scenes 3–5 on one portrait painting (P3, the plain savanna). The animals move
// (soft warp, no cut-outs), and at party time balloons, bunting, party hats, gifts and the
// invitation text arrive on that same painting. The pieces were cut from the 9:16 party
// painting and are placed by `phoneParty` in config.js. Pure function of time.
import { manifest, geometry, phoneLife, phoneParty as PP, portraitBeats as PB, scenes, lens as LENS, camera as CAM } from '../config.js';
import { el, ease, progress, smooth, rng, clamp, lerp } from '../util.js';
import { Warp, displacement } from '../gl/warp.js';
import { lensBlur, lensSway } from './lens.js';

const G = geometry.portrait;
const [PW, PH] = G.size;

export function createPortrait({ stageEl, images, reduced }) {
  const MP = manifest.portrait.party;
  const layer = el('div', 'pscene');
  stageEl.insertBefore(layer, stageEl.querySelector('.vids') || stageEl.querySelector('#dark'));
  const img = el('div', 'pimg', layer);
  Object.assign(img.style, { width: PW + 'px', height: PH + 'px' });

  const canvas = el('canvas', 'pfill', img);
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'A watercolour savanna with elephants, giraffes, a rhino and lions');
  const warp = new Warp(canvas, { size: [PW, PH], texWidth: PW }).texture(0, images.P3);
  const blur = el('img', 'pfill', img);
  blur.src = 'img/P3-blur.webp';
  blur.alt = '';

  // sky life
  const sun = el('div', 'sun-glow', img, [0, 0, 340, 340]);
  const R = rng(21);
  const birds = Array.from({ length: 5 }, (_, i) => {
    const b = el('div', 'bird', img, [0, 0, 30 + R() * 14, 13]);
    b.innerHTML = '<svg viewBox="0 0 40 16"><path d="M2 11Q11 2 20 10Q29 2 38 11" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
    return { e: b, dx: i * 48 + R() * 30, dy: (i % 3) * 24 + R() * 18, ph: R() * 6 };
  });
  const motes = Array.from({ length: 16 }, () => ({ e: el('i', 'mote', img), x: 150 + R() * 820, y: 700 + R() * 900, v: 5 + R() * 8, ph: R() * 10, s: 4 + R() * 6 }));

  // party pieces, placed on this painting
  const place = (spec, parent = img) => {
    const [x0, y0, x1, y1] = MP[spec.use].box;
    const k = spec.scale || 1, w = (x1 - x0) * k, h = (y1 - y0) * k;
    let box;
    if (spec.at) {                                     // put the hat's measured brim on the head
      const [bx, by] = MP[spec.use].brim || [(x0 + x1) / 2, y1 - 4];
      const left = spec.at[0] - (bx - x0) * k, top = spec.at[1] - (by - y0) * k + 3 * k;
      box = [left, top, left + w, top + h];
    } else box = [spec.center[0] - w / 2, spec.center[1] - h / 2, spec.center[0] + w / 2, spec.center[1] + h / 2];
    const e = el('img', 'sprite party', parent, box);
    e.src = `img/pparty-${spec.use}.webp`;
    e.alt = '';
    return { e, box, at: spec.at };
  };
  const bunting = PP.bunting.map((s) => place(s));
  const balloons = PP.balloons.map((s) => place(s));
  const hats = PP.hats.map((s) => place(s));
  const gifts = PP.gifts.map((s) => place(s));
  const textLayer = el('div', 'pfill', img);
  const tb = ['line1', 'wild', 'date'].map((k) => MP[k].box);
  const tc = [(Math.min(...tb.map((b) => b[0])) + Math.max(...tb.map((b) => b[2]))) / 2, (Math.min(...tb.map((b) => b[1])) + Math.max(...tb.map((b) => b[3]))) / 2];
  const T = PP.text;
  const textPiece = (k) => place({ use: k, scale: T.scale, center: [T.center[0] + (((MP[k].box[0] + MP[k].box[2]) / 2) - tc[0]) * T.scale, T.center[1] + (((MP[k].box[1] + MP[k].box[3]) / 2) - tc[1]) * T.scale] }, textLayer);
  const text = { line1: textPiece('line1'), wild: textPiece('wild'), date: textPiece('date') };
  text.line1.e.alt = "Come celebrate Adam's";
  text.wild.e.alt = 'WILD ONE';
  text.date.e.alt = '20th April 2027';
  for (const b of bunting) b.e.style.transformOrigin = '50% 0';
  for (const b of balloons) b.e.style.transformOrigin = '50% 100%';
  for (const h of hats) h.e.style.transformOrigin = '50% 100%';

  // sparkles (painting pixels) and confetti (screen)
  const sparkLayer = el('div', 'pfill', img);
  const SP = rng(5);
  const bursts = hats.map((h, i) => ({ t: scenes.party + PB.hats + i * 0.13 + 0.18, x: h.at[0], y: h.at[1] - 25, n: 8, big: 0.6 }));
  const targets = [...hats.map((h) => [h.at[0], h.at[1] - 25]), ...balloons.map((b) => [(b.box[0] + b.box[2]) / 2, b.box[1] + 40])];
  for (let k = 0; k < 40; k++) bursts.push({ t: scenes.end + 0.8 + k * 1.9, x: targets[k % targets.length][0], y: targets[k % targets.length][1], n: 6, big: 0.5 });
  const sparks = [];
  for (const b of bursts) for (let i = 0; i < b.n; i++) {
    const ang = (i / b.n) * Math.PI * 2 + SP() * 0.6;
    sparks.push({ t0: b.t, x: b.x, y: b.y, vx: Math.cos(ang) * (50 + SP() * 70) * b.big, vy: Math.sin(ang) * (50 + SP() * 70) * b.big - 15, s: (14 + SP() * 14) * b.big, life: 0.7 + SP() * 0.5 });
  }
  const sparkPool = Array.from({ length: 48 }, () => el('i', 'spark', sparkLayer));
  if (reduced) sparkLayer.style.display = 'none';

  const confLayer = el('div', 'pconfetti', layer);
  const CF = rng(77);
  const colors = ['#D4A359', '#6B8E6B', '#C9805E', '#E8C385', '#8FB08A', '#B5694B', '#89AFC9', '#E39B8B'];
  const confetti = Array.from({ length: 46 }, (_, i) => {
    const e = el('i', 'conf', confLayer);
    const w = 7 + CF() * 8;
    Object.assign(e.style, { width: w + 'px', height: w * (0.5 + CF() * 0.6) + 'px', background: colors[i % colors.length], borderRadius: `${40 + CF() * 20}% ${45 + CF() * 15}%` });
    return { e, x: CF(), y: -0.1 - CF() * 0.25, vx: (CF() - 0.5) * 120, vy: 200 + CF() * 160, spin: (CF() - 0.5) * 900, sway: 15 + CF() * 25, ph: CF() * 6, delay: CF() * 0.5 };
  });

  /* ---------- camera: the painting always fills the phone screen ---------- */
  const C = CAM.phone;
  const L3 = (a, b, k) => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), zoom: lerp(a.zoom, b.zoom, k) });
  function camera(t, vw, vh) {
    const sC = Math.max(vw / PW, vh / PH);
    const pullFrom = scenes.binos + LENS.expandAt - 0.2, pull = LENS.expandDur + 1.3;
    let f;
    if (t < pullFrom) f = C.lensView;
    else if (t < pullFrom + pull) f = L3(C.lensView, C.savanna, ease('power2.inOut')(progress(t, pullFrom, pull)));
    else f = L3(C.savanna, C.savannaDrift, ease('sine.inOut')(progress(t, pullFrom + pull, scenes.party + 0.5 - (pullFrom + pull))));
    f = L3(f, C.party, ease('power2.inOut')(progress(t, scenes.party - 0.2, 1.4)));
    const s = sC * f.zoom;
    const hw = vw / (2 * s), hh = vh / (2 * s);
    const x = PW * s >= vw ? clamp(f.x, hw, PW - hw) : PW / 2;
    const y = PH * s >= vh ? clamp(f.y, hh, PH - hh) : PH / 2;
    return { x, y, s };
  }

  const handlesAt = (set, t, amp) => set.handles.map((h) => {
    const v = h.f(t);
    const amount = h.kind === 'move' ? [v[0] * amp, v[1] * amp] : h.kind === 'breathe' ? 1 + (v - 1) * amp : v * amp;
    return { kind: h.kind, region: h.region, pivot: h.pivot, amount };
  });

  const tp = scenes.party;
  return {
    layer,
    render(t) {
      const on = t >= scenes.binos;
      layer.style.visibility = on ? 'visible' : 'hidden';
      if (!on) return;
      const vw = stageEl.clientWidth, vh = stageEl.clientHeight;
      const c = camera(t, vw, vh);
      const sw = lensSway(t);
      img.style.transform = `translate3d(${(vw / 2 - c.x * c.s + sw.x).toFixed(2)}px,${(vh / 2 - c.y * c.s + sw.y).toFixed(2)}px,0) scale(${c.s.toFixed(5)}) rotate(${sw.r.toFixed(3)}deg)`;

      // the living painting
      const handles = handlesAt(phoneLife.savanna, t, reduced ? 0 : smooth(scenes.binos, scenes.binos + 1.3, t));
      warp.render({ time: t, handles, wind: phoneLife.savanna.wind });
      blur.style.opacity = lensBlur(t).toFixed(3);

      // sun, birds, motes
      const [sx, sy] = G.sunP3;
      sun.style.transform = `translate3d(${sx - 170}px,${sy - 170}px,0) scale(${1 + 0.06 * Math.sin(t * 0.8)})`;
      sun.style.opacity = (0.55 + 0.25 * Math.sin(t * 1.1)).toFixed(3);
      const flock = ((t * 70) % 1700) - 300;
      for (const b of birds) b.e.style.transform = `translate3d(${flock + b.dx}px,${820 + b.dy + 10 * Math.sin(t * 0.7 + b.ph)}px,0) scaleY(${0.55 + 0.45 * Math.cos(t * 9 + b.ph)})`;
      for (const m of motes) {
        m.e.style.transform = `translate3d(${m.x + 14 * Math.sin(t * 0.4 + m.ph)}px,${m.y - ((m.v * t) % 200)}px,0)`;
        m.e.style.opacity = (0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.3 + m.ph))).toFixed(3);
        m.e.style.width = m.e.style.height = m.s + 'px';
      }

      // party pieces arrive on the same painting
      bunting.forEach((b, i) => {
        const p = progress(t, tp + PB.bunting + i * 0.3, 0.9);
        b.e.style.opacity = p > 0 ? 1 : 0;
        b.e.style.clipPath = `inset(-20% ${(100 * (1 - ease('power2.out')(p))).toFixed(2)}% -20% -2%)`;
        b.e.style.transform = `translate3d(0,${-14 * (1 - ease('back.out(1.6)')(p))}px,0) rotate(${(p >= 1 ? 0.8 * Math.sin(t * 1.4 + i * 2) : 0).toFixed(3)}deg)`;
      });
      balloons.forEach((b, i) => {
        const p = progress(t, tp + PB.balloons + i * 0.2, 1.1);
        b.e.style.opacity = Math.min(1, p * 4).toFixed(3);
        b.e.style.transform = `translate3d(0,${220 * (1 - ease('back.out(1.2)')(p)) + (p >= 1 ? 6 * Math.sin(t * 1.6 + i * 1.7) : 0)}px,0) rotate(${(p >= 1 ? 1.5 * Math.sin(t * 1.2 + i) : 0).toFixed(3)}deg)`;
      });
      hats.forEach((h, i) => {
        const p = progress(t, tp + PB.hats + i * 0.13, 0.5);
        const d = displacement(h.at[0], h.at[1], handles);           // hats ride along with the heads
        h.e.style.opacity = p > 0 ? 1 : 0;
        h.e.style.transform = `translate3d(${d.dx}px,${d.dy}px,0) rotate(${d.rot}deg) scale(${ease('back.out(3)')(p)})`;
      });
      gifts.forEach((g, i) => {
        const p = progress(t, tp + PB.gifts + i * 0.22, 0.55);
        g.e.style.opacity = Math.min(1, p * 3).toFixed(3);
        g.e.style.transformOrigin = '50% 100%';
        g.e.style.transform = `translate3d(0,${24 * (1 - ease('power2.out')(p))}px,0) scale(${0.5 + 0.5 * ease('back.out(2.2)')(p)})`;
      });
      const p1 = progress(t, tp + PB.line1, 1.0);
      text.line1.e.style.opacity = p1 > 0 ? 1 : 0;
      text.line1.e.style.clipPath = `inset(-10% ${(100 * (1 - ease('power1.inOut')(p1))).toFixed(2)}% -10% -2%)`;
      const p2 = progress(t, tp + PB.wild, 0.5);
      text.wild.e.style.opacity = Math.min(1, p2 * 2.5).toFixed(3);
      text.wild.e.style.transform = `scale(${1.8 - 0.8 * ease('back.out(2.4)')(p2)})`;
      const p3 = progress(t, tp + PB.date, 0.7);
      text.date.e.style.opacity = ease('power1.out')(p3).toFixed(3);
      text.date.e.style.transform = `translate3d(0,${18 * (1 - ease('power2.out')(p3))}px,0)`;

      // sparkles
      let n = 0;
      for (const s of sparks) {
        const age = t - s.t0;
        if (age < 0 || age > s.life || n >= sparkPool.length) continue;
        const k = age / s.life;
        const e = sparkPool[n++];
        e.style.width = e.style.height = s.s + 'px';
        e.style.opacity = (k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8).toFixed(3);
        e.style.transform = `translate3d(${s.x + s.vx * age - s.s / 2}px,${s.y + s.vy * age - s.s / 2}px,0) rotate(${k * 90}deg)`;
      }
      for (let i = n; i < sparkPool.length; i++) if (sparkPool[i].style.opacity !== '0') sparkPool[i].style.opacity = '0';

      // confetti (screen space)
      const ca = t - (tp + PB.confetti);
      const showConf = !reduced && ca > 0 && ca < 5;
      confLayer.style.display = showConf ? '' : 'none';
      if (showConf) for (const q of confetti) {
        const a = Math.max(0, ca - q.delay);
        q.e.style.opacity = a <= 0 ? 0 : Math.min(1, (4.5 - ca) * 1.2).toFixed(3);
        q.e.style.transform = `translate3d(${q.x * vw + q.vx * a + q.sway * Math.sin(a * 3 + q.ph)}px,${q.y * vh + q.vy * a + 30 * a * a}px,0) rotate(${q.spin * a}deg) rotateX(${a * 400}deg)`;
      }
    },
  };
}
