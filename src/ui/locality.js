// Locality: the location-pin button in the footer opens what is around the site, group by group (schools,
// transport, hospitals, temples, nature, work), each with its own icon and colour.
// Data: project.json "locality": { title, intro, groups: [{ icon, h, items: [[name, distance]] }], note }.
import { S, $, on, esc } from '../state.js';

const ICONS = {
  // graduation cap
  school: '<path fill="currentColor" d="M12 4 1.5 9 12 14l8.5-4v5.5h1.7V9zM5.5 12.6v3.6c0 1.8 3 3.3 6.5 3.3s6.5-1.5 6.5-3.3v-3.6L12 15.7z"/>',
  // road in perspective
  road: '<g fill="currentColor"><path d="M9.6 2.5h1.5L9.9 21.5H2.6z"/><path d="M12.9 2.5h1.5l7 19h-7.3z"/><path d="M11.6 3h.8v2.6h-.8zM11.5 7.6h1v3.6h-1zM11.3 13.2h1.4v3.8h-1.4zM11.1 18.8h1.8v2.7h-1.8z"/></g>',
  // a red cross (shown on a white disc with a red ring: card.css .g-hospital)
  hospital: '<path fill="currentColor" d="M9.6 4h4.8v5.6H20v4.8h-5.6V20H9.6v-5.6H4V9.6h5.6z"/>',
  // temple front: steps, pillars, roof
  temple: '<g fill="currentColor"><path d="M12 2 3 7.5h18z"/><rect x="3.5" y="8.5" width="17" height="1.6"/><rect x="5" y="11" width="1.8" height="7"/><rect x="9" y="11" width="1.8" height="7"/><rect x="13.2" y="11" width="1.8" height="7"/><rect x="17.2" y="11" width="1.8" height="7"/><rect x="3.5" y="18.6" width="17" height="1.6"/><rect x="2.5" y="20.6" width="19" height="1.4"/></g>',
  // trees
  nature: '<g fill="currentColor"><path d="M7 2 2.5 10h2.6L2 15.5h4.2V21h1.6v-5.5H12L8.9 10h2.6z"/><path d="M16.5 5 12.7 11.5h2.1L12.2 16h3.5v5h1.6v-5h3.5l-2.6-4.5h2.1z"/></g>',
  // briefcase
  work: '<path fill="currentColor" d="M9 3.5h6A1.5 1.5 0 0 1 16.5 5v1.5H20A1.5 1.5 0 0 1 21.5 8v11a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 19V8A1.5 1.5 0 0 1 4 6.5h3.5V5A1.5 1.5 0 0 1 9 3.5zm0 1.6v1.4h6V5.1zM2.5 12.2h19v1.6h-19z"/>',
};
// one colour per topic: the heading, the icon badge and (faintly) the group's background
const COLOURS = { school: '#4a3aa8', road: '#1a5fb4', hospital: '#c62828', temple: '#b35400', nature: '#2e7d32', work: '#475569' };

export function initLocality() {
  const L = S.project.locality || {}, groups = (L.groups || []).filter(g => g && (g.items || []).length);
  if (!groups.length) return;
  $('locBtn').hidden = false;
  $('locTitle').textContent = L.title || 'Locality';
  $('locBody').innerHTML = (L.intro ? `<p class="locintro">${esc(L.intro)}</p>` : '')
    + groups.map(g => {
      const c = COLOURS[g.icon] || '#1a5fb4';
      // --t / --b: the topic colour at 8% / 22% for the group's background and border (8-digit hex)
      return `<section class="locg g-${esc(g.icon || 'road')}" style="--c:${c};--t:${c}14;--b:${c}38"><h3><span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[g.icon] || ICONS.road}</svg></span>${esc(g.h || '')}</h3>`
        // names as compact tags; distances only when "showDistance" is true in project.json
        + `<ul>${g.items.map(it => { const [name, d] = [].concat(it); return `<li>${esc(name)}${d && L.showDistance ? ` <b>${esc(d)}</b>` : ''}</li>`; }).join('')}</ul></section>`;
    }).join('')
    + (L.note ? `<div class="note">${esc(L.note)}</div>` : '');
  $('locBtn').addEventListener('click', open);
  $('locX').addEventListener('click', close);
  addEventListener('keydown', e => { if (e.key === 'Escape' && $('loc').classList.contains('open')) close(); });
  // a tap on the dimmed view around the panel closes it
  addEventListener('pointerdown', e => { if ($('loc').classList.contains('open') && !e.target.closest('#loc, #locBtn')) close(); }, true);
  on('closePopups', () => { if ($('loc').classList.contains('open')) close(); });
}

function open() {
  $('loc').classList.add('open');
  $('locBody').parentElement.scrollTop = 0;
  document.body.classList.add('lead-open');   // the same dimming and hidden buttons as the other dialogs
}

function close() {
  $('loc').classList.remove('open');
  document.body.classList.remove('lead-open');
}
