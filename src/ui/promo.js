// The sales badge: a small round "30%" button under the colour key, shown in the opening view of 3D View and Map View
// (it fades out with the landmark arrows when the view zooms in: promo.css). A tap pops the big
// "30% BUY BACK ASSURANCE*" badge for a couple of seconds; a tap anywhere closes it sooner.
// Data: project.json "promo": { show, value, line1, line2, terms, seconds }.
import { S, $, on } from '../state.js';

// a laurel branch: leaves along a curve from the bottom (30,62) up to (16,2), drawn in gold
function laurel(k) {
  const P = t => [(1 - t) ** 2 * 30 + 2 * (1 - t) * t * 2 + t * t * 16, (1 - t) ** 2 * 62 + 2 * (1 - t) * t * 40 + t * t * 2];
  let leaves = '';
  for (let i = 0; i < 7; i++) {
    const t = 0.1 + i * 0.13, [x, y] = P(t), [x2, y2] = P(t + 0.01);
    const a = Math.atan2(y2 - y, x2 - x) * 180 / Math.PI, s = 1 - i * 0.06;
    leaves += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${(7 * s).toFixed(1)}" ry="${(2.6 * s).toFixed(1)}" transform="rotate(${(a + 40).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)}) translate(-5 0)"/>`
      + `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${(5.5 * s).toFixed(1)}" ry="${(2.2 * s).toFixed(1)}" transform="rotate(${(a - 40).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)}) translate(-4 0)"/>`;
  }
  return `<defs><linearGradient id="lauG${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2b0"/><stop offset=".5" stop-color="#f2b92e"/><stop offset="1" stop-color="#b8790c"/></linearGradient></defs>`
    + `<g fill="url(#lauG${k})"><path d="M30 62Q2 40 16 2" fill="none" stroke="url(#lauG${k})" stroke-width="1.6"/>${leaves}</g>`;
}

let timer = 0;

export function initPromo() {
  const P = S.project.promo;
  if (!P || P.show === false || !P.value) return;
  const btn = $('promoBtn'), box = $('promo'), star = P.terms ? '*' : '';
  const label = [P.value, P.line1, P.line2].filter(Boolean).join(' ');
  btn.querySelector('.pv').textContent = P.value;     // the button shows only the value; the badge says the rest
  btn.setAttribute('aria-label', label);
  btn.hidden = false;

  box.querySelector('.pv').textContent = P.value;
  box.querySelector('.l1').textContent = P.line1 || '';
  box.querySelector('.l2').textContent = (P.line2 || '') + star;
  box.querySelector('.pt').textContent = P.terms ? '*' + P.terms : '';
  box.querySelectorAll('.lau').forEach((s, k) => (s.innerHTML = laurel(k)));

  const ms = Math.max(1, +P.seconds || 2) * 1000;
  const close = () => {
    clearTimeout(timer);
    if (box.hidden || box.classList.contains('out')) return;
    box.classList.add('out');
    timer = setTimeout(() => { box.hidden = true; box.classList.remove('in', 'out'); }, 320);
  };
  btn.addEventListener('click', e => {
    e.stopPropagation();
    clearTimeout(timer);
    // grow out of the button
    const b = btn.getBoundingClientRect();
    box.style.setProperty('--ox', `${b.left + b.width / 2}px`);
    box.style.setProperty('--oy', `${b.top + b.height / 2}px`);
    box.classList.remove('in', 'out');
    box.hidden = false;
    void box.offsetWidth;                 // restart the animation when tapped again
    box.classList.add('in');
    timer = setTimeout(close, ms);
  });
  box.addEventListener('click', close);
  addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  on('closePopups', close);
}
