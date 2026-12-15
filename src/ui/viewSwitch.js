// Top right: the main view switch, 3D View | Map View (3D by default). Map View is greyed out when the
// satellite map cannot be shown (no Google key, or no GPS corners in map.json).
import { $, on } from '../state.js';

export function initViewSwitch({ setMap, available }) {
  const el = $('views'), mapBtn = el.querySelector('[data-view=map]');
  if (!available) {
    mapBtn.disabled = true;
    mapBtn.title = 'The satellite map is not set up for this site';
  }
  const mark = onMap => el.querySelectorAll('button').forEach(b => {
    const sel = (b.dataset.view === 'map') === !!onMap;
    b.classList.toggle('on', sel);
    b.setAttribute('aria-checked', String(sel));
  });
  el.addEventListener('click', e => {
    const b = e.target.closest('button[data-view]');
    if (b && !b.disabled) setMap(b.dataset.view === 'map');
  });
  on('mapMode', mark);
  mark(false);
}
