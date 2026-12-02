import './style.css';
import { gsap } from 'gsap';
import { scenes, jeepDrive, adamLift, manifest, party, video, videoMode } from './config.js';
import { createVideos } from './scenes/videos.js';
import { measure, apply, view } from './stage.js';
import { progress } from './util.js';
import { createJeep, jeepX } from './scenes/jeep.js';
import { createLens } from './scenes/lens.js';
import { createPortrait } from './scenes/portrait.js';
import { createSavanna } from './scenes/savanna.js';
import { createSafariParty } from './scenes/safari.js';
import { createAudio } from './audio.js';
import { fillDetails } from './details.js';

const $ = (s) => document.querySelector(s);
const qs = new URLSearchParams(location.search);
const DEBUG = qs.has('debug');
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches || qs.has('reduced');
const root = document.documentElement;

const stageEl = $('#stage'), worldEl = $('#world');
measure(stageEl);
const RES = qs.get('res') || (Math.max(innerWidth, innerHeight) * Math.min(devicePixelRatio, 2) > 1900 ? '2752' : '1600');
const url = (name) => `img/${name}-${RES}.webp`;

fillDetails(party);
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
scrollTo(0, 0);

/* ---------------- preload everything, with paw prints filling in ---------------- */
const PAINTED_JEEP = ['1A', '1A-plate', 'jeep-body', 'wheel-rear', 'wheel-front', 'adam-patch', 'adam-bino',
  ...(manifest.adam.has1B && manifest.adam.lift1B ? ['adam-1b'] : [])];
// Phones (portrait screens) use the 9:16 paintings for the savanna and party; wide screens the 16:9 ones.
const PHONE = view.portrait && !!manifest.portrait;
// With the videos, the animals clip and the party on its last frame replace the paintings.
const LIST = videoMode
  ? Object.keys(manifest.portrait.party).map((k) => ['pparty-' + k, `img/pparty-${k}.webp`])
  : PHONE
  ? [['P3', 'img/P3-1116.webp'], ['img/P3-blur.webp', 'img/P3-blur.webp'], ['img/P4-tiny.webp', 'img/P4-tiny.webp'],
     ...(manifest.portrait.fx ? [['P3plate', 'img/P3-plate-1116.webp'], ['pfx-eleBaby', 'img/pfx-eleBaby.webp'], ['pfx-eleFamily', 'img/pfx-eleFamily.webp'], ['img/pfx-cub.webp', 'img/pfx-cub.webp']] : []),
     ...Object.keys(manifest.portrait.party).map((k) => ['pparty-' + k, `img/pparty-${k}.webp`])]
  : [...[...(videoMode ? [] : PAINTED_JEEP), '3A', '4A-noparty', ...Object.keys(manifest.party).map((k) => 'party-' + k)].map((n) => [n, url(n)]),
     ['img/3A-blur.webp', 'img/3A-blur.webp'], ['img/4A-tiny.webp', 'img/4A-tiny.webp'], ...(videoMode ? [] : [['img/1A-tiny.webp', 'img/1A-tiny.webp']])];
// videos are downloaded completely before the film starts, so they never pause to buffer
const VIDEOS = videoMode ? Object.values(video.clips).flatMap((c) => [c.src, c.bg]) : [];
const images = {};
const blobs = {};
const paws = [...document.querySelectorAll('.paw')];

async function preload() {
  const list = LIST;
  const total = list.length + VIDEOS.length * 3;              // videos count extra: they're the big files
  let done = 0;
  const tick = (n = 1) => {
    done += n;
    const lit = Math.round((done / total) * paws.length);
    paws.forEach((p, i) => p.classList.toggle('on', i < lit));
    $('#loadText').textContent = done < total ? 'Packing the jeep…' : 'Ready when you are!';
  };
  await Promise.all([
    ...list.map(([key, src]) => new Promise((res) => {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => { images[key] = im; tick(); res(); });
      im.onerror = () => { console.warn('missing', src); tick(); res(); };
      im.src = src;
    })),
    ...VIDEOS.map((src) => fetch(src)
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); })
      .then((b) => { blobs[src] = URL.createObjectURL(b); })
      .catch(() => console.warn('video not preloaded, will stream:', src))
      .finally(() => tick(3))),
  ]);
}

/* ---------------- build ---------------- */
let jeep, vids, lensVeil, savanna, portrait, safariParty, tl, endedAt = null;
const audio = createAudio();
const dark = $('#dark');
const backs = { s1: $('#bg1'), s3: $('#bg3') };

function clock() {
  if (!tl) return 0;
  if (endedAt != null && tl.progress() >= 1 && !tl.paused()) return scenes.end + (performance.now() - endedAt) / 1000;
  return tl.time();
}

function render() {
  const t = clock();
  const playing = !!tl && tl.isActive();
  // 1 = jeep/Adam, 3 = through the binoculars, the savanna and the party
  const s = t < scenes.binos ? 1 : 3;
  let r = null;
  if (!PHONE || (s === 1 && jeep)) r = apply(worldEl, s === 1 && jeep ? jeep.camera(t) : savanna ? savanna.camera(t) : { x: 1376, y: 768, z: 1 });
  if (jeep) jeep.root.style.visibility = s === 1 ? 'visible' : 'hidden';
  if (savanna) savanna.root.style.visibility = s === 3 ? 'visible' : 'hidden';
  backs.s1.style.opacity = s === 1 && !videoMode ? 1 : 0;
  backs.s3.style.opacity = s === 3 && !videoMode ? 1 : 0;
  if (vids) vids.render(t, playing);                     // also pauses the videos outside their scenes
  if (s === 1) {
    if (jeep) {
      jeep.render(t, r);
      jeep.finalCanvas.style.opacity = progress(t, jeepDrive.crossfadeAt, jeepDrive.crossfadeDur).toFixed(3);
    }
  } else if (safariParty) safariParty.render(t);
  else if (portrait) portrait.render(t);
  else savanna.render(t, r);
  if (portrait && s === 1) portrait.render(t);           // keeps it hidden before its scene
  if (safariParty && s === 1) safariParty.render(t);
  lensVeil.render(t);
  // dive into the binoculars goes dark for a beat; the iris then takes over
  const diveEnd = videoMode ? video.dive.at + video.dive.dur : adamLift.diveAt + adamLift.diveDur;
  dark.style.opacity = s === 1 ? progress(t, diveEnd - 0.32, 0.32).toFixed(3) : 0;
  const spd = !videoMode && t < scenes.adam ? (jeepX(t + 0.01) - jeepX(t - 0.01)) / 0.02 / 700 : 0;
  audio.update(t, Math.max(0, spd), playing);
}

function buildTimeline() {
  tl = gsap.timeline({
    paused: true,
    onComplete: () => { endedAt = performance.now(); showEnd(true); },
  });
  for (const [k, v] of Object.entries(scenes)) tl.addLabel(k, v);
  // The master clock. Scenes read tl.time() every frame, so everything stays in sync
  // when scrubbing (?debug), skipping or replaying.
  tl.to({}, { duration: scenes.end, ease: 'none' }, 0);
  tl.call(() => $('#skip').classList.add('show'), null, 1);
  if (!videoMode) tl.call(() => audio.cue('stop'), null, jeepDrive.start + jeepDrive.duration);
}

function showEnd(on) {
  document.body.classList.toggle('ended', on);
  $('#skip').classList.remove('show');
  root.classList.toggle('locked', !on);
}

async function start() {
  $('#start').classList.add('gone');
  audio.start();
  root.classList.add('locked');
  scrollTo(0, 0);
  if (REDUCED) {
    tl.progress(1);
    stageEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, easing: 'ease-out' });
    return;
  }
  endedAt = null;
  showEnd(false);
  tl.restart();
}

function replay() {
  scrollTo({ top: 0, behavior: REDUCED ? 'auto' : 'smooth' });
  setTimeout(() => {
    endedAt = null;
    showEnd(false);
    root.classList.add('locked');
    audio.start(true);
    if (REDUCED) { tl.progress(1); return; }
    tl.restart();
  }, REDUCED ? 0 : 450);
}

async function boot() {
  await preload();
  measure(stageEl);
  const texWidth = +RES;
  const ctx = { world: worldEl, url, images, texWidth, reduced: REDUCED };
  if (videoMode) vids = createVideos({ stageEl, blobs });
  else jeep = createJeep(ctx);
  if (videoMode) safariParty = createSafariParty({ stageEl, rect: vids.rect, reduced: REDUCED });
  else if (PHONE) {
    portrait = createPortrait({ stageEl, images, reduced: REDUCED });
    backs.s3.style.backgroundImage = 'url(img/P4-tiny.webp)';
  } else savanna = createSavanna(ctx);
  lensVeil = createLens({ stageEl });
  buildTimeline();
  gsap.ticker.add(render);
  render();
  const btn = $('#startBtn');
  btn.disabled = false;
  btn.addEventListener('click', start);
  $('#skip').addEventListener('click', () => { tl.progress(1); });
  for (const b of document.querySelectorAll('[data-replay]')) b.addEventListener('click', replay);
  $('#cue').addEventListener('click', () => $('#details').scrollIntoView({ behavior: 'smooth' }));
  addEventListener('resize', () => { measure(stageEl); render(); });
  // floating buttons step aside once the guest is reading the details card
  addEventListener('scroll', () => document.body.classList.toggle('scrolled', scrollY > innerHeight * 0.35), { passive: true });
  window.__wild = {
    tl, scenes, images, view,
    seek(t) { tl.pause(); endedAt = null; tl.time(t); render(); },
    play() { start(); },
  };
  document.body.classList.add('ready');
  if (DEBUG) (await import('./debug.js')).initDebug({ tl, scenes, stageEl, worldEl, render });
  if (qs.has('autoplay')) start();
}

boot();
