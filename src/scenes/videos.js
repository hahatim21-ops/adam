// Scenes 1–4 as video: the jeep drives in, Adam lifts his binoculars and we dive in, then the
// lenses open on the animals playing (that clip holds on its last frame for the party).
// Videos are slaved to the master timeline (tl.time()), so skip, replay and ?debug scrubbing
// all stay frame-accurate. They are fully downloaded before the film starts (blob URLs),
// so playback never stalls to buffer.
import { video as V, scenes, lens as LENS } from '../config.js';
import { el, ease, progress, clamp } from '../util.js';
import { lensBlur, lensSway } from './lens.js';

const ASPECT = 720 / 1280;

export function createVideos({ stageEl, blobs }) {
  const layer = el('div', 'vids');
  stageEl.insertBefore(layer, stageEl.querySelector('#dark'));
  const sides = el('div', 'vids-sides', layer);       // blurred fill for wide screens
  const frame = el('div', 'vids-frame', layer);        // the portrait video itself

  const make = (parent, src, cls) => {
    const v = el('video', cls, parent);
    v.muted = true;
    v.defaultMuted = true;
    v.playsInline = true;
    v.setAttribute('playsinline', '');
    v.setAttribute('muted', '');
    v.preload = 'auto';
    v.disablePictureInPicture = true;
    v.src = src;
    return v;
  };
  const clips = Object.entries(V.clips).map(([name, c]) => ({
    name, ...c,
    wrap: el('div', 'vclip', frame),
    bgWrap: el('div', 'vclip', sides),
  }));
  for (const c of clips) {
    c.v = make(c.wrap, blobs[c.src] || c.src, 'vmain');
    c.b = make(c.bgWrap, blobs[c.bg] || c.bg, 'vbg');
  }
  const [drive, adam, safari] = ['drive', 'adam', 'safari'].map((n) => clips.find((c) => c.name === n));
  // focus pull through the binoculars: the tiny pre-blurred copy laid over the clip
  if (safari) {
    safari.blur = make(safari.wrap, blobs[safari.bg] || safari.bg, 'vmain vblur');
    safari.blur.style.opacity = 0;
  }

  function layout() {
    const vw = stageEl.clientWidth, vh = stageEl.clientHeight;
    let w, h;
    if (vw / vh < V.portraitCover) {            // phones: fill the screen
      const s = Math.max(vw / 720, vh / 1280);
      w = 720 * s; h = 1280 * s;
      layer.classList.remove('framed');
    } else {                                    // wider screens: full height, blurred sides
      h = vh; w = vh * ASPECT;
      layer.classList.add('framed');
    }
    Object.assign(frame.style, { width: w + 'px', height: h + 'px', left: (vw - w) / 2 + 'px', top: (vh - h) / 2 + 'px' });
    Object.assign(size, { w, h, x: (vw - w) / 2, y: (vh - h) / 2 });
  }
  const size = { w: 1, h: 1, x: 0, y: 0 };
  layout();
  addEventListener('resize', layout);

  /** Binocular position in the Adam clip at clip time ct (video pixels), smoothly interpolated. */
  function binosAt(ct) {
    const T = V.track;
    if (ct <= T[0][0]) return [T[0][1], T[0][2]];
    for (let i = 1; i < T.length; i++) {
      if (ct <= T[i][0]) {
        const u = (ct - T[i - 1][0]) / (T[i][0] - T[i - 1][0]);
        return [T[i - 1][1] + (T[i][1] - T[i - 1][1]) * u, T[i - 1][2] + (T[i][2] - T[i - 1][2]) * u];
      }
    }
    const L = T[T.length - 1];
    return [L[1], L[2]];
  }

  /** Keep a <video> on the timeline: play/pause with it, nudge or jump when it drifts. */
  function sync(v, c, t, playing) {
    const inWindow = t >= c.start - 0.35 && (c.hold || t < c.end);
    const last = (v.duration || 99) - 0.05;
    const target = clamp(c.in + (t - c.start), 0, last);
    if (!inWindow) {
      if (!v.paused) v.pause();
      return;
    }
    if (t < c.start || !playing || target >= last) {          // also: a held clip stays on its last frame
      if (!v.paused) v.pause();
      if (Math.abs(v.currentTime - target) > 0.04) v.currentTime = target;
      return;
    }
    const drift = v.currentTime - target;
    if (Math.abs(drift) > 0.25) v.currentTime = target;
    v.playbackRate = Math.abs(drift) > 0.04 ? clamp(1 - drift * 0.8, 0.9, 1.1) : 1;
    if (v.paused) v.play().catch(() => {});
  }

  return {
    layer,
    /** Where the video frame is on screen (it can be larger than the screen on phones). */
    rect: () => size,
    stop() { for (const c of clips) { c.v.pause(); c.b.pause(); } },
    render(t, playing) {
      const late = !!safari && t >= scenes.binos - 0.05;     // from the binoculars on, only the animals clip
      layer.style.visibility = late || t < V.dive.at + V.dive.dur + 0.4 ? 'visible' : 'hidden';
      const framed = layer.classList.contains('framed');
      for (const c of clips) {
        const shown = c === safari ? late : !late;
        c.wrap.style.display = c.bgWrap.style.display = shown ? '' : 'none';
        if (!shown) { if (!c.v.paused) c.v.pause(); if (!c.b.paused) c.b.pause(); continue; }
        sync(c.v, c, t, playing);
        if (framed) sync(c.b, c, t, playing);                 // side fill only exists on wide screens
        else if (!c.b.paused) c.b.pause();
      }
      if (late) {
        const lb = lensBlur(t), sw = lensSway(t);
        safari.blur.style.opacity = lb.toFixed(3);
        if (lb > 0.001) sync(safari.blur, safari, t, playing);
        else if (!safari.blur.paused) safari.blur.pause();
        safari.wrap.style.transform = sw.x || sw.y ? `translate3d(${sw.x.toFixed(2)}px,${sw.y.toFixed(2)}px,0) rotate(${sw.r.toFixed(3)}deg)` : '';
        // wide screens: the clip fills the lenses, then settles back into its frame as they open
        const cover = framed ? Math.max(1, stageEl.clientWidth / size.w) : 1;
        const back = ease('power2.inOut')(progress(t - scenes.binos, LENS.expandAt - 0.1, LENS.expandDur + 1.2));
        const k = cover + (1 - cover) * back;
        frame.style.transform = k > 1.0001 ? `scale(${k.toFixed(4)})` : '';
        return;
      }
      frame.style.transform = '';

      // drive: gently push in on the family as we cut to the close shot
      const pp = ease('power2.in')(progress(t, V.push.from, V.push.to - V.push.from));
      const ds = 1 + (V.push.scale - 1) * pp;
      drive.wrap.style.transformOrigin = `${V.push.x * 100}% ${V.push.y * 100}%`;
      drive.wrap.style.transform = `scale(${ds})`;
      // Adam's shot blooms out from the family like wet watercolour (no double exposure),
      // then settles from a slight zoom
      const cf = ease('power2.inOut')(progress(t, V.crossfade[0], V.crossfade[1] - V.crossfade[0]));
      adam.bgWrap.style.opacity = cf.toFixed(3);
      adam.wrap.style.opacity = Math.min(1, cf * 3).toFixed(3);
      if (cf > 0 && cf < 1) {
        const R = cf * Math.hypot(size.w, size.h) * 0.8, soft = Math.min(R, Math.hypot(size.w, size.h) * 0.28);
        const m = `radial-gradient(circle ${R.toFixed(1)}px at ${V.push.x * 100}% ${V.push.y * 100}%, #000 ${(100 * (1 - soft / R)).toFixed(1)}%, transparent 100%)`;
        adam.wrap.style.webkitMaskImage = adam.wrap.style.maskImage = m;
      } else adam.wrap.style.webkitMaskImage = adam.wrap.style.maskImage = 'none';
      drive.wrap.style.opacity = drive.bgWrap.style.opacity = t < V.crossfade[1] + 0.05 ? 1 : 0;
      // As he lifts the binoculars: zoom in and bring them to the centre, following them as they
      // move in the clip; then dive straight into them.
      const st = ease('power2.out')(progress(t, adam.start, V.settle.dur));
      const lp = ease('power2.inOut')(progress(t, V.lift.at, V.lift.dur));
      const dp = ease('power3.in')(progress(t, V.dive.at, V.dive.dur));
      const k = (V.settle.scale + (1 - V.settle.scale) * st) * (1 + (V.lift.scale - 1) * lp) * (1 + (V.dive.scale - 1) * dp);
      const [bx, by] = binosAt(adam.in + (t - adam.start));
      const P = [bx / 720 * size.w, by / 1280 * size.h];
      const c = Math.max(lp, dp);                          // how centred the binoculars are
      const target = [P[0] + (size.w / 2 - P[0]) * c, P[1] + (size.h / 2 - P[1]) * c];
      adam.wrap.style.transformOrigin = '0 0';
      adam.wrap.style.transform = `translate3d(${(target[0] - k * P[0]).toFixed(2)}px,${(target[1] - k * P[1]).toFixed(2)}px,0) scale(${k.toFixed(4)})`;
    },
  };
}
