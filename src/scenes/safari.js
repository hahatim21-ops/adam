// 5. Party time on the last frame of the animals video: bunting and balloons go up, the big
// invitation text arrives (with the date, time and a tappable venue), then every animal gets a
// party hat, gifts pop up and confetti falls. Everything is laid out in the video's own pixels
// (720 x 1280) and follows the video frame on screen. Pure function of time.
import { manifest, party as P, safariParty as SP, scenes } from '../config.js';
import { mapsHref } from '../details.js';
import { el, ease, progress, rng } from '../util.js';

const VW = 720, VH = 1280;

export function createSafariParty({ stageEl, rect, reduced }) {
  const MP = manifest.portrait.party;
  const B = SP.beats;
  const layer = el('div', 'sparty');
  stageEl.insertBefore(layer, stageEl.querySelector('#dark'));
  const box = el('div', 'sparty-box', layer);
  Object.assign(box.style, { width: VW + 'px', height: VH + 'px' });

  el('div', 'sp-wash', box);                 // soft light behind the text so it reads over the sky

  // a few birds keep crossing the sky while the frame holds
  const R = rng(9);
  const birds = Array.from({ length: 5 }, (_, i) => {
    const b = el('div', 'bird', box, [0, 0, 26, 10]);
    b.innerHTML = '<svg viewBox="0 0 40 16"><path d="M2 11Q11 2 20 10Q29 2 38 11" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
    return { e: b, dx: i * 34 + R() * 20, dy: Math.abs(i - 2) * 14 + R() * 8, ph: R() * 6 };
  });

  const place = (spec) => {
    const [x0, y0, x1, y1] = MP[spec.use].box;
    const k = spec.scale || 1;                   // video px per px of the painting the piece was cut from
    const w = (x1 - x0) * k, h = (y1 - y0) * k;
    let b;
    if (spec.at) {                               // the hat's measured brim sits on the head
      const [bx, by] = MP[spec.use].brim || [(x0 + x1) / 2, y1 - 4];
      const left = spec.at[0] - (bx - x0) * k, top = spec.at[1] - (by - y0) * k + 2 * k;
      b = [left, top, left + w, top + h];
    } else b = [spec.center[0] - w / 2, spec.center[1] - h / 2, spec.center[0] + w / 2, spec.center[1] + h / 2];
    const e = el('img', 'sprite party', box, b);
    e.src = `img/pparty-${spec.use}.webp`;
    e.alt = '';
    return { e, b, spec };
  };
  const bunting = SP.bunting.map(place);
  const balloons = SP.balloons.map(place);
  const gifts = SP.gifts.map(place);
  const hats = SP.hats.map(place);
  for (const b of bunting) b.e.style.transformOrigin = '50% 0';
  for (const b of balloons) b.e.style.transformOrigin = '50% 100%';
  for (const h of hats) {
    const [bx, by] = MP[h.spec.use].brim || [0, 0];
    const [x0, y0] = MP[h.spec.use].box;
    h.e.style.transformOrigin = `${(bx - x0) * h.spec.scale}px ${(by - y0) * h.spec.scale}px`;
  }

  // the invitation, big
  const text = el('div', 'sp-text', box);
  text.innerHTML = `<p class="sp-line1">Come celebrate ${P.child}'s</p>
    <p class="sp-wild">${P.title}</p>
    <p class="sp-when">${P.dateLabel}</p>
    <p class="sp-time">${P.time}</p>
    <a class="sp-venue" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z" fill="currentColor"/></svg>${P.venueName}</a>`;
  const [line1, wild, when, time, venue] = text.children;
  venue.href = mapsHref(P);
  venue.setAttribute('aria-label', `${P.venueName} — open in Maps`);

  // sparkles when the hats land, and now and then afterwards
  const sparkLayer = el('div', 'pfill', box);
  const SPK = rng(5);
  const bursts = hats.map((h, i) => ({ t: scenes.party + B.hats + i * B.hatStep + 0.18, x: h.spec.at[0], y: h.spec.at[1] - 18, n: 7, big: 0.45 }));
  const targets = [...hats.map((h) => [h.spec.at[0], h.spec.at[1] - 18]), ...balloons.map((b) => [(b.b[0] + b.b[2]) / 2, b.b[1] + 25])];
  for (let k = 0; k < 40; k++) bursts.push({ t: scenes.end + 0.8 + k * 1.9, x: targets[k % targets.length][0], y: targets[k % targets.length][1], n: 6, big: 0.38 });
  const sparks = [];
  for (const b of bursts) for (let i = 0; i < b.n; i++) {
    const ang = (i / b.n) * Math.PI * 2 + SPK() * 0.6;
    sparks.push({ t0: b.t, x: b.x, y: b.y, vx: Math.cos(ang) * (50 + SPK() * 70) * b.big, vy: Math.sin(ang) * (50 + SPK() * 70) * b.big - 15, s: (14 + SPK() * 14) * b.big, life: 0.7 + SPK() * 0.5 });
  }
  const sparkPool = Array.from({ length: 48 }, () => el('i', 'spark', sparkLayer));
  if (reduced) sparkLayer.style.display = 'none';

  // confetti (screen space)
  const confLayer = el('div', 'pconfetti', layer);
  const CF = rng(77);
  const colors = ['#D4A359', '#6B8E6B', '#C9805E', '#E8C385', '#8FB08A', '#B5694B', '#89AFC9', '#E39B8B'];
  const confetti = Array.from({ length: 46 }, (_, i) => {
    const e = el('i', 'conf', confLayer);
    const w = 7 + CF() * 8;
    Object.assign(e.style, { width: w + 'px', height: w * (0.5 + CF() * 0.6) + 'px', background: colors[i % colors.length], borderRadius: `${40 + CF() * 20}% ${45 + CF() * 15}%` });
    return { e, x: CF(), y: -0.1 - CF() * 0.25, vx: (CF() - 0.5) * 120, vy: 200 + CF() * 160, spin: (CF() - 0.5) * 900, sway: 15 + CF() * 25, ph: CF() * 6, delay: CF() * 0.5 };
  });

  const tp = scenes.party;
  return {
    layer,
    render(t) {
      const on = t >= tp - 0.1;
      layer.style.visibility = on ? 'visible' : 'hidden';
      if (!on) return;
      const r = rect(), s = r.w / VW;
      box.style.transform = `translate3d(${r.x.toFixed(2)}px,${r.y.toFixed(2)}px,0) scale(${s.toFixed(5)})`;
      const vw = stageEl.clientWidth, vh = stageEl.clientHeight;

      box.firstChild.style.opacity = ease('power1.out')(progress(t, tp + B.line1 - 0.3, 1.2)).toFixed(3);
      const fx = ((t - tp) * 48) % 1300 - 260;
      for (const b of birds) b.e.style.transform = `translate3d(${(fx + b.dx).toFixed(1)}px,${(520 + b.dy + 8 * Math.sin(t * 0.7 + b.ph)).toFixed(1)}px,0) scaleY(${(0.55 + 0.45 * Math.cos(t * 9 + b.ph)).toFixed(3)})`;

      bunting.forEach((b, i) => {
        const p = progress(t, tp + B.bunting + i * 0.3, 0.9);
        b.e.style.opacity = p > 0 ? 1 : 0;
        b.e.style.clipPath = `inset(-20% ${(100 * (1 - ease('power2.out')(p))).toFixed(2)}% -20% -2%)`;
        b.e.style.transform = `translate3d(0,${(-10 * (1 - ease('back.out(1.6)')(p))).toFixed(2)}px,0) rotate(${(p >= 1 ? 0.8 * Math.sin(t * 1.4 + i * 2) : 0).toFixed(3)}deg)`;
      });
      balloons.forEach((b, i) => {
        const p = progress(t, tp + B.balloons + i * 0.2, 1.1);
        b.e.style.opacity = Math.min(1, p * 4).toFixed(3);
        b.e.style.transform = `translate3d(0,${(160 * (1 - ease('back.out(1.2)')(p)) + (p >= 1 ? 5 * Math.sin(t * 1.6 + i * 1.7) : 0)).toFixed(2)}px,0) rotate(${(p >= 1 ? 1.5 * Math.sin(t * 1.2 + i) : 0).toFixed(3)}deg)`;
      });
      hats.forEach((h, i) => {
        const p = progress(t, tp + B.hats + i * B.hatStep, 0.5);
        h.e.style.opacity = p > 0 ? 1 : 0;
        h.e.style.transform = `rotate(${(h.spec.rot || 0) + (p >= 1 ? 1.5 * Math.sin(t * 2 + i) : 0)}deg) scale(${ease('back.out(3)')(p).toFixed(3)})`;
      });
      gifts.forEach((g, i) => {
        const p = progress(t, tp + B.gifts + i * 0.22, 0.55);
        g.e.style.opacity = Math.min(1, p * 3).toFixed(3);
        g.e.style.transformOrigin = '50% 100%';
        g.e.style.transform = `translate3d(0,${(18 * (1 - ease('power2.out')(p))).toFixed(2)}px,0) scale(${(0.5 + 0.5 * ease('back.out(2.2)')(p)).toFixed(3)})`;
      });

      const p1 = progress(t, tp + B.line1, 1.0);
      line1.style.opacity = p1 > 0 ? 1 : 0;
      line1.style.clipPath = `inset(-30% ${(100 * (1 - ease('power1.inOut')(p1))).toFixed(2)}% -30% -2%)`;
      const p2 = progress(t, tp + B.wild, 0.5);
      wild.style.opacity = Math.min(1, p2 * 2.5).toFixed(3);
      wild.style.transform = `scale(${(1.8 - 0.8 * ease('back.out(2.4)')(p2)).toFixed(4)})`;
      [[when, B.when], [time, B.time], [venue, B.venue]].forEach(([e, at]) => {
        const p = progress(t, tp + at, 0.6);
        e.style.opacity = ease('power1.out')(p).toFixed(3);
        e.style.transform = `translate3d(0,${(16 * (1 - ease('power2.out')(p))).toFixed(2)}px,0)`;
      });
      venue.style.pointerEvents = t >= tp + B.venue ? 'auto' : 'none';

      let n = 0;
      for (const sp of sparks) {
        const age = t - sp.t0;
        if (age < 0 || age > sp.life || n >= sparkPool.length) continue;
        const k = age / sp.life;
        const e = sparkPool[n++];
        e.style.width = e.style.height = sp.s + 'px';
        e.style.opacity = (k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8).toFixed(3);
        e.style.transform = `translate3d(${sp.x + sp.vx * age - sp.s / 2}px,${sp.y + sp.vy * age - sp.s / 2}px,0) rotate(${k * 90}deg)`;
      }
      for (let i = n; i < sparkPool.length; i++) if (sparkPool[i].style.opacity !== '0') sparkPool[i].style.opacity = '0';

      const ca = t - (tp + B.confetti);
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
