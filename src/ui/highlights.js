// Highlights: the star button in the footer opens a list of the layout's features with icons
// (project.json "highlights": { title, items: [{ icon, text }] }). No items: the button stays hidden.
import { S, $, on, esc } from '../state.js';

const ICONS = {
  // EB line: a transmission tower
  power: '<g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="M12 2 7.2 22M12 2l4.8 20M5 6.5h14M6.6 11h10.8M8.4 16h7.2M9.3 6.5 14.7 11M14.7 6.5 9.3 11M10 11l4.7 5M14 11l-4.7 5M8.5 16l7 6M15.5 16l-7 6"/><path d="M5 6.5v2M19 6.5v2"/></g>',
  // water tap with a drop
  water: '<g fill="currentColor"><rect x="9.5" y="3" width="6" height="2" rx="1"/><rect x="11.6" y="4.6" width="1.8" height="2.6"/><path d="M2.5 8.2h12.7a4.3 4.3 0 0 1 4.3 4.3v1.9h-3.6v-1.4a1.2 1.2 0 0 0-1.2-1.2H2.5z"/><path d="M17.7 16.3s1.9 2.2 1.9 3.4a1.9 1.9 0 0 1-3.8 0c0-1.2 1.9-3.4 1.9-3.4z"/></g>',
  // black top road in perspective
  road: '<g fill="currentColor"><path d="M9.6 2.5h1.5L9.9 21.5H2.6z"/><path d="M12.9 2.5h1.5l7 19h-7.3z"/><path d="M11.6 3h.8v2.6h-.8zM11.5 7.6h1v3.6h-1zM11.3 13.2h1.4v3.8h-1.4zM11.1 18.8h1.8v2.7h-1.8z"/></g>',
  // three road-side trees
  trees: '<g fill="currentColor"><ellipse cx="6" cy="11" rx="3.6" ry="4.6"/><ellipse cx="12" cy="8" rx="4" ry="5.4"/><ellipse cx="18" cy="11" rx="3.6" ry="4.6"/><rect x="5.3" y="14.5" width="1.4" height="6.5"/><rect x="11.3" y="12.5" width="1.4" height="8.5"/><rect x="17.3" y="14.5" width="1.4" height="6.5"/><rect x="2" y="20.6" width="20" height="1.4" rx=".7"/></g>',
  // park: bench and a tree
  park: '<g fill="currentColor"><circle cx="17" cy="7.5" r="4.6"/><rect x="16.3" y="11" width="1.4" height="10"/><rect x="2" y="13" width="11" height="1.6" rx=".5"/><rect x="2" y="15.8" width="11" height="1.6" rx=".5"/><rect x="2" y="18.6" width="11" height="1.4" rx=".5"/><rect x="3" y="18.6" width="1.4" height="3"/><rect x="10.6" y="18.6" width="1.4" height="3"/><rect x="2" y="21" width="20" height="1.2" rx=".6"/></g>',
  // solar panel on a lamp post
  solar: '<g fill="currentColor"><path d="M3 3h9.5l1.5 6H1.5z"/><rect x="6.6" y="9" width="1.4" height="13"/><path d="M7.3 10.5h9.2a1.6 1.6 0 0 1 1.6 1.6v.6h-1.6v-.6H7.3z"/><path d="M14.6 12.7h5.4l-.8 1.8h-3.8z"/><rect x="4.5" y="21" width="5.6" height="1.4" rx=".7"/></g><g stroke="#fff" stroke-width=".7"><path d="M5.6 3 5 9M9.1 3l.3 6M2.3 6h10.9"/></g><g stroke="currentColor" stroke-width="1.1" stroke-linecap="round"><path d="M17.3 16l.1 1.8M15.6 15.6l-.8 1.4M19 15.6l.8 1.4"/></g>',
  star: '<path fill="currentColor" d="M12 2.6l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"/>',
};

export function initHighlights() {
  const H = S.project.highlights || {}, items = (H.items || []).filter(i => i && i.text);
  if (!items.length) return;
  $('hlBtn').hidden = false;
  $('hlTitle').textContent = H.title || 'Highlights';
  $('hlList').innerHTML = items.map(i => `<li><span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[i.icon] || ICONS.star}</svg></span><b>${esc(i.text)}</b></li>`).join('');
  $('hlBtn').addEventListener('click', open);
  $('hlX').addEventListener('click', close);
  addEventListener('keydown', e => { if (e.key === 'Escape' && $('hl').classList.contains('open')) close(); });
  // a tap on the dimmed view around the dialog closes it
  addEventListener('pointerdown', e => { if ($('hl').classList.contains('open') && !e.target.closest('#hl, #hlBtn')) close(); }, true);
  on('closePopups', () => { if ($('hl').classList.contains('open')) close(); });
}

function open() {
  $('hl').classList.add('open');
  document.body.classList.add('lead-open', 'hl-open');   // lead-open: the same dimming and hidden buttons as the other dialogs
}

function close() {
  $('hl').classList.remove('open');
  document.body.classList.remove('lead-open', 'hl-open');
}
