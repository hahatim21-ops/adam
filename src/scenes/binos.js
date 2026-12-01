// Scene 3: two lens-shaped irises open on 2A, the focus hunts and locks, then we zoom
// into the right lens while the savanna (3A) fades in inside it — one continuous move.
import { geometry, binos as B, scenes } from '../config.js';
import { el, ease, progress, lerp, lerpCam } from '../util.js';
import { cams, resolve, lensCam, savannaEntryCam } from '../stage.js';

const NS = 'http://www.w3.org/2000/svg';
const [W, H] = geometry.size;

export function createBinos({ world, url }) {
  const L = geometry.binoculars.left, R = geometry.binoculars.right;
  const root = el('section', 'scene s2', world);
  const hand = el('div', 'layer handheld', root);       // hand-held sway lives here
  hand.style.transformOrigin = `${W / 2}px ${H / 2}px`;
  const sharp = el('img', 'layer', hand);
  sharp.src = url('2A');
  sharp.alt = 'The view through a pair of binoculars: two round lenses looking over the savanna';
  const blur = el('img', 'layer', hand);
  blur.src = 'img/2A-blur-1600.webp';
  blur.alt = '';

  const inLens = el('div', 'layer in-lens', hand);
  inLens.style.clipPath = `circle(${R.r}px at ${R.cx}px ${R.cy}px)`;
  const lens3A = el('img', 'lens3a', inLens);
  lens3A.src = url('3A');
  lens3A.alt = '';

  // iris: dark everywhere except two growing circles over the lenses
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'layer iris');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('overflow', 'visible');
  svg.innerHTML = `<defs><mask id="irisMask" maskUnits="userSpaceOnUse" x="-6000" y="-6000" width="${W + 12000}" height="${H + 12000}">
      <rect x="-6000" y="-6000" width="${W + 12000}" height="${H + 12000}" fill="#fff"/>
      <circle class="ir" cx="${L.cx}" cy="${L.cy}" r="0" fill="#000"/>
      <circle class="ir" cx="${R.cx}" cy="${R.cy}" r="0" fill="#000"/>
    </mask>
    <radialGradient id="irisSoft"><stop offset="0.86" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient></defs>
    <rect x="-6000" y="-6000" width="${W + 12000}" height="${H + 12000}" fill="#120c08" mask="url(#irisMask)"/>`;
  root.appendChild(svg);
  const irises = svg.querySelectorAll('.ir');

  const t0 = scenes.binos;
  const zoomStart = t0 + B.zoomAt;

  return {
    root,
    lensCam,
    camera(t) {
      const c = cams().binos;
      if (t < zoomStart) return c;
      return lerpCam(c, lensCam(), ease('power2.in')(progress(t, zoomStart, B.zoomDur)));
    },
    render(t) {
      const local = t - t0;
      // iris opens
      const ir = ease('power2.out')(progress(local, 0, B.irisDur));
      irises[0].setAttribute('r', (L.r * 1.04 * ir).toFixed(1));
      irises[1].setAttribute('r', (R.r * 1.04 * ir).toFixed(1));
      svg.style.opacity = ir >= 1 ? 0 : 1;
      // focus pull: blurred, hunts (sharp, soft, sharp), locks
      let b = 1;
      const f = B.focus;
      if (local >= f[f.length - 1][0]) b = 0;
      else for (let i = 1; i < f.length; i++) {
        if (local < f[i][0]) {
          const k = progress(local, f[i - 1][0], f[i][0] - f[i - 1][0]);
          b = lerp(f[i - 1][1], f[i][1], ease('sine.inOut')(k));
          break;
        }
      }
      if (local < f[0][0]) b = 1;
      blur.style.opacity = b.toFixed(3);
      // hand-held sway, fading out as we dive into the lens
      const zp = progress(t, zoomStart, B.zoomDur);
      const a = 1 - ease('power2.out')(Math.min(1, zp * 1.6));
      hand.style.transform = `translate3d(${a * (7 * Math.sin(local * 1.1) + 3 * Math.sin(local * 2.3))}px,${a * (5 * Math.sin(local * 1.4 + 1))}px,0) rotate(${a * 0.5 * Math.sin(local * 0.9 + 0.5)}deg)`;
      // 3A appears inside the right lens, framed exactly like the savanna scene's first frame
      inLens.style.opacity = ease('sine.inOut')(progress(zp, B.inLensFade[0], B.inLensFade[1] - B.inLensFade[0])).toFixed(3);
      if (zp > 0) {
        const s2 = resolve(lensCam()), s3 = resolve(savannaEntryCam());
        const k = s3.s / s2.s;
        lens3A.style.transform = `translate3d(${s2.x - s3.x * k}px,${s2.y - s3.y * k}px,0) scale(${k})`;
      }
    },
  };
}
