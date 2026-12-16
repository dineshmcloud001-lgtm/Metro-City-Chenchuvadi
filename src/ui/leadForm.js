// Skippable lead form shown before WhatsApp opens (spec 5.1). Opened for a plot (plot card) or with no plot
// (the Offers button: a general enquiry about offers and prices).
import { S, $, esc, statusOf } from '../state.js';
import { fill } from '../data/units.js';
import { sendLead, sendSkip } from '../analytics/leads.js';
import { waUrl, waMessage } from './plotCard.js';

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
  const badges = general ? (P.offer?.badges || []) : [];
  $('leadBadges').innerHTML = badges.map(b => `<li>${esc(b)}</li>`).join('');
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
  $('lead').classList.add('open');
  document.body.classList.add('lead-open');
  setTimeout(() => ($('lName').value ? $('leadSend') : $('lName')).focus({ preventScroll: true }), 300);
}

function close() {
  $('lead').classList.remove('open');
  document.body.classList.remove('lead-open');
}

/** Open WhatsApp now (inside the tap, so pop-up blockers allow it). */
function openWA(text) {
  const url = waUrl(text);
  const w = window.open(url, '_blank');
  if (w) { try { w.opener = null; } catch { /* cross-origin */ } return; }
  return url;   // blocked: caller navigates this tab instead
}

function submit() {
  const name = $('lName').value.trim().replace(/\s+/g, ' ');
  const mobile = $('lMobile').value.trim();
  let ok = true;
  if (name.length < 2 || name.length > 60) { $('lNameErr').textContent = 'Please type your name (2 to 60 letters).'; ok = false; }
  if (!MOBILE.test(mobile)) { $('lMobileErr').textContent = 'Please type a 10-digit Indian mobile number (starts with 6, 7, 8 or 9).'; ok = false; }
  if (!ok) return;
  try { localStorage.setItem(SAVED, JSON.stringify({ name, mobile })); } catch { /* ignore */ }
  const n = plotN, status = n == null ? '' : statusOf(n);
  const sending = sendLead({ name, mobile, bestTime, plot: n ?? '', status });   // queued first: never lost
  if (n == null) { thank(name); return; }   // Offers: saved to the sheet only, no WhatsApp
  const fallback = openWA(n == null ? generalMessage(name) : waMessage('lead', n, name));
  close();
  // if the pop-up was blocked, wait for the send (max 4 s) and then go to WhatsApp in this tab
  if (fallback) sending.finally(() => { location.href = fallback; });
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
  const fallback = openWA(n == null ? generalMessage() : waMessage('skip', n));
  close();
  if (fallback) setTimeout(() => { location.href = fallback; }, 300);
}

/** WhatsApp text with no plot: messages.offerLead (with a name) or messages.general. */
export function generalMessage(name) {
  const P = S.project, M = P.messages || {};
  const tpl = name ? (M.offerLead || "Hi, I'm {name}. Please share the current offers and prices for plots in {layout}. {link}") : (M.general || 'Hi, I would like details of plots available in {layout}. {link}');
  const link = /^https?:$/.test(location.protocol) ? location.origin + location.pathname : '';
  return fill(tpl, { name, layout: P.name, link, place: P.place || '' });
}

/** WhatsApp button: open WhatsApp straight away with the general message (logged like a skipped form). */
export function openWhatsAppGeneral() {
  sendSkip({ plot: '', status: '' });
  const fallback = openWA(generalMessage());
  if (fallback) setTimeout(() => { location.href = fallback; }, 300);
}
