// Plot card (and the common-use card): details, Enquire on WhatsApp (via the lead form), Share.
import { S, $, esc, plot, statusOf, emit } from '../state.js';
import { statusName } from '../data/status.js';
import { areaText, ft, fmt1, fill } from '../data/units.js';
import { sideLengthsFt } from '../scene/highlight.js';
import { openLeadForm } from './leadForm.js';

const body = document.body;
let current = null;

export const plotUrl = n => {
  const u = new URL(location.href);
  u.search = ''; u.hash = '';
  if (n != null) u.searchParams.set('plot', n);
  return u.href;
};

function roadText(p) {
  const L = S.layout;
  const r = (L.roads || []).concat(L.extRoads || []).find(x => x.id === p.road);
  if (r) return r.name;
  return p.roadFt ? `${p.roadFt} ft road` : '—';
}

const facingList = p => p.facing.filter((f, i) => i === 0 || p.front[i] >= 3);

export function showPlot(n) {
  const p = plot(n);
  if (!p) return;
  current = { kind: 'plot', n };
  const P = S.project, st = statusOf(n), sold = S.hasStatus && st === 'sold';
  const corner = p.corner ?? facingList(p).length > 1;
  $('cTitle').textContent = `Plot No. ${n}`;
  $('cSub').textContent = [facingList(p)[0] ? `${facingList(p)[0]} facing` : '', corner ? 'Corner plot' : '', P.approvalShort || ''].filter(Boolean).join(' · ');
  const C = P.colors?.status || {};
  const rows = [];
  if (S.hasStatus) rows.push(['Status', `<span class="stp" style="background:${esc(C[st] || '#ddd')}">${esc(statusName(n))}</span>`]);
  rows.push(['Area (approx.)', esc(areaText(p.area, p.areaSqft))]);
  rows.push(['Sides (ft)', esc(sideLengthsFt(p).join(' × '))]);
  rows.push(['Facing', esc(facingList(p).join(', ') || '—')]);
  if (p.front[0] > 0) rows.push(['Main frontage', `≈ ${fmt1(ft(p.front[0]))} ft`]);
  rows.push(['Abutting road', esc(roadText(p))]);
  $('cTab').innerHTML = rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('');
  $('cWaText').textContent = sold ? 'Ask about similar plots' : 'Enquire on WhatsApp';
  $('cWa').hidden = false;
  $('cShare').hidden = false;
  $('cNote').textContent = [P.contact?.whatsappDisplay ? `WhatsApp ${P.contact.whatsappDisplay}` : '', 'Areas are approximate.'].filter(Boolean).join(' · ');
  open();
}

export function showCommon(id) {
  const c = (S.layout.commonUse || []).find(x => x.id === id);
  if (!c) return;
  current = { kind: 'common', id };
  $('cTitle').textContent = c.title;
  $('cSub').textContent = 'Common use · ' + (S.project.name || '');
  $('cTab').innerHTML = (c.rows || []).map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('');
  $('cWa').hidden = true;
  $('cShare').hidden = true;
  $('cNote').textContent = 'Areas are approximate, measured from the approved drawing.';
  open();
}

function open() {
  $('card').classList.add('open');
  body.classList.add('card-open');
  emit('layout');
}

export function closeCard(silent) {
  if (!current) return;
  current = null;
  $('card').classList.remove('open');
  body.classList.remove('card-open');
  emit('layout');
  silent || emit('cardClosed');
}

export const cardPlot = () => (current?.kind === 'plot' ? current.n : null);

/** WhatsApp link with the message filled in. */
export function waUrl(text) {
  return `https://wa.me/${S.project.contact.whatsapp}?text=${encodeURIComponent(text)}`;
}

export function waMessage(kind, n, name) {
  const P = S.project, M = P.messages || {};
  const sold = S.hasStatus && statusOf(n) === 'sold';
  const tpl = sold ? (name ? M.soldLead : M.soldSkip) : (name ? M.lead : M.skip);
  const link = /^https?:$/.test(location.protocol) ? plotUrl(n) : '';
  return fill(tpl || 'Hi, is plot {n} in {layout} still available? {link}', { name, n, layout: P.name, link, place: P.place || '' });
}

export function initCard() {
  $('cx').addEventListener('click', () => closeCard());
  addEventListener('keydown', e => { if (e.key === 'Escape' && current && !$('lead').classList.contains('open')) closeCard(); });
  $('cWa').addEventListener('click', () => { const n = cardPlot(); n != null && openLeadForm(n); });
  $('cShare').addEventListener('click', async () => {
    const n = cardPlot(); if (n == null) return;
    const P = S.project, u = plotUrl(n), b = $('cShare'), M = P.messages || {};
    const vars = { n, layout: P.name, place: P.place || '' };
    try {
      if (navigator.share) { await navigator.share({ title: fill(M.shareTitle || 'Plot No. {n} – {layout}', vars), text: fill(M.shareText || 'Plot No. {n} in {layout}', vars), url: u }); return; }
      await navigator.clipboard.writeText(u);
      b.textContent = 'Link copied ✓';
      setTimeout(() => (b.textContent = 'Share this plot'), 2000);
    } catch (e) {
      if (!e || e.name !== 'AbortError') prompt('Copy this link:', u);
    }
  });
  // swipe the card down to close it (phones)
  const g = $('cardGrab'); let y0 = null;
  g.addEventListener('pointerdown', e => { y0 = e.clientY; g.setPointerCapture(e.pointerId); });
  g.addEventListener('pointerup', e => { if (y0 != null && e.clientY - y0 > 40) closeCard(); y0 = null; });
}
