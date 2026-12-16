// "Please wait" screen for the satellite map: the spinning logo and a ticker of the current offers
// (project.json offer.badges). The first page load has its own copy in index.html, which runs before this code arrives.
import { S, esc } from '../state.js';

const logo = () => import.meta.env.BASE_URL + ((typeof S.project?.logo === 'string' && S.project.logo) || 'brand/logo-192.png');

/** HTML of the waiting screen; pass the element it goes into to runOffers() once it is on the page. */
export const waitHTML = text =>
  `<div class="wait"><div class="wlogo"><i></i><img src="${esc(logo())}" alt=""></div><div class="wtxt">${esc(text)}</div>`
  + '<div class="wofr" aria-hidden="true" hidden><span>Offers</span><b></b></div></div>';

/** Cycle through the offers in box's waiting screen; stops by itself once the screen is gone. */
export function runOffers(box) {
  const el = box.querySelector('.wofr'), list = S.project?.offer?.badges || [];
  if (!el || !list.length) return;
  const b = el.querySelector('b');
  let i = 0, t = null;
  const show = () => {
    if (!el.isConnected) { clearInterval(t); return; }
    b.textContent = '🎁 ' + list[i++ % list.length];
    b.classList.remove('in'); void b.offsetWidth; b.classList.add('in');   // replay the slide-in
  };
  el.hidden = false;
  show();
  t = setInterval(show, 2200);
}
