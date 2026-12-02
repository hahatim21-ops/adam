// Phones (9:16): scenes 3–5 on one portrait painting (P3, the plain savanna). The animals move
// (soft warp; the elephants are cut-outs that really walk, over a plate with them painted out;
// two little cubs play on and around the lion; the tall giraffe eats from the acacia), clouds
// billow and drift, birds fly over. At party time balloons, bunting, party hats, gifts and the
// invitation text arrive on that same painting. The pieces were cut from the 9:16 party
// painting and are placed by `phoneParty` in config.js. Pure function of time.
import { manifest, geometry, phoneLife, phoneParty as PP, portraitBeats as PB, scenes, lens as LENS, camera as CAM,
  eatCycle, elephantWalk as EW } from '../config.js';
import { el, ease, progress, smooth, rng, clamp, lerp } from '../util.js';
import { Warp, displacement, actorPoint } from '../gl/warp.js';
import { lensBlur, lensSway } from './lens.js';

const G = geometry.portrait;
const pulse = (t, period, width) => {           // occasional smooth bump, 0..1
  const ph = ((t % period) + period) % period / period;
  return ph < width ? Math.sin(Math.PI * ph / width) ** 2 : 0;
};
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
  const FX = manifest.portrait.fx;
  const walkers = FX && images['pfx-eleBaby'] && images['pfx-eleFamily'] && images.P3plate;
  const warp = new Warp(canvas, { size: [PW, PH], texWidth: PW }).texture(0, walkers ? images.P3plate : images.P3);
  if (walkers) warp.actor(0, images['pfx-eleBaby'], FX.eleBaby).actor(1, images['pfx-eleFamily'], FX.eleFamily);
  const blur = el('img', 'pfill', img);
  blur.src = 'img/P3-blur.webp';
  blur.alt = '';

  // sky life: sun, drifting cloud wisps, flocks of birds and a circling eagle
  const sun = el('div', 'sun-glow', img, [0, 0, 340, 340]);
  const R = rng(21);
  const wisps = Array.from({ length: 6 }, (_, i) => {
    const w = 280 + R() * 260, h = 40 + R() * 38;
    return { e: el('i', 'wisp', img, [0, 0, w, h]), y: 560 + i * 60 + R() * 30, v: 8 + R() * 9, x0: R() * 1900, o: 0.22 + R() * 0.2, ph: R() * 6 };
  });
  const BIRD = '<svg viewBox="0 0 40 16"><path d="M2 11Q11 2 20 10Q29 2 38 11" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
  const flocks = [
    { n: 6, y: 800, v: 62, k: 1, dir: 1, wrap: 1900, off: 0 },
    { n: 4, y: 650, v: 40, k: 0.7, dir: -1, wrap: 1800, off: 1100 },
    { n: 3, y: 905, v: 78, k: 0.85, dir: 1, wrap: 2200, off: 1500 },
  ];
  const birds = flocks.flatMap((f) => Array.from({ length: f.n }, (_, i) => {
    const b = el('div', 'bird', img, [0, 0, 36, 13]);
    b.innerHTML = BIRD;
    return { e: b, f, dx: i * 44 * f.k + R() * 16, dy: Math.abs(i - (f.n - 1) / 2) * 16 * f.k + R() * 8, ph: R() * 6 };
  }));
  const eagle = el('div', 'bird', img, [0, 0, 58, 20]);
  eagle.innerHTML = BIRD;
  const motes = Array.from({ length: 16 }, () => ({ e: el('i', 'mote', img), x: 150 + R() * 820, y: 700 + R() * 900, v: 5 + R() * 8, ph: R() * 10, s: 4 + R() * 6 }));

  // cubs and leaves (faded in once the binoculars focus)
  const fxLayer = el('div', 'pfill', img);
  const cubs = FX?.cub ? [0, 1].map(() => {
    const [x0, y0, x1, y1] = FX.cub, k = 0.56, w = (x1 - x0) * k, h = (y1 - y0) * k;
    const e = el('img', 'sprite cub', fxLayer, [0, 0, w, h]);
    e.src = 'img/pfx-cub.webp';
    e.alt = '';
    e.style.transformOrigin = `${w / 2}px ${h * 0.66}px`;
    return { e, w, h };
  }) : [];
  const leaves = Array.from({ length: 10 }, () => el('i', 'leaf', fxLayer));
  const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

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
    return { e, box, at: spec.at, ride: spec.ride };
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

  // elephants walk right, stepping as they go, then stand and sway
  const walkStart = scenes.binos + LENS.expandAt;
  const walker = (W, t, i) => {
    if (reduced || !walkers) return { dx: 0, dy: 0, rock: 0 };
    const u = clamp((t - walkStart - W.from) / W.dur, 0, 1);
    const x = W.dist * u * u * (3 - 2 * u);
    const mv = Math.min(1, (6 * u * (1 - u)) / 1.1);
    const ph = (x / W.step) * Math.PI;
    return { dx: x, dy: -W.bob * mv * Math.abs(Math.sin(ph)), rock: W.rock * mv * Math.sin(ph) + 0.3 * Math.sin(t * 0.8 + i * 2) };
  };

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
      const ele = { baby: walker(EW.baby, t, 0), family: walker(EW.family, t, 1) };
      const LS = phoneLife.savanna;
      warp.render({ time: t, handles, wind: LS.wind, sky: reduced ? null : LS.sky, actors: walkers ? [ele.baby, ele.family] : [] });
      const lb = lensBlur(t);
      blur.style.opacity = lb.toFixed(3);
      fxLayer.style.opacity = (1 - lb).toFixed(3);

      // sun, birds, motes
      const [sx, sy] = G.sunP3;
      sun.style.transform = `translate3d(${sx - 170}px,${sy - 170}px,0) scale(${1 + 0.06 * Math.sin(t * 0.8)})`;
      sun.style.opacity = (0.55 + 0.25 * Math.sin(t * 1.1)).toFixed(3);
      for (const w of wisps) {
        const x = ((w.x0 + w.v * t) % 1900) - 420;
        w.e.style.transform = `translate3d(${x.toFixed(1)}px,${(w.y + 6 * Math.sin(t * 0.2 + w.ph)).toFixed(1)}px,0)`;
        w.e.style.opacity = (w.o * (0.75 + 0.25 * Math.sin(t * 0.3 + w.ph))).toFixed(3);
      }
      for (const b of birds) {
        const f = b.f, base = ((f.off + f.v * t) % f.wrap) - 300;
        const x = f.dir > 0 ? base + b.dx : PW + 300 - base - b.dx;
        const flap = 0.55 + 0.45 * Math.cos(t * (9 + f.k * 2) + b.ph);
        b.e.style.transform = `translate3d(${x.toFixed(1)}px,${(f.y + b.dy + 10 * Math.sin(t * 0.7 + b.ph)).toFixed(1)}px,0) scale(${f.dir * f.k},${(f.k * flap).toFixed(3)})`;
      }
      {                                                             // the eagle circles: a few flaps, then a long glide
        const th = t * 0.32, ex = 300 + 170 * Math.cos(th), ey = 700 + 46 * Math.sin(th);
        const sy = t % 4.5 < 1.35 ? 0.55 + 0.45 * Math.cos(t * 7) : 0.9 + 0.05 * Math.sin(t * 2);
        eagle.style.transform = `translate3d(${ex.toFixed(1)}px,${ey.toFixed(1)}px,0) rotate(${(4 * Math.cos(th)).toFixed(2)}deg) scale(${Math.sin(th) > 0 ? -1 : 1},${sy.toFixed(3)})`;
      }
      for (const m of motes) {
        m.e.style.transform = `translate3d(${m.x + 14 * Math.sin(t * 0.4 + m.ph)}px,${m.y - ((m.v * t) % 200)}px,0)`;
        m.e.style.opacity = (0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.3 + m.ph))).toFixed(3);
        m.e.style.width = m.e.style.height = m.s + 'px';
      }

      // cubs: one bounces about on the lion's back, one pounces at his swishing tail
      if (cubs.length) {
        const pos = (c, x, y, rot, sx, sy) => {
          c.e.style.transform = `translate3d(${(x - c.w / 2).toFixed(1)}px,${(y - c.h * 0.66).toFixed(1)}px,0) rotate(${rot.toFixed(2)}deg) scale(${sx.toFixed(3)},${sy.toFixed(3)})`;
        };
        const hop = reduced ? 0 : 10 * Math.abs(Math.sin(t * 5.4)) * pulse(t + 0.3, 3.1, 0.6);
        const turn = clamp(Math.sin(t * 0.45 + 0.5) * 5, -1, 1);
        pos(cubs[0], 893 + (reduced ? 0 : 6 * Math.sin(t * 0.9)), 1530 - hop, reduced ? 0 : 7 * Math.sin(t * 2.6), turn * (1 + hop * 0.004), 1 - hop * 0.006);
        const pc = reduced ? 0 : pulse(t + 0.12, 3.4, 0.45), crouch = reduced ? 0 : pulse(t + 0.55, 3.4, 0.22);
        pos(cubs[1], 884 + 14 * pc, 1656 - 17 * pc + 3 * crouch, 15 * pc + 2 * Math.sin(t * 1.7), -1, 1 - 0.07 * crouch + 0.04 * pc);
      }
      // leaves drop while the giraffe nibbles
      {
        const E = eatCycle, k0 = Math.floor(t / E.period);
        let n = 0;
        for (let k = k0 - 1; k <= k0 && !reduced; k++) for (let j = 0; j < 4; j++) {
          const age = t - (k * E.period + E.up + 0.35 + j * 0.6);
          if (age < 0 || age > 3.2 || n >= leaves.length) continue;
          const r1 = hash(k * 4 + j), r2 = hash(k * 4 + j + 0.5), r3 = hash(k * 4 + j + 0.25);
          const e = leaves[n++];
          const x = 448 + (r1 - 0.5) * 34 + 16 * Math.sin(age * 2.3 + r2 * 6) + 9 * age, y = 1090 + 42 * age + 9 * age * age;
          e.style.opacity = (Math.min(1, age * 5) * (1 - smooth(2.5, 3.2, age))).toFixed(3);
          e.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) rotate(${((r3 - 0.5) * 400 * age + 35 * Math.sin(age * 3)).toFixed(1)}deg)`;
        }
        for (let i = n; i < leaves.length; i++) if (leaves[i].style.opacity !== '0') leaves[i].style.opacity = '0';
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
        let ox = d.dx, oy = d.dy, rot = d.rot;
        if (h.ride && walkers) {                                      // ...and with the walking elephants
          const q = actorPoint(h.at[0] + d.dx, h.at[1] + d.dy, h.ride === 'baby' ? FX.eleBaby : FX.eleFamily, ele[h.ride]);
          ox = q.x - h.at[0]; oy = q.y - h.at[1]; rot += q.rot;
        }
        h.e.style.opacity = p > 0 ? 1 : 0;
        h.e.style.transform = `translate3d(${ox.toFixed(2)}px,${oy.toFixed(2)}px,0) rotate(${rot.toFixed(3)}deg) scale(${ease('back.out(3)')(p)})`;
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
