// Top right: colour plots by Status / Facing / Size (Status by default). Status shows only when status data exists.
import { S, $, emit } from '../state.js';

export function setMode(m) {
  if (m === 'status' && !S.hasStatus) m = 'size';
  S.mode = m;
  document.querySelectorAll('#modes button').forEach(b => {
    const on = b.dataset.m === m;
    b.classList.toggle('on', on);
    b.setAttribute('aria-checked', String(on));
  });
  emit('mode', m);
}

export function initLayers() {
  $('modes').querySelector('[data-m=status]').hidden = !S.hasStatus;
  $('modes').addEventListener('click', e => { const b = e.target.closest('button'); b && setMode(b.dataset.m); });
  setMode(S.hasStatus ? 'status' : 'size');
}
