// The dialogs that dim the view: the Offers / enquiry form (#lead), Locality (#loc) and Highlights (#hl).
// Only one is open at a time: opening one closes the others (and the other popups listening to 'closePopups').
// They share the body's lead-open class (the dimming, with the bottom buttons hidden), which goes only when none
// of them is left open, so a late close of one can never bring the buttons back over another.
import { emit } from '../state.js';

const IDS = ['lead', 'loc', 'hl'];
const el = id => document.getElementById(id);
const anyOpen = () => IDS.some(id => el(id)?.classList.contains('open'));

export function showDialog(id) {
  emit('closePopups');
  el(id).classList.add('open');
  document.body.classList.add('lead-open');
}

/** Close one dialog (false if it was not open). */
export function hideDialog(id) {
  const d = el(id);
  if (!d || !d.classList.contains('open')) return false;
  d.classList.remove('open');
  if (!anyOpen()) {
    document.body.classList.remove('lead-open');
    // a phone keyboard (the form's fields) can leave the page scrolled: put it back so nothing hidden below shows
    if (document.scrollingElement?.scrollTop || document.scrollingElement?.scrollLeft) document.scrollingElement.scrollTo(0, 0);
  }
  return true;
}
