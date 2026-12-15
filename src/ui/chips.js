// Camera chips (labels from layout.json cameras) + ⟳ Orbit. The 3D / Map switch is top right (viewSwitch.js).
import { S, $, on, esc } from '../state.js';
import { go, startOrbit, stopOrbit, orbiting } from '../scene/cameras.js';

const ORDER = ['aerial', 'top', 'entrance', 'common', 'side', 'wide'];

export function initChips() {
  const cams = S.layout.cameras || {};
  const names = ORDER.filter(k => cams[k]).concat(Object.keys(cams).filter(k => !ORDER.includes(k)));
  const el = $('cams');
  el.innerHTML = names.map((k, i) => `<button type="button" data-v="${esc(k)}"${i ? '' : ' class="on"'}>${esc(cams[k].label || k)}</button>`).join('')
    + '<button type="button" data-v="spin">⟳ Orbit</button>';
  el.addEventListener('click', e => {
    const b = e.target.closest('button[data-v]');
    if (!b) return;
    if (b.dataset.v === 'spin') { orbiting() ? stopOrbit() : startOrbit(); return; }
    go(b.dataset.v);
  });
  const mark = v => el.querySelectorAll('button[data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  on('camera', mark);
  on('orbit', o => el.querySelector('[data-v=spin]').classList.toggle('on', o));
  on('interact', () => !orbiting() && mark(null));
}
