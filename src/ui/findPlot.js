// 🔍 Find plot: the number range comes from the data.
import { S, $ } from '../state.js';
import { closePops } from './topbar.js';

export function initFind(select) {
  const nums = S.layout.plots.map(p => p.n), lo = Math.min(...nums), hi = Math.max(...nums);
  const q = $('q'), msg = $('findMsg');
  q.min = lo; q.max = hi;
  q.placeholder = `Plot number (${lo} – ${hi})`;
  $('findBox').addEventListener('submit', e => {
    e.preventDefault();
    const n = parseInt(q.value, 10);
    if (!S.plotsByN.has(n)) {
      msg.textContent = Number.isFinite(n) ? `There is no plot ${n} in this layout.` : `Type a plot number from ${lo} to ${hi}.`;
      return;
    }
    msg.textContent = '';
    closePops();
    q.blur();
    select(n, { fly: true });
  });
  q.addEventListener('input', () => { msg.textContent = ''; });
}
