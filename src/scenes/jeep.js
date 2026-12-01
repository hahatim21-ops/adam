// Scenes 1 & 2: the jeep drives in and brakes; Adam lifts his binoculars; the camera dives in.
import { manifest, geometry, jeepDrive as D, adamLift as A, scenes } from '../config.js';
import { el, place, ease, clamp, smooth, progress, rng, lerpCam } from '../util.js';
import { cams, resolve } from '../stage.js';
import { Warp } from '../gl/warp.js';

const smoother = (x) => x * x * x * (x * (x * 6 - 15) + 10);

/* ---------------- drive kinematics: cruise, then a jerk-limited brake ---------------- */
const N = 1600;
const XN = new Float32Array(N + 1);       // normalised distance 0..1 over the drive
(() => {
  const v = (u) => (u < D.brakeAt ? 1 : 1 - smoother(clamp((u - D.brakeAt) / (1 - D.brakeAt), 0, 1)));
  let acc = 0;
  XN[0] = 0;
  for (let i = 1; i <= N; i++) {
    acc += (v((i - 1) / N) + v(i / N)) / 2 / N;
    XN[i] = acc;
  }
  for (let i = 0; i <= N; i++) XN[i] /= acc;
})();
const tStop = D.start + D.duration;
const lookup = (arr, f) => {
  const i = clamp(f, 0, 1) * (arr.length - 1), i0 = Math.floor(i), i1 = Math.min(arr.length - 1, i0 + 1);
  return arr[i0] + (arr[i1] - arr[i0]) * (i - i0);
};
/** jeep offset from its painted position (px, ≤ 0) */
export const jeepX = (t) => -D.distance * (1 - lookup(XN, (t - D.start) / D.duration));
const speed = (t, h = 1 / 120) => (jeepX(t + h) - jeepX(t - h)) / (2 * h);
const vmax = speed(D.start + 0.5);

/* ---------------- suspension: springs driven by braking and bumps (pre-simulated) ---------------- */
const SIM_DT = 1 / 240, SIM_END = tStop + 3;
const SY = [], SP = [];
const bumpHits = [];
(() => {
  const fw = geometry.jeep.wheels.front, rw = geometry.jeep.wheels.rear;
  for (const d of D.bumps) {
    // front wheel reaches the bump when jeepX == -d; rear wheel when jeepX == -(d - (fw.cx - rw.cx))
    for (const [wheel, x] of [['front', -d], ['rear', -(d - (fw.cx - rw.cx))]]) {
      if (x > 0) continue;
      let lo = D.start, hi = tStop;           // jeepX is monotonic: bisect for the hit time
      for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (jeepX(m) < x) lo = m; else hi = m; }
      if (hi < tStop - 0.05) bumpHits.push({ t: hi, wheel, strength: Math.min(1, speed(hi) / vmax) });
    }
  }
  let y = 0, vy = 0, p = 0, vp = 0;
  const ky = (2 * Math.PI * 2.3) ** 2, cy = 2 * 0.32 * Math.sqrt(ky);
  const kp = (2 * Math.PI * 1.5) ** 2, cp = 2 * 0.38 * Math.sqrt(kp);
  for (let t = 0; t <= SIM_END; t += SIM_DT) {
    const moving = t > D.start && t < tStop;
    const decel = moving ? -(speed(t + 0.01) - speed(t - 0.01)) / 0.02 : 0;
    const target = Math.max(0, decel) * 0.0017;          // nose dips while braking (deg)
    for (const b of bumpHits) {
      if (b.t >= t && b.t < t + SIM_DT) {
        vy -= 60 * b.strength;                           // body kicked up
        vp += (b.wheel === 'front' ? -9 : 7) * b.strength;  // front bump lifts the nose
      }
    }
    vy += (-ky * y - cy * vy) * SIM_DT;
    y += vy * SIM_DT;
    vp += (-kp * (p - target) - cp * vp) * SIM_DT;
    p += vp * SIM_DT;
    SY.push(y);
    SP.push(p);
  }
})();
const sim = (arr, t) => lookup(arr, clamp(t, 0, SIM_END) / SIM_END);

/* ---------------- dust: every puff is pre-planned so scrubbing and replays match ---------------- */
function planDust() {
  const R = rng(42);
  const out = [];
  const W = geometry.jeep.wheels;
  for (let t = D.start; t < tStop; t += 0.055) {
    const sp = speed(t) / vmax;
    if (sp < 0.06) continue;
    for (const w of [W.rear, W.front]) {
      out.push({
        t0: t + R() * 0.03, x: w.cx + jeepX(t) - w.r * 0.5 + (R() - 0.5) * 40, y: 1408 + (R() - 0.5) * 18,
        size: (70 + 90 * R()) * (0.6 + 0.4 * sp), vx: -(15 + 55 * R()) * sp, vy: -(20 + 45 * R()),
        grow: 1.9 + 1.3 * R(), life: 1.2 + 0.9 * R(), a: (0.3 + 0.25 * R()) * sp,
      });
    }
  }
  for (let i = 0; i < 11; i++) {                     // the soft cloud that rolls past as it stops
    out.push({
      t0: tStop - 0.35 + i * 0.045, x: 560 + i * 175 + R() * 70, y: 1385 + R() * 40,
      size: 230 + 170 * R(), vx: 60 + 90 * R(), vy: -(12 + 26 * R()), grow: 1.7 + 0.9 * R(), life: 2.3 + 0.9 * R(), a: 0.28 + 0.12 * R(),
    });
  }
  return out;
}

export function createJeep({ world, url, images, texWidth }) {
  const g = geometry;
  const root = el('section', 'scene s1', world);
  const plate = el('img', 'layer', root);
  plate.src = url('1A-plate');
  plate.alt = '';

  const jeep = el('div', 'layer jeep', root);
  const sh = g.jeep.shadow;
  el('div', 'jeep-shadow', jeep, [sh.cx - sh.rx, sh.cy - sh.ry, sh.cx + sh.rx, sh.cy + sh.ry]);
  const wheels = Object.entries(manifest.jeep.wheels).map(([name, w]) => {
    const e = el('img', 'sprite wheel dbg-circle', jeep, w.box);
    e.src = url('wheel-' + name);
    e.alt = '';
    return { ...w, name, e };
  });
  const body = el('div', 'layer body', jeep);
  const rw = g.jeep.wheels.rear, fw = g.jeep.wheels.front;
  body.style.transformOrigin = `${(rw.cx + fw.cx) / 2}px ${(rw.cy + fw.cy) / 2}px`;
  const bodyImg = el('img', 'sprite', body, manifest.jeep.body);
  bodyImg.src = url('jeep-body');
  bodyImg.alt = '';

  // the untouched painting (drawn through the warp so Adam can bounce later)
  const canvas = el('canvas', 'layer final', root);
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Mum, Dad and baby Adam in a green safari jeep');
  const warp = new Warp(canvas, { size: g.size, texWidth }).texture(0, images['1A']);
  warp.render({});

  const dust = el('div', 'layer dust', root);
  const puffs = planDust();
  const pool = Array.from({ length: 70 }, () => el('i', '', dust));

  const patch = el('img', 'sprite', root, manifest.adam.patch);
  patch.src = url('adam-patch');
  patch.alt = '';
  const binoWrap = el('div', 'sprite bino-wrap', root, manifest.adam.bino);
  const bino = el('img', 'fill', binoWrap);
  bino.src = url('adam-bino');
  bino.alt = '';
  const glint = el('div', 'glint fill', binoWrap);
  glint.style.webkitMaskImage = glint.style.maskImage = `url(${url('adam-bino')})`;

  // lift geometry
  const bb = manifest.adam.bino;
  const bc = [(bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2];
  binoWrap.style.transformOrigin = '50% 50%';
  const lensAvg = g.adam.binoLenses.reduce((a, p) => [a[0] + p[0] / 2, a[1] + p[1] / 2], [0, 0]);
  const rad = (A.to.rot * Math.PI) / 180;
  const off = [(lensAvg[0] - bc[0]) * A.to.scale, (lensAvg[1] - bc[1]) * A.to.scale];
  let diveTarget = {
    x: bc[0] + A.to.dx + off[0] * Math.cos(rad) - off[1] * Math.sin(rad),
    y: bc[1] + A.to.dy + off[0] * Math.sin(rad) + off[1] * Math.cos(rad),
    z: 18,
  };

  // With 1B.png (Adam holding the binoculars up), crossfade just his region instead of
  // lifting the cut-out binoculars.
  const use1B = !!(manifest.adam.has1B && manifest.adam.lift1B);
  let adam1B = null;
  if (use1B) {
    adam1B = el('img', 'sprite', root, manifest.adam.lift1B);
    adam1B.src = url('adam-1b');
    adam1B.alt = '';
    adam1B.style.opacity = 0;
    const [fx, fy] = g.adam.face;
    diveTarget = { x: fx, y: fy + 8, z: 18 };
    const gl1B = [fx - 95, fy - 55, fx + 95, fy + 55];
    place(glint, [gl1B[0] - bb[0], gl1B[1] - bb[1], gl1B[2] - bb[0], gl1B[3] - bb[1]]);
    glint.style.webkitMaskImage = glint.style.maskImage = 'radial-gradient(closest-side, #000 60%, transparent)';
    patch.style.display = bino.style.display = 'none';
  }

  const lift = (t) => {
    const t1 = A.start + A.anticipation;
    if (t < A.start) return null;
    if (t < t1) {
      const k = Math.sin((Math.PI / 2) * progress(t, A.start, A.anticipation));
      return { dx: 2 * k, dy: 9 * k, rot: -4 * k, scale: 1 };
    }
    const p = ease('back.out(1.5)')(progress(t, t1, A.rise));
    return { dx: 2 * (1 - p) + A.to.dx * p, dy: 9 * (1 - p) + A.to.dy * p, rot: -4 * (1 - p) + A.to.rot * p, scale: 1 + (A.to.scale - 1) * p };
  };
  const hop = (t) => {                                   // happy baby bounce: two little hops
    const t1 = A.start + A.anticipation + A.rise * 0.45;
    const k = (t - t1) / 0.3;
    if (k < 0 || k > 2) return 0;
    return -7 * Math.abs(Math.sin(Math.PI * k)) * (k < 1 ? 1 : 0.55);
  };

  return {
    root,
    diveTarget,
    camera(t) {
      const c = cams();
      if (t < scenes.adam) {
        const w = smooth(tStop - 1.4, tStop + 0.35, t);
        return lerpCam({ x: c.jeepRest.x + jeepX(t), y: c.jeepRest.y, z: c.jeepFollowZoom }, c.jeepRest, w);
      }
      if (t < A.diveAt) return lerpCam(c.jeepRest, c.adam, ease('power2.inOut')(progress(t, scenes.adam + 0.1, A.diveAt - scenes.adam - 0.1)));
      return lerpCam(c.adam, diveTarget, ease('power3.in')(progress(t, A.diveAt, A.diveDur)));
    },
    render(t, cam) {
      // 1. drive
      const x = jeepX(t);
      jeep.style.transform = `translate3d(${x}px,0,0)`;
      const rest = resolve(cams().jeepRest);
      plate.style.transform = `translate3d(${(cam.x - rest.x) * 0.3}px,0,0)`;   // background lags: parallax
      for (const w of wheels) {
        const ang = (x / (2 * Math.PI * w.r)) * 360;     // rolls exactly with the ground, stops with the jeep
        let bump = 0;
        for (const b of bumpHits) if (b.wheel === w.name) bump += -5 * b.strength * Math.exp(-(((t - b.t) / 0.07) ** 2));
        w.e.style.transform = `translate3d(0,${bump}px,0) rotate(${ang}deg)`;
      }
      const spN = Math.max(0, speed(t) / vmax);
      const jitter = spN * (1.1 * Math.sin(t * 2 * Math.PI * 9.1) + 0.6 * Math.sin(t * 2 * Math.PI * 13.7 + 2));
      body.style.transform = `translate3d(0,${sim(SY, t) + jitter}px,0) rotate(${sim(SP, t)}deg)`;

      // dust
      let n = 0;
      for (const p of puffs) {
        const age = t - p.t0;
        if (age < 0 || age > p.life || n >= pool.length) continue;
        const k = age / p.life;
        const s = 1 + (p.grow - 1) * (1 - (1 - k) ** 2);
        const o = p.a * (k < 0.12 ? k / 0.12 : (1 - k) ** 1.6);
        const e = pool[n++];
        e.style.width = e.style.height = p.size + 'px';
        e.style.transform = `translate3d(${p.x + p.vx * age - p.size / 2}px,${p.y + p.vy * age - p.size / 2}px,0) scale(${s})`;
        e.style.opacity = o.toFixed(3);
      }
      for (let i = n; i < pool.length; i++) if (pool[i].style.opacity !== '0') pool[i].style.opacity = '0';

      // 2. Adam lifts the binoculars
      const L = lift(t);
      const h = hop(t);
      const gp = progress(t, A.glintAt, 0.45);
      if (t >= D.crossfadeAt - 0.05 && t < scenes.binos) {
        warp.render({ handles: h ? [{ kind: 'move', region: [1400, 600, 200, 300], amount: [0, h] }] : [] });
      }
      if (use1B) {
        const p = ease('power2.inOut')(progress(t, A.start, A.anticipation + A.rise));
        adam1B.style.opacity = p.toFixed(3);
        adam1B.style.transform = `translate3d(0,${10 * (1 - p) + h}px,0)`;
        binoWrap.style.opacity = gp > 0 && gp < 1 ? 1 : 0;   // only the glint, over his eyes
        binoWrap.style.transform = `translate3d(0,${h}px,0)`;
      } else {
        patch.style.opacity = L ? 1 : 0;
        binoWrap.style.opacity = L ? 1 : 0;            // the painted binoculars take over until the lift
        patch.style.transform = `translate3d(0,${h * 0.8}px,0)`;
        binoWrap.style.transform = L
          ? `translate3d(${L.dx}px,${L.dy + h}px,0) rotate(${L.rot}deg) scale(${L.scale})`
          : 'none';
      }
      glint.style.backgroundPosition = `${130 - gp * 160}% 0`;
      glint.style.opacity = gp > 0 && gp < 1 ? 1 : 0;
    },
    finalCanvas: canvas,
    tStop,
  };
}
