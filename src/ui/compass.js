// Compass (turns with the camera; tap = Top plan with north up) and the touch rotate-mode button.
import { S, $, on, emit } from '../state.js';
import { go, setRotateMode, rotateMode } from '../scene/cameras.js';

const NAMES = { 0: 'north', 90: 'east', 180: 'south', 270: 'west' };

export function initCompass() {
  const rose = $('compassRose'), dirs = [...document.querySelectorAll('#compassDirs text')], el = $('compass');
  let last = null;
  // h = the way the view faces, degrees clockwise from north. The needle turns; N E S W move round the ring but stay upright.
  const show = h => {
    const r = Math.round(-h);
    if (r === last) return;
    last = r;
    rose.setAttribute('transform', `rotate(${r} 32 32)`);
    dirs.forEach(t => { const a = (+t.dataset.a + r) * Math.PI / 180; t.setAttribute('x', (32 + 23 * Math.sin(a)).toFixed(1)); t.setAttribute('y', (32 - 23 * Math.cos(a)).toFixed(1)); });
    const up = Object.keys(NAMES).map(Number).reduce((b, a) => (Math.abs(((a + r + 540) % 360) - 180) < Math.abs(((b + r + 540) % 360) - 180) ? a : b));
    el.setAttribute('aria-label', `Compass: ${NAMES[up]} is at the top of the view`);
  };
  on('heading', h => { if (!S.mapOn) show(h); });          // 3D view, every frame
  on('mapHeading', h => { if (S.mapOn) show(h); });        // satellite map (map3d.js / map2d.js)
  el.addEventListener('click', () => (S.mapOn ? emit('mapNorthUp') : go('top')));
  el.style.cursor = 'pointer';
  el.title = 'Compass – tap to turn north up';

  const rb = $('rotBtn');
  if (S.isTouch) document.body.classList.add('touch');
  rb.addEventListener('click', () => setRotateMode(!rotateMode()));
  on('rotateMode', v => { rb.classList.toggle('on', v); rb.setAttribute('aria-pressed', String(v)); });
}
