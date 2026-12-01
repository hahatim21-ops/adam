// Scenes 4 & 5: the savanna comes alive, then the party arrives piece by piece.
// Everything here is a pure function of time, so scrubbing, skipping and replays all agree.
import { manifest, geometry, life, partyBeats as PB, scenes, lens as LENS } from '../config.js';
import { el, ease, progress, smooth, rng, lerpCam } from '../util.js';
import { cams, view } from '../stage.js';
import { Warp, displacement } from '../gl/warp.js';
import { lensBlur, lensSway } from './lens.js';

const [W, H] = geometry.size;
const P = manifest.party;

export function createSavanna({ world, url, images, texWidth, reduced }) {
  const root = el('section', 'scene s3', world);
  const canvas = el('canvas', 'layer', root);
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'A watercolour Masai Mara savanna with elephants, giraffes, a rhino and lions');
  const warp = new Warp(canvas, { size: geometry.size, texWidth })
    .texture(0, images['3A'])
    .texture(1, images['4A-noparty']);
  // pre-blurred copy for the binocular focus pull (no live blur filters)
  const blurImg = el('img', 'layer', root);
  blurImg.src = 'img/3A-blur.webp';
  blurImg.alt = '';

  /* ---------- sky life ---------- */
  const [sx, sy] = geometry.savanna.sun;
  const sun = el('div', 'sun-glow', root, [sx - 260, sy - 260, sx + 260, sy + 260]);
  const sky = el('div', 'layer sky', root);
  const R = rng(9);
  const clouds = Array.from({ length: 6 }, (_, i) => {
    const w = 520 + R() * 520;
    const c = el('div', 'wisp', sky, [0, 0, w, w * 0.3]);
    c.style.setProperty('--c', ['rgba(255,246,228,.55)', 'rgba(246,200,160,.3)', 'rgba(205,184,192,.26)'][i % 3]);
    return { e: c, y: 60 + R() * 460, x0: R() * (W + 1200) - 600, v: 9 + R() * 10, w };
  });
  const birds = Array.from({ length: 6 }, (_, i) => {
    const b = el('div', 'bird', sky, [0, 0, 46 + R() * 22, 20]);
    b.innerHTML = '<svg viewBox="0 0 40 16"><path d="M2 11Q11 2 20 10Q29 2 38 11" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
    return { e: b, dx: i * 70 + R() * 40, dy: (i % 3) * 34 + R() * 26, ph: R() * 6 };
  });
  const flies = [[620, 1240], [1290, 1150]].map(([x, y], i) => {
    const f = el('div', 'butterfly', root, [x, y, x + 46, y + 36]);
    f.innerHTML = `<svg viewBox="0 0 46 36"><g class="wl"><path d="M23 18C14 2 2 6 6 16C2 26 16 30 23 20" fill="${i ? '#E39B6B' : '#E8C05A'}"/></g><g class="wr"><path d="M23 18C32 2 44 6 40 16C44 26 30 30 23 20" fill="${i ? '#E39B6B' : '#E8C05A'}"/></g><path d="M23 12V26" stroke="#5C4033" stroke-width="2" stroke-linecap="round"/></svg>`;
    return { e: f, x, y, ph: i * 2.1, wl: f.querySelector('.wl'), wr: f.querySelector('.wr') };
  });
  const motes = Array.from({ length: 26 }, () => {
    const m = el('i', 'mote', root);
    return { e: m, x: 900 + R() * 1700, y: 300 + R() * 900, v: 6 + R() * 10, ph: R() * 10, s: 5 + R() * 8 };
  });

  /* ---------- party pieces (masked cut-outs of 4A) ---------- */
  const textLayer = el('div', 'layer text-layer');          // added after the party pieces (on top)
  const piece = (id, parent = root) => {
    const box = P[id].box;
    const e = el('img', 'sprite party dbg-box', parent, box);
    e.src = url('party-' + id);
    e.alt = '';
    return { id, e, box, ...P[id] };
  };
  const bunting = ['buntL', 'buntR'].map((id) => piece(id));
  const balloons = ['balL', 'balM', 'balR'].map((id) => piece(id));
  const hats = geometry.savanna.hats.map((h) => piece(h.id));
  const gifts = ['giftL', 'giftR'].map((id) => piece(id));
  root.appendChild(textLayer);
  const text = { line1: piece('line1', textLayer), wild: piece('wild', textLayer), date: piece('date', textLayer) };
  // the whole invitation text block, for pinning it on phones
  const TB = [Math.min(...Object.values(text).map((p) => p.box[0])), Math.min(...Object.values(text).map((p) => p.box[1])),
    Math.max(...Object.values(text).map((p) => p.box[2])), Math.max(...Object.values(text).map((p) => p.box[3]))];
  text.line1.e.alt = "Come celebrate Adam's";
  text.wild.e.alt = 'WILD ONE';
  text.date.e.alt = '20th April 2027';
  for (const b of bunting) b.e.style.transformOrigin = '50% 0';
  for (const b of balloons) b.e.style.transformOrigin = '50% 100%';
  for (const h of hats) {
    const [x0, y0, x1, y1] = h.box;
    h.origin = [(x0 + x1) / 2, y1 - 8];
    h.e.style.transformOrigin = `${h.origin[0] - x0}px ${h.origin[1] - y0}px`;
  }

  /* ---------- sparkles & confetti (planned up front) ---------- */
  const sparkLayer = el('div', 'layer sparks', root);
  if (reduced) sparkLayer.style.display = 'none';
  const SP = rng(5);
  const bursts = [];
  hats.forEach((h, i) => bursts.push({ t: scenes.party + PB.hats + i * 0.13 + 0.18, x: h.at[0], y: h.at[1] - 30, n: 9, big: 1 }));
  const twinkleTargets = [...hats.map((h) => [h.at[0], h.at[1] - 30]), [200, 940], [1820, 770], [2540, 870]];
  for (let k = 0; k < 40; k++) {
    const [x, y] = twinkleTargets[(k * 5) % twinkleTargets.length];
    bursts.push({ t: scenes.end + 0.8 + k * 1.9, x, y, n: 6, big: 0.7 });
  }
  const sparks = [];
  for (const b of bursts) for (let i = 0; i < b.n; i++) {
    const ang = (i / b.n) * Math.PI * 2 + SP() * 0.6;
    sparks.push({ t0: b.t, x: b.x, y: b.y, vx: Math.cos(ang) * (60 + SP() * 90) * b.big, vy: Math.sin(ang) * (60 + SP() * 90) * b.big - 20, s: (16 + SP() * 18) * b.big, life: 0.7 + SP() * 0.5 });
  }
  const sparkPool = Array.from({ length: 48 }, () => el('i', 'spark', sparkLayer));

  const confLayer = el('div', 'layer confetti', root);
  const CF = rng(77);
  const tConf = scenes.party + PB.confetti;
  const colors = ['#D4A359', '#6B8E6B', '#C9805E', '#E8C385', '#8FB08A', '#B5694B', '#89AFC9', '#E39B8B'];
  const confetti = Array.from({ length: view.portrait ? 50 : 90 }, (_, i) => {   // lighter on phones
    const e = el('i', 'conf', confLayer);
    const w = 14 + CF() * 16;
    e.style.width = w + 'px';
    e.style.height = w * (0.5 + CF() * 0.6) + 'px';
    e.style.background = colors[i % colors.length];
    e.style.borderRadius = `${40 + CF() * 20}% ${45 + CF() * 15}%`;
    return { e, x: 200 + CF() * 2350, y: -150 - CF() * 400, vx: (CF() - 0.5) * 260, vy: 380 + CF() * 300, spin: (CF() - 0.5) * 900, sway: 30 + CF() * 50, ph: CF() * 6, delay: CF() * 0.5 };
  });

  const lifeHandles = (t) => {
    const amp = smooth(scenes.binos, scenes.binos + 1.3, t);
    return life.handles.map((h) => {
      const v = h.f(t);
      const amount = h.kind === 'move' ? [v[0] * amp, v[1] * amp] : h.kind === 'breathe' ? 1 + (v - 1) * amp : v * amp;
      return { kind: h.kind, region: h.region, pivot: h.pivot, amount };
    });
  };

  const tp = scenes.party;
  return {
    root,
    camera(t) {
      const c = cams();
      // through the lenses we look at the giraffes; as the lenses open up we pull back to the scene
      const pullFrom = scenes.binos + LENS.expandAt - 0.2, pull = LENS.expandDur + 1.3;
      const a = pullFrom + pull;
      let cam;
      if (t < a) cam = lerpCam(c.lensView || c.savannaStart, c.savannaStart, ease('power2.inOut')(progress(t, pullFrom, pull)));
      else {
        // then drift gently (phones: from the elephants towards the giraffes and rhino)
        const k = ease('sine.inOut')(progress(t, a, scenes.party + 1 - a));
        cam = lerpCam(c.savannaStart, c.savannaMid || c.savannaEnd, k);
      }
      cam = lerpCam(cam, c.party, ease('power2.inOut')(progress(t, tp + 0.1, 2.0)));   // framed before the text arrives
      if (c.partyPan) {                    // phones: pan slowly across the party so every animal gets seen
        const ta = tp + 2.1;
        const w = smooth(ta, ta + 1.6, t);
        cam = { ...cam, x: cam.x + c.partyPan.amp * Math.sin((2 * Math.PI * (t - ta)) / c.partyPan.period) * w };
      }
      const sw = lensSway(t);                // hand-held while looking through the binoculars
      return { ...cam, x: cam.x - sw.x * 2, y: cam.y - sw.y * 2 };
    },
    render(t, r) {
      // Phones: keep the invitation text pinned near the top, sized to the screen, while the scene pans
      const c = cams();
      if (view.portrait && r) {
        const tw = TB[2] - TB[0], th = TB[3] - TB[1];
        const k = Math.min(1.3, (c.textWidth * view.vw) / (tw * r.s));
        const cx = (TB[0] + TB[2]) / 2, cy = (TB[1] + TB[3]) / 2;
        const sy = c.textY * view.vh + (th * k * r.s) / 2;              // screen y of the text centre
        const Tx = r.x, Ty = r.y + (sy - view.anchorY * view.vh) / r.s;
        textLayer.style.transformOrigin = '0 0';
        textLayer.style.transform = `translate3d(${(Tx - k * cx).toFixed(2)}px,${(Ty - k * cy).toFixed(2)}px,0) scale(${k.toFixed(4)})`;
      } else textLayer.style.transform = 'none';
      const handles = lifeHandles(t);
      const mix = ease('sine.inOut')(progress(t, tp, PB.mixDur));
      warp.render({ mix, time: t, handles, wind: life.wind });
      blurImg.style.opacity = lensBlur(t).toFixed(3);

      // sun, clouds, birds, butterflies, motes
      sun.style.opacity = (0.55 + 0.25 * Math.sin(t * 1.1)).toFixed(3);
      sun.style.transform = `scale(${1 + 0.06 * Math.sin(t * 0.8)})`;
      for (const c of clouds) {
        const x = ((c.x0 + c.v * t) % (W + 1200)) - 600;
        c.e.style.transform = `translate3d(${x}px,${c.y}px,0)`;
      }
      const flock = ((t * 150) % 4200) - 700;
      for (const b of birds) {
        b.e.style.transform = `translate3d(${flock + b.dx}px,${160 + b.dy + 18 * Math.sin(t * 0.7 + b.ph)}px,0) scaleY(${0.55 + 0.45 * Math.cos(t * 9 + b.ph)})`;
      }
      for (const f of flies) {
        const x = 90 * Math.sin(t * 0.55 + f.ph) + 40 * Math.sin(t * 1.3 + f.ph);
        const y = 50 * Math.sin(t * 0.8 + f.ph * 2) - 30 * Math.abs(Math.sin(t * 1.7 + f.ph));
        f.e.style.transform = `translate3d(${x}px,${y}px,0) rotate(${10 * Math.sin(t * 0.9 + f.ph)}deg)`;
        const flap = 0.35 + 0.65 * Math.abs(Math.cos(t * 14 + f.ph));
        f.wl.style.transform = f.wr.style.transform = `scaleX(${flap})`;
      }
      for (const m of motes) {
        const y = m.y - ((m.v * t) % 260);
        m.e.style.transform = `translate3d(${m.x + 22 * Math.sin(t * 0.4 + m.ph)}px,${y}px,0)`;
        m.e.style.opacity = (0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.3 + m.ph))).toFixed(3);
        m.e.style.width = m.e.style.height = m.s + 'px';
      }

      // party: bunting unfurls left to right, then sways
      bunting.forEach((b, i) => {
        const p = progress(t, tp + PB.bunting + i * 0.3, 0.95);
        const drop = ease('back.out(1.6)')(p);
        b.e.style.opacity = p > 0 ? 1 : 0;
        b.e.style.clipPath = `inset(-20% ${(100 * (1 - ease('power2.out')(p))).toFixed(2)}% -20% -2%)`;
        b.e.style.transform = `translate3d(0,${-26 * (1 - drop)}px,0) rotate(${(p >= 1 ? 0.5 * Math.sin(t * 1.4 + i * 2) : 0).toFixed(3)}deg)`;
      });
      // balloons float up from below, then bob
      balloons.forEach((b, i) => {
        const p = progress(t, tp + PB.balloons + i * 0.22, 1.15);
        const y = 320 * (1 - ease('back.out(1.2)')(p));
        const bob = p >= 1 ? 7 * Math.sin(t * 1.6 + i * 1.7) : 0;
        b.e.style.opacity = Math.min(1, p * 4).toFixed(3);
        b.e.style.transform = `translate3d(0,${y + bob}px,0) rotate(${(p >= 1 ? 1.2 * Math.sin(t * 1.2 + i) : 0).toFixed(3)}deg)`;
      });
      // hats pop onto each animal and ride along with its motion
      hats.forEach((h, i) => {
        const p = progress(t, tp + PB.hats + i * 0.13, 0.5);
        const s = ease('back.out(3)')(p);
        const d = displacement(h.origin[0], h.origin[1], handles);
        h.e.style.opacity = p > 0 ? 1 : 0;
        h.e.style.transform = `translate3d(${d.dx}px,${d.dy}px,0) rotate(${d.rot}deg) scale(${s})`;
      });
      // gifts pop up in the grass
      gifts.forEach((g, i) => {
        const p = progress(t, tp + PB.gifts + i * 0.22, 0.55);
        g.e.style.opacity = Math.min(1, p * 3).toFixed(3);
        g.e.style.transformOrigin = '50% 100%';
        g.e.style.transform = `translate3d(0,${40 * (1 - ease('power2.out')(p))}px,0) scale(${0.5 + 0.5 * ease('back.out(2.2)')(p)})`;
      });
      // text: write-in, stamp, then the date with its flourishes
      const p1 = progress(t, tp + PB.line1, 1.05);
      text.line1.e.style.opacity = p1 > 0 ? 1 : 0;
      text.line1.e.style.clipPath = `inset(-10% ${(100 * (1 - ease('power1.inOut')(p1))).toFixed(2)}% -10% -2%)`;
      const p2 = progress(t, tp + PB.wild, 0.5);
      text.wild.e.style.opacity = Math.min(1, p2 * 2.5).toFixed(3);
      text.wild.e.style.transform = `scale(${1.9 - 0.9 * ease('back.out(2.4)')(p2)})`;
      const p3 = progress(t, tp + PB.date, 0.7);
      text.date.e.style.opacity = ease('power1.out')(p3).toFixed(3);
      text.date.e.style.transform = `translate3d(0,${24 * (1 - ease('power2.out')(p3))}px,0)`;

      // sparkles
      let n = 0;
      for (const s of sparks) {
        const age = t - s.t0;
        if (age < 0 || age > s.life || n >= sparkPool.length) continue;
        const k = age / s.life;
        const e = sparkPool[n++];
        e.style.width = e.style.height = s.s + 'px';
        e.style.opacity = (k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8).toFixed(3);
        e.style.transform = `translate3d(${s.x + s.vx * age - s.s / 2}px,${s.y + s.vy * age - s.s / 2}px,0) rotate(${k * 90}deg) scale(${0.6 + 0.4 * Math.sin(k * Math.PI)})`;
      }
      for (let i = n; i < sparkPool.length; i++) if (sparkPool[i].style.opacity !== '0') sparkPool[i].style.opacity = '0';

      // confetti burst
      const ca = t - tConf;
      const showConf = !reduced && ca > 0 && ca < 5;
      confLayer.style.display = showConf ? '' : 'none';
      if (showConf) for (const c of confetti) {
        const a = Math.max(0, ca - c.delay);
        const y = c.y + c.vy * a + 40 * a * a;
        c.e.style.opacity = a <= 0 ? 0 : Math.min(1, (4.5 - ca) * 1.2).toFixed(3);
        c.e.style.transform = `translate3d(${c.x + c.vx * a + c.sway * Math.sin(a * 3 + c.ph)}px,${y}px,0) rotate(${c.spin * a}deg) rotateX(${a * 400}deg)`;
      }
    },
    sceneStart: scenes.savanna,
    viewPortrait: () => view.portrait,
  };
}
