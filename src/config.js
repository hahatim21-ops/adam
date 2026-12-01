// Everything you might want to tweak lives here.
// Coordinates are in source-image pixels (the paintings are 2752 x 1536).
import geometry from './geometry.json';
import manifest from './generated/manifest.json';

export { geometry, manifest };

/* ------------------------------------------------------------------ party */
// Anything still in [brackets] is a placeholder to fill in.
export const party = {
  child: 'Adam',
  title: 'Wild ONE',
  date: '2027-04-20',                       // ISO date, used for the countdown and calendar
  dateLabel: 'Tuesday, 20 April 2027',
  time: '5:00 PM onwards',                  // shown as written
  startTime: '17:00',                       // 24h, for calendar files; leave '' for an all-day event
  endTime: '20:00',                         // a guess for the calendar entry; change if you know it
  timezone: 'Asia/Kolkata',
  venueName: 'Jamali Apartments',
  venueAddress: '[VENUE ADDRESS]',
  mapsLink: '[LINK]',                       // Google Maps share link; '[LINK]' falls back to a search
  rsvpBy: '[DATE]',
  rsvpName: '[NAME]',
  rsvpPhone: '+91 88797 21953',             // WhatsApp number with country code
  hosts: 'Munira & Abdeali Suratwala',
  whatsappMessage: "We'll be there for Adam's Wild ONE! 🦁",
};

/* ----------------------------------------------------------------- videos */
// Scenes 1 & 2 are the two video clips (made by tools/prepare_video.py). Add ?paintings to the
// address to see the older version built from the jeep painting instead.
// For each clip: `start`/`end` are timeline seconds, `in` is the clip time shown at `start`.
export const video = {
  enabled: true,
  clips: {
    drive: { src: 'video/drive.mp4', bg: 'video/drive-bg.mp4', start: 0, end: 5.6, in: 0 },
    adam: { src: 'video/adam.mp4', bg: 'video/adam-bg.mp4', start: 4.9, end: 9.0, in: 0.1 },
  },
  crossfade: [4.9, 5.6],                                  // drive -> Adam
  push: { from: 4.3, to: 5.6, scale: 1.32, x: 0.5, y: 0.46 },   // ease in on the family as we cut
  settle: { dur: 1.3, scale: 1.07 },                      // the Adam shot settles from a slight zoom
  // As Adam lifts the binoculars the camera zooms in and keeps them centred, then dives in.
  lift: { at: 6.6, dur: 1.4, scale: 1.9 },
  dive: { at: 8.25, dur: 0.65, scale: 6 },
  // where the binoculars are in the Adam clip: [clip seconds, x, y] in 720x1280 video pixels
  // (tracked with template matching; the clip's own camera drifts a little)
  track: [[1.8, 348, 704], [2.0, 338, 667], [2.2, 336, 645], [2.4, 332, 630], [2.6, 330, 624], [2.8, 334, 622],
    [3.0, 343, 624], [3.2, 348, 627], [3.4, 354, 631], [3.6, 361, 636], [3.8, 368, 640], [4.0, 375, 644], [4.1, 378, 645]],
  portraitCover: 0.75,                                    // narrower than this (w/h) fills the screen
};
const videoMode = video.enabled && !(typeof location !== 'undefined' && new URLSearchParams(location.search).has('paintings'));
export { videoMode };

/* --------------------------------------------------------------- timeline */
// Scene start times in seconds (~20 s with the videos).
export const scenes = videoMode
  ? {
      jeep: 0,          // 1. the jeep drives in (video)
      adam: 4.9,        // 2. Adam picks up the binoculars (video), then dives into them
      binos: 9.25,      // 3. through the binoculars: two lenses open on the savanna, then fill the screen
      savanna: 12.1,    // 4. the savanna comes alive
      party: 15.3,      // 5. party time
      end: 20.2,        // 6. details
    }
  : { jeep: 0, adam: 5.2, binos: 8.4, savanna: 11.25, party: 14.45, end: 19.35 };

// 3. Looking through the binoculars (seconds after scenes.binos). Dark screen with two lens
// holes that open on the savanna, focus hunts and locks, then the lenses grow to fill the screen.
export const lens = {
  irisDur: 0.9,
  focus: [[0, 1], [0.85, 1], [1.3, 0], [1.55, 0.5], [1.9, 0]],   // [seconds, blur]
  expandAt: 2.0,
  expandDur: 0.85,
};

export const jeepDrive = {
  start: 0.15,
  duration: 4.3,        // seconds from entering to standstill
  distance: 2400,       // px travelled (starts this far left of its painted spot)
  brakeAt: 0.52,        // fraction of the drive when braking begins
  crossfadeAt: 4.75,    // layered build -> untouched 1A
  crossfadeDur: 0.6,
  bumps: [1650, 1180, 760, 420],   // road bumps, as distance remaining when the FRONT wheel hits them
};

export const adamLift = {
  start: 5.9,
  anticipation: 0.22,
  rise: 0.7,
  to: { dx: -84, dy: -122, rot: 20, scale: 1.1 },   // binoculars move up to Adam's eyes
  glintAt: 7.05,
  diveAt: 7.45,
  diveDur: 0.6,
  darkHold: 0.35,
};

export const binos = {
  irisDur: 1.0,
  focus: [[0.85, 1], [1.35, 0], [1.6, 0.55], [1.95, 0]],   // [seconds into scene, blur amount]
  zoomAt: 2.05,          // seconds into the scene
  zoomDur: 2.15,
  inLensFade: [0.55, 0.8],  // fraction of the zoom when 3A fades in inside the right lens
};

// Phones (9:16 paintings): the clean savanna dissolves into the party painting, then its pieces
// arrive. Seconds after the party starts.
export const portraitBeats = {
  mixDur: 1.3,
  bunting: 1.0,
  balloons: 0.95,
  hats: 1.3,
  gifts: 1.8,
  confetti: 2.2,
  line1: 2.4,
  wild: 3.4,
  date: 3.95,
};

// Wide screens: seconds after the party starts
export const partyBeats = {
  mixDur: 1.2,
  bunting: 0.5,
  balloons: 0.45,
  hats: 0.8,
  gifts: 1.4,
  confetti: 1.9,
  line1: 2.2,
  wild: 3.25,
  date: 3.8,
};

/* ----------------------------------------------------------------- camera */
// Each camera is { x, y, z }: the source pixel at the screen centre and a zoom factor.
// Landscape z = 1 fills the screen with the whole painting; portrait (9:16 phones) z = 1 fills
// the screen height, so the camera frames and pans across a slice of the painting.
export const camera = {
  portraitFill: 1.07,        // slightly more than full height, to trim the painted paper edge
  landscape: {
    jeepFollowZoom: 1.12,
    jeepRest: { x: 1376, y: 768, z: 1 },
    adam: { x: 1395, y: 560, z: 2.15 },
    binos: { x: 1376, y: 768, z: 1 },
    lensView: { x: 1170, y: 820, z: 1.6 },        // what the binocular lenses look at (the giraffes)
    savannaEntry: { x: 1090, y: 790, z: 2 },
    savannaStart: { x: 1376, y: 740, z: 1.08 },   // after the lenses fill the screen
    savannaEnd: { x: 1376, y: 768, z: 1 },
    party: { x: 1376, y: 768, z: 1 },
  },
  portrait: {
    jeepFollowZoom: 1,
    jeepRest: { x: 1440, y: 768, z: 1 },
    adam: { x: 1395, y: 560, z: 1.9 },
    binos: { x: 1880, y: 768, z: 0.64 },          // the right lens, large; cream paper above/below
    savannaEntry: { x: 1090, y: 800, z: 2.2 },
    savannaStart: { x: 1120, y: 768, z: 1 },       // giraffes and elephants…
    savannaMid: { x: 1560, y: 768, z: 1 },         // …drifting to the rhino
    savannaEnd: { x: 1560, y: 768, z: 1 },
    party: { x: 1400, y: 768, z: 1 },
  },
  // Phones use the 9:16 paintings (P3 / P4, 1116 x 2000). Points are in those paintings' pixels.
  phone: {
    lensView: { x: 430, y: 1190, zoom: 1.6 },     // through the lenses: the giraffes, close
    savanna: { x: 560, y: 1080, zoom: 1.0 },      // then the whole scene (fills the screen)
    savannaDrift: { x: 520, y: 1120, zoom: 1.06 },
    party: { x: 558, y: 1000 },                   // the party painting, shown full width
    partyWidth: 990,                              // painting pixels across the screen at the end
  },
};

/* ------------------------------------------- living painting: phone versions */
// Same idea as `life` below, for the 9:16 paintings: P3 (clean savanna) then P4 (party).
const S = Math.sin;
export const phoneLife = {
  savanna: {
    wind: { top: 1540, peak: 1720, amp: 3, calm: [[640, 1410, 1070, 1630]] },
    handles: [
      { kind: 'rotate', region: [280, 1000, 245, 72], pivot: [280, 1270], f: t => 0.6 * S(t * 1.2) },
      { kind: 'rotate', region: [905, 1015, 210, 78], pivot: [1015, 1320], f: t => 0.5 * S(t * 1.05 + 2) },
      { kind: 'move', region: [290, 1410, 130, 120], f: t => [0.8 * S(t * 3.2), -1.6 * Math.abs(S(t * 3.2))] },
      { kind: 'rotate', region: [396, 1462, 22, 62], pivot: [388, 1398], f: t => 3 * S(t * 2.3) },
      { kind: 'move', region: [100, 1445, 62, 60], f: t => [0.8 * S(t * 4.8 + 1), -2.2 * Math.abs(S(t * 4.8 + 1))] },
      { kind: 'rotate', region: [154, 1462, 12, 32], pivot: [150, 1430], f: t => 4 * S(t * 3.4) },
      { kind: 'move', region: [215, 1478, 52, 50], f: t => [0.6 * S(t * 5.3 + 2), -2 * Math.abs(S(t * 5.3 + 2))] },
      { kind: 'rotate', region: [406, 1112, 30, 45], pivot: [395, 1172], f: t => 2 * S(t * 0.9) },
      { kind: 'rotate', region: [441, 1152, 22, 36], pivot: [450, 1200], f: t => -1.8 * S(t * 0.75 + 1) },
      { kind: 'rotate', region: [575, 1350, 40, 40], pivot: [615, 1336], f: t => -3 * (0.5 + 0.5 * S(t * 1.1)) },
      { kind: 'rotate', region: [722, 1500, 40, 45], pivot: [725, 1560], f: t => -2 * S(t * 0.7) },
      { kind: 'rotate', region: [836, 1488, 60, 70], pivot: [840, 1582], f: t => 1.2 * S(t * 0.6) },
      { kind: 'rotate', region: [958, 1475, 40, 38], pivot: [955, 1530], f: t => 1.8 * S(t * 0.65 + 2) },
      { kind: 'breathe', region: [900, 1560, 140, 55], pivot: [900, 1606], f: t => 1 + 0.012 * S(t * 1.9) },
    ],
  },
  party: {
    wind: { top: 1720, peak: 1860, amp: 3, calm: [[520, 1440, 1070, 1720]] },
    handles: [
      { kind: 'rotate', region: [360, 860, 210, 60], pivot: [370, 1190], f: t => 0.5 * S(t * 1.15) },
      { kind: 'rotate', region: [990, 905, 120, 55], pivot: [990, 1160], f: t => 0.6 * S(t * 1.05 + 2) },
      { kind: 'move', region: [225, 1290, 135, 120], f: t => [0.8 * S(t * 3.2), -1.6 * Math.abs(S(t * 3.2))] },
      { kind: 'rotate', region: [346, 1362, 20, 50], pivot: [338, 1312], f: t => 3 * S(t * 2.3) },
      { kind: 'move', region: [370, 1372, 60, 48], f: t => [0.8 * S(t * 4.8 + 1), -2.2 * Math.abs(S(t * 4.8 + 1))] },
      { kind: 'move', region: [520, 1365, 85, 65], f: t => [0.6 * S(t * 3.2 + 1.6), -1.6 * Math.abs(S(t * 3.2 + 1.6))] },
      { kind: 'rotate', region: [505, 975, 25, 35], pivot: [535, 1040], f: t => -1.6 * S(t * 0.75 + 1) },
      { kind: 'rotate', region: [494, 1170, 22, 34], pivot: [485, 1120], f: t => -3 * (0.5 + 0.5 * S(t * 0.8)) },
      { kind: 'rotate', region: [670, 1268, 36, 36], pivot: [705, 1260], f: t => -3 * (0.5 + 0.5 * S(t * 1.1)) },
      { kind: 'rotate', region: [596, 1552, 32, 38], pivot: [598, 1602], f: t => -2 * S(t * 0.7) },
      { kind: 'rotate', region: [770, 1537, 52, 60], pivot: [770, 1622], f: t => 1.2 * S(t * 0.6) + 3 * pulse(t + 2, 8, 0.28) },
      { kind: 'rotate', region: [985, 1582, 33, 38], pivot: [985, 1632], f: t => 1.8 * S(t * 0.65 + 2) },
    ],
  },
};

/* --------------------------------------------------------- living painting */
// Warp handles for the savanna. Each one gently bends a soft elliptical region:
//   region: [cx, cy, rx, ry]   pivot: [x, y]
//   kind: 'move' (dx, dy), 'rotate' (deg, about pivot), 'breathe' (vertical scale about pivot)
// Motion functions get t in seconds and return the amount; keep them to a few px / degrees.
const s = Math.sin;
const pulse = (t, period, width) => {           // occasional smooth bump, 0..1
  const ph = ((t % period) + period) % period / period;
  return ph < width ? Math.sin(Math.PI * ph / width) ** 2 : 0;
};
export const life = {
  wind: { top: 1100, peak: 1330, amp: 5.5, calm: [[1720, 980, 2500, 1300]] },
  handles: [
    // acacia canopies in the breeze
    { id: 'treeBig', kind: 'rotate', region: [860, 576, 300, 115], pivot: [930, 929], f: t => 0.55 * s(t * 1.15) + 0.2 * s(t * 2.7) },
    { id: 'treeL', kind: 'rotate', region: [240, 690, 205, 80], pivot: [234, 886], f: t => 0.7 * s(t * 1.3 + 1) },
    { id: 'treeR', kind: 'rotate', region: [2435, 637, 225, 78], pivot: [2446, 854], f: t => 0.55 * s(t * 1.05 + 2) },
    // elephants walking (step bob), trunks swaying, the baby bouncier
    { id: 'eleBig', kind: 'move', region: [440, 925, 200, 160], f: t => [walk(t) + 1.2 * s(t * 3.5), -2.2 * Math.abs(s(t * 3.5))] },
    { id: 'eleBigTrunk', kind: 'rotate', region: [553, 978, 48, 85], pivot: [550, 912], f: t => 3.2 * s(t * 2.4) },
    { id: 'eleBaby', kind: 'move', region: [648, 1000, 100, 80], f: t => [walk(t) + 1.2 * s(t * 5.2 + 1), -3.4 * Math.abs(s(t * 5.2 + 1))] },
    { id: 'eleBabyTrunk', kind: 'rotate', region: [710, 1005, 26, 45], pivot: [703, 968], f: t => 5 * s(t * 3.6) },
    { id: 'eleMid', kind: 'move', region: [845, 980, 135, 105], f: t => [walk(t) + 1.2 * s(t * 3.5 + 1.6), -2.2 * Math.abs(s(t * 3.5 + 1.6))] },
    { id: 'eleMidTrunk', kind: 'rotate', region: [926, 1005, 32, 62], pivot: [918, 958], f: t => 3.4 * s(t * 2.1 + 1) },
    // giraffes: one looks around, one grazes
    { id: 'giraffeR', kind: 'rotate', region: [1075, 730, 55, 78], pivot: [1140, 830], f: t => -1.6 * s(t * 0.75 + 1) + 1.4 * pulse(t, 7, 0.3) },
    { id: 'giraffeGraze', kind: 'rotate', region: [1070, 885, 42, 72], pivot: [1048, 790], f: t => -4 * (0.5 + 0.5 * s(t * 0.8)) },
    // rhino nodding
    { id: 'rhino', kind: 'rotate', region: [1500, 958, 68, 78], pivot: [1570, 940], f: t => -3.2 * (0.5 + 0.5 * s(t * 1.1)) },
    // lions breathing, with an occasional head turn
    { id: 'lion', kind: 'rotate', region: [2085, 1080, 100, 125], pivot: [2090, 1215], f: t => 1.2 * s(t * 0.6) + 3.5 * pulse(t + 2, 8, 0.28) },
    { id: 'lionessL', kind: 'rotate', region: [1845, 1075, 62, 78], pivot: [1850, 1160], f: t => -2.2 * s(t * 0.7) - 3 * pulse(t + 5, 9, 0.25) },
    { id: 'lionessR', kind: 'rotate', region: [2380, 1108, 64, 78], pivot: [2395, 1190], f: t => 1.8 * s(t * 0.65 + 2) },
    { id: 'lionBody', kind: 'breathe', region: [2215, 1165, 240, 115], pivot: [2215, 1250], f: t => 1 + 0.012 * s(t * 1.9) },
    { id: 'lionessLBody', kind: 'breathe', region: [1935, 1150, 175, 70], pivot: [1935, 1205], f: t => 1 + 0.014 * s(t * 2.2 + 1) },
    { id: 'lionessRBody', kind: 'breathe', region: [2430, 1175, 120, 110], pivot: [2430, 1260], f: t => 1 + 0.013 * s(t * 2.05 + 2) },
  ],
  // the elephants amble a few px to the right during the savanna scene, then stay put
  walkPx: 14,
};
function walk(t) {
  const a = scenes.savanna, b = scenes.party + 2;
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return life.walkPx * u * u * (3 - 2 * u);
}

/* ------------------------------------------------------------------ audio */
// Drop any of these into public/audio/ — missing files are simply skipped.
// drive.mp3 / family.mp3 are the videos' own soundtracks (set volume: 0 to leave one out).
// `at` = timeline second the track starts; the music dips under the videos' sound.
export const audio = {
  music: { src: 'audio/music.mp3', volume: 0.55, underVideos: 0.3 },
  ambience: { src: '', volume: 0.35 },                       // e.g. 'audio/ambience.mp3' if you add one
  engine: { src: 'audio/engine.mp3', volume: 0.6 },          // painted-jeep version only
  drive: { src: 'audio/drive.mp3', volume: 0.85, at: 0 },
  family: { src: 'audio/family.mp3', volume: 0.7, at: 4.8 },
};
