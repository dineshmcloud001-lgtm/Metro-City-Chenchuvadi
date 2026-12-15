// Gesture hint shown on first load; fades on the first touch or after a few seconds.
import { S, $, on } from '../state.js';

export function initHint() {
  const h = $('hint');
  h.innerHTML = S.isTouch
    ? '<div>☝️ <b>One finger</b> – move</div><div>✌️ <b>Two fingers</b> – pinch to zoom, drag up / down to tilt</div><div>🔄 <b>Rotate button</b> – turns the view</div>'
    : '<div>🖱️ <b>Drag</b> – move</div><div>🖱️ <b>Right-drag</b> – turn and tilt</div><div>🖱️ <b>Scroll</b> – zoom</div><div>👆 <b>Click a plot</b> – its details</div>';
  let gone = false;
  const hide = () => { if (gone) return; gone = true; h.style.opacity = '0'; setTimeout(() => (h.style.display = 'none'), 700); };
  on('interact', hide);
  setTimeout(hide, 6500);
}
