// Camera chips (labels from layout.json cameras). The 3D / Map switch is top right (viewSwitch.js).
import { S, $, on, esc } from '../state.js';
import { go } from '../scene/cameras.js';

const ORDER = ['aerial', 'top', 'entrance', 'common', 'north', 'side', 'wide'];

export function initChips() {
  const cams = S.layout.cameras || {};
  const names = ORDER.filter(k => cams[k]).concat(Object.keys(cams).filter(k => !ORDER.includes(k)));
  const el = $('cams');
  el.innerHTML = names.map((k, i) => `<button type="button" data-v="${esc(k)}"${i ? '' : ' class="on"'}>${esc(cams[k].label || k)}</button>`).join('');
  el.addEventListener('click', e => {
    const b = e.target.closest('button[data-v]');
    if (b) go(b.dataset.v);
  });
  const mark = v => el.querySelectorAll('button[data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  on('camera', mark);
  on('interact', () => mark(null));
}
