// Skippable lead form shown before WhatsApp opens (spec 5.1). Opened for a plot (plot card) or with no plot
// (the Offers button: a general enquiry about offers and prices).
import { S, $, on, esc, statusOf } from '../state.js';
import { fill } from '../data/units.js';
import { sendLead, sendSkip } from '../analytics/leads.js';
import { waMessage, openWhatsApp, clean } from './plotCard.js';
import { showDialog, hideDialog } from './dialogs.js';
import { offerBadges, offerHTML } from './waiting.js';

const SAVED = 'sm.leadContact';
const MOBILE = /^[6-9]\d{9}$/;
const THANKS_MS = 2800;   // how long the Offers thank-you shows before the dialog closes
let plotN = null, bestTime = '', doneT = null;

export function initLeadForm() {
  const P = S.project, F = P.leadForm || {};
  $('leadTitle').textContent = F.title || 'Before we open WhatsApp';
  $('leadConsent').textContent = F.consent || "We'll contact you about this layout on WhatsApp or by phone.";
  $('lTimes').innerHTML = (F.bestTimes || ['Morning', 'Afternoon', 'Evening']).map(t => `<button type="button" data-t="${esc(t)}">${esc(t)}</button>`).join('');
  $('lTimes').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    bestTime = bestTime === b.dataset.t ? '' : b.dataset.t;
    $('lTimes').querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.t === bestTime));
  });
  $('lMobile').addEventListener('input', e => { e.target.value = e.target.value.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '').slice(0, 10); $('lMobileErr').textContent = ''; });
  $('lName').addEventListener('input', () => { $('lNameErr').textContent = ''; });
  $('leadForm').addEventListener('submit', e => { e.preventDefault(); submit(); });
  $('leadSkip').addEventListener('click', skip);
  $('leadX').addEventListener('click', close);
  addEventListener('keydown', e => { if (e.key === 'Escape' && $('lead').classList.contains('open')) close(); });
  on('closePopups', () => { if ($('lead').classList.contains('open')) close(); });
}

export function openLeadForm(n = null) {
  plotN = n;
  clearTimeout(doneT);
  const P = S.project, F = P.leadForm || {}, general = n == null, vars = { n, promoter: P.promoter || '', layout: P.name };
  // general = the Offers button: offer badges, a "Get offer" button that only saves to the sheet, no WhatsApp
  $('lead').classList.toggle('general', general);
  $('lead').classList.remove('done');
  $('leadTitle').textContent = general ? (F.offerTitle || 'Offers & prices') : (F.title || 'Before we open WhatsApp');
  $('leadIntro').textContent = general ? '' : fill(F.intro || 'Leave your name and number so the team can call you back about plot {n}.', vars);
  const badges = general ? offerBadges() : [];
  $('leadBadges').innerHTML = badges.map(b => `<li>${offerHTML(b)}</li>`).join('');
  $('leadBadges').hidden = !badges.length;
  $('leadSend').querySelector('span').textContent = general ? (F.offerButton || 'Get offer') : (F.button || 'Send & open WhatsApp');
  const offer = general && P.offer?.show && P.offer.text;   // the offer itself shows only when project.json turns it on
  $('leadOffer').hidden = !offer;
  $('leadOffer').textContent = offer || '';
  try {
    const s = JSON.parse(localStorage.getItem(SAVED) || 'null');
    if (s) { $('lName').value = s.name || ''; $('lMobile').value = s.mobile || ''; }
  } catch { /* ignore */ }
  $('lNameErr').textContent = $('lMobileErr').textContent = '';
  showDialog('lead');   // (closes any other dialog; dims the view)
  setTimeout(() => { if ($('lead').classList.contains('open')) ($('lName').value ? $('leadSend') : $('lName')).focus({ preventScroll: true }); }, 300);
}

function close() {
  clearTimeout(doneT);   // the thank-you's own timer must not fire later, over whatever is open by then
  hideDialog('lead');
}

/** Open WhatsApp now (inside the tap, so pop-up blockers allow it). */
const openWA = text => { openWhatsApp(text); };

function submit() {
  const name = $('lName').value.trim().replace(/\s+/g, ' ');
  const mobile = $('lMobile').value.trim();
  let ok = true;
  if (name.length < 2 || name.length > 60) { $('lNameErr').textContent = 'Please type your name (2 to 60 letters).'; ok = false; }
  if (!MOBILE.test(mobile)) { $('lMobileErr').textContent = 'Please type a 10-digit Indian mobile number (starts with 6, 7, 8 or 9).'; ok = false; }
  if (!ok) return;
  try { localStorage.setItem(SAVED, JSON.stringify({ name, mobile })); } catch { /* ignore */ }
  const n = plotN, status = n == null ? '' : statusOf(n);
  sendLead({ name, mobile, bestTime, plot: n ?? '', status });   // queued first: never lost
  if (n == null) { thank(name); return; }   // Offers: saved to the sheet only, no WhatsApp
  openWA(waMessage('lead', n, name));
  close();
}

/** Offers: show the thank-you in the dialog, then close it. */
function thank(name) {
  const F = S.project.leadForm || {};
  const first = name.split(' ')[0];
  $('leadThanks').innerHTML = `<div class="tick" aria-hidden="true">✓</div><b>${esc(fill(F.offerThanksTitle || 'Thank you, {name}!', { name: first }))}</b>`
    + esc(F.offerThanks || 'Our team will call you soon with the current offers.');
  $('lead').classList.add('done');
  clearTimeout(doneT);
  doneT = setTimeout(close, THANKS_MS);
}

function skip() {
  const n = plotN;
  sendSkip({ plot: n ?? '', status: n == null ? '' : statusOf(n) });
  openWA(n == null ? generalMessage() : waMessage('skip', n));
  close();
}

/** WhatsApp text with no plot: messages.offerLead (with a name) or messages.general. */
export function generalMessage(name) {
  const P = S.project, M = P.messages || {};
  const tpl = name ? (M.offerLead || "Hi, I'm {name}. Please share the current offers and prices for plots in {layout}. {link}") : (M.general || 'Hi, I would like details of plots available in {layout}. {link}');
  return clean(fill(tpl, { name, layout: P.name, link: '', place: P.place || '' }));   // no page link in the message
}

/** WhatsApp button: open WhatsApp straight away with the general message (logged like a skipped form). */
export function openWhatsAppGeneral() {
  sendSkip({ plot: '', status: '' });
  openWA(generalMessage());
}
