// Optional sound. Files in public/audio/ (see config.js); any that are missing are skipped,
// and the mute button only appears if at least one track actually plays.
//   music     loops from the tap, dipping under the videos' own sound
//   drive     the jeep video's soundtrack     (starts at its `at` second on the timeline)
//   family    the binoculars video's soundtrack
//   safari    the animals video's soundtrack
//   ambience  optional loop
//   engine    painted-jeep version only: follows the jeep's speed and winds down as it stops
import { audio as cfg, scenes, videoMode } from './config.js';

export function createAudio() {
  const btn = document.querySelector('#mute');
  let muted = false;
  let tracks = null;
  let engineOn = true;
  let musicLevel = 0;

  const make = (key, loop) => {
    const a = new Audio();
    a.ok = !!cfg[key].src && cfg[key].volume !== 0 && !(key === 'engine' && videoMode);
    a.preload = 'auto';
    a.loop = loop;
    if (a.ok) a.src = cfg[key].src;                      // unused/absent tracks are never requested
    a.volume = 0;
    a.addEventListener('error', () => { a.ok = false; });
    return a;
  };
  const play = (a, vol) => {
    if (!a.ok) return;
    a.volume = muted ? 0 : vol;
    const p = a.play();
    if (p) p.then(() => btn.removeAttribute('hidden')).catch(() => {});
  };
  // Phones only allow sound that was first started by a tap: start every scheduled track
  // silently inside the tap, then pause it until its moment comes.
  const unlock = (a) => {
    if (!a.ok) return;
    a.volume = 0;
    const p = a.play();
    if (p) p.then(() => { if (!a.wanted) a.pause(); }).catch(() => {});
  };

  btn.addEventListener('click', () => {
    muted = !muted;
    btn.setAttribute('aria-pressed', String(muted));
    btn.classList.toggle('off', muted);
    if (!tracks) return;
    tracks.ambience.volume = muted ? 0 : cfg.ambience.volume;
    for (const k of ['drive', 'family', 'safari', 'engine']) if (muted) tracks[k].volume = 0;
  });
  document.addEventListener('visibilitychange', () => {
    if (!tracks) return;
    if (document.hidden) for (const a of Object.values(tracks)) a.pause();
    else for (const k of ['music', 'ambience']) { const a = tracks[k]; if (a.ok && a.currentTime > 0) a.play().catch(() => {}); }
  });

  return {
    /** Must run inside the tap that starts the film (browser autoplay rules). */
    start(again = false) {
      if (!tracks) tracks = {
        music: make('music', true), ambience: make('ambience', true), engine: make('engine', true),
        drive: make('drive', false), family: make('family', false), safari: make('safari', false),
      };
      engineOn = true;
      for (const a of Object.values(tracks)) { a.wanted = false; try { if (again || a.paused) a.currentTime = 0; } catch (_) {} }
      musicLevel = 0;
      play(tracks.music, 0);
      play(tracks.ambience, cfg.ambience.volume);
      if (videoMode) { unlock(tracks.drive); unlock(tracks.family); unlock(tracks.safari); }
      else play(tracks.engine, cfg.engine.volume);
    },
    cue(what) {
      if (what === 'stop') engineOn = false;
    },
    /** Called every frame with the timeline time. speed: 0..1 (painted jeep only). */
    update(t, speed, playing) {
      if (!tracks) return;
      // music: fade in, quieter under the videos' sound
      if (tracks.music.ok) {
        const target = muted ? 0 : cfg.music.volume * (videoMode && t < scenes.binos ? cfg.music.underVideos / cfg.music.volume : 1);
        musicLevel += (target - musicLevel) * 0.05;
        tracks.music.volume = Math.max(0, Math.min(1, musicLevel));
      }
      if (videoMode) {
        for (const k of ['drive', 'family', 'safari']) {
          const a = tracks[k];
          if (!a.ok) continue;
          const local = t - cfg[k].at;
          const dur = a.duration || 6;
          const on = playing && local >= 0 && local < dur - 0.05;
          a.wanted = on;
          if (!on) { if (!a.paused) a.pause(); continue; }
          if (Math.abs(a.currentTime - local) > 0.3) a.currentTime = local;
          a.volume = muted ? 0 : cfg[k].volume;
          if (a.paused) a.play().catch(() => {});
        }
        return;
      }
      if (!tracks.engine.ok) return;
      const e = tracks.engine;
      const target = muted ? 0 : cfg.engine.volume * (engineOn ? 0.35 + 0.65 * Math.min(1, speed) : 0);
      e.volume = Math.max(0, Math.min(1, e.volume + (target - e.volume) * 0.08));
      try { e.playbackRate = 0.7 + 0.45 * Math.min(1, speed); } catch (_) {}
      if (!engineOn && e.volume < 0.01 && !e.paused) e.pause();
    },
  };
}
