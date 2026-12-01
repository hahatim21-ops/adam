// ?debug — timeline scrubber, scene jumps and outlines for wheels, lenses, masks and warp handles.
import { geometry, life, manifest } from './config.js';

export function initDebug({ tl, scenes, stageEl, worldEl, render }) {
  const panel = document.createElement('div');
  panel.className = 'debug-panel';
  panel.innerHTML = `
    <div class="row"><button data-a="play">▶︎ / ❚❚</button><input type="range" min="0" max="${tl.duration()}" step="0.01" value="0"><output>0.00</output></div>
    <div class="row">${Object.keys(scenes).map((k) => `<button data-s="${k}">${k}</button>`).join('')}<label><input type="checkbox" checked> outlines</label></div>`;
  document.body.appendChild(panel);
  const range = panel.querySelector('input[type=range]');
  const out = panel.querySelector('output');
  const box = panel.querySelector('input[type=checkbox]');
  document.documentElement.classList.remove('locked');
  document.body.classList.add('debugging');

  const seek = (t) => { tl.pause(); tl.time(t); render(); };
  range.addEventListener('input', () => seek(+range.value));
  panel.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.a === 'play') tl.paused() ? tl.play() : tl.pause();
    if (b.dataset.s) seek(scenes[b.dataset.s] + 0.001);
  });
  (function tick() {
    range.value = tl.time();
    out.textContent = tl.time().toFixed(2);
    requestAnimationFrame(tick);
  })();

  // outlines in world coordinates
  const [W, H] = geometry.size;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'debug-svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const c = (x, y, r, col) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${col}" stroke-width="5" stroke-dasharray="14 10"/>`;
  const e = ([x, y, rx, ry], col) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="none" stroke="${col}" stroke-width="4"/>`;
  const r = ([x0, y0, x1, y1], col) => `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="none" stroke="${col}" stroke-width="4"/>`;
  let html = '';
  for (const w of Object.values(geometry.jeep.wheels)) html += c(w.cx, w.cy, w.r, '#e11');
  for (const l of Object.values(geometry.binoculars)) html += c(l.cx, l.cy, l.r, '#17f');
  for (const h of life.handles) html += e(h.region, '#0a0') + (h.pivot ? c(h.pivot[0], h.pivot[1], 6, '#0a0') : '');
  for (const p of Object.values(manifest.party)) html += r(p.box, '#f0f');
  html += r(manifest.adam.bino, '#fa0') + r(manifest.adam.patch, '#fa0');
  html += `<polygon points="${geometry.jeep.leg.map((p) => p.join(',')).join(' ')}" fill="none" stroke="#ff0" stroke-width="3"/>`;
  svg.innerHTML = html;
  worldEl.appendChild(svg);
  const toggle = () => { svg.style.display = box.checked ? '' : 'none'; stageEl.classList.toggle('debug', box.checked); };
  box.addEventListener('change', toggle);
  toggle();
}
