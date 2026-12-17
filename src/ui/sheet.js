// Details sheet: peek row + Layout / Rules tabs built from project.json (Locality has its own footer button: locality.js).
// Phones: hidden until the Site Details button opens it as a pop-up (close: ✕, tap outside, drag down, Esc).
// Desktop: side panel toggled by ⓘ or Site Details. ('peek' is the closed state on phones.)
import { S, $, esc, emit, isDesktop } from '../state.js';
import { fill } from '../data/units.js';

let state = 'peek';
const body = document.body;

function sectionHTML(sec, vars) {
  let h = '';
  if (sec.h) h += `<h3>${esc(sec.h)}</h3>`;
  if (sec.sub) h += `<div class="mut">${esc(sec.sub)}</div>`;
  if (sec.table) h += `<table>${sec.table.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</table>`;
  // list items may contain <b> for emphasis (trusted project data, but only <b> is kept)
  if (sec.list) h += `<ul>${sec.list.map(li => `<li>${esc(li).replace(/&lt;(\/?)b&gt;/g, '<$1b>')}</li>`).join('')}</ul>`;
  if (sec.text) h += `<p>${esc(sec.text)}</p>`;
  if (sec.note) h += `<div class="note">${esc(fill(sec.note, vars))}</div>`;
  return h;
}

function contactHTML() {
  const c = S.project.contact || {};
  const rows = [];
  c.whatsappDisplay && rows.push(['WhatsApp', `<a href="https://wa.me/${esc(c.whatsapp)}" target="_blank" rel="noopener">${esc(c.whatsappDisplay)}</a>`]);
  c.phoneDisplay && rows.push(['Call' + (c.person ? ` (${esc(c.person)})` : ''), `<a href="tel:${esc(c.phone)}">${esc(c.phoneDisplay)}</a>`]);
  c.email && rows.push(['Email', `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>`]);
  c.website && rows.push(['Website', `<a href="${esc(c.website)}" target="_blank" rel="noopener">${esc(c.website.replace(/^https?:\/\/(www\.)?|\/$/g, ''))}</a>`]);
  c.facebook && rows.push(['Facebook', `<a href="${esc(c.facebook)}" target="_blank" rel="noopener">Page ↗</a>`]);
  c.instagram && rows.push(['Instagram', `<a href="${esc(c.instagram)}" target="_blank" rel="noopener">Profile ↗</a>`]);
  let h = `<h3>Contact ${esc(S.project.promoter || '')}</h3><table>${rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>`;
  if (c.office) h += `<div class="note">Office: ${esc(c.office)}</div>`;
  return h;
}

export function initSheet() {
  const P = S.project, vars = { plots: S.layout.plots.length, disclaimer: P.disclaimer || '' };
  $('peekStats').innerHTML = (P.peek || []).map(s => `<div><b>${esc(fill(s.value, vars))}</b>${esc(fill(s.label, vars))}</div>`).join('');
  $('peekAddr').textContent = P.addressLocal || '';
  if (P.lang) $('peekAddr').lang = P.lang;

  const tabs = P.tabs || [];
  $('tabs').innerHTML = tabs.map((t, i) => `<button type="button" role="tab" data-t="${esc(t.id)}" aria-selected="${!i}"${i ? '' : ' class="on"'}>${esc(t.title)}</button>`).join('');
  $('tabBodies').innerHTML = tabs.map((t, i) => {
    let h = t.sections.map(s => sectionHTML(s, vars)).join('');
    if (i === 0 && P.offer?.show) h = `<div class="offer">${esc(P.offer.text)}</div>` + h;
    if (i === 0) h = `<div class="sumx">${$('sheetGrab').querySelector('.peekrow .stats').outerHTML}<div class="ta">${esc(P.addressLocal || '')}</div></div>` + h + contactHTML();
    return `<div class="tabbody" role="tabpanel" id="tab-${esc(t.id)}"${i ? ' hidden' : ''}>${h}</div>`;
  }).join('');
  $('tabs').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    $('tabs').querySelectorAll('button').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', String(on)); });
    $('tabBodies').querySelectorAll('.tabbody').forEach(d => { d.hidden = d.id !== 'tab-' + b.dataset.t; });
    if (state === 'peek' && !isDesktop()) setSheet('full');
  });

  // ⓘ (desktop side panel) and the Site Details button
  $('infoBtn').addEventListener('click', () => setSide(body.classList.contains('side-hidden')));
  $('detBtn').addEventListener('click', () => (isDesktop() ? setSide(true) : setSheet('full')));
  $('moreBtn').addEventListener('click', e => {
    e.stopPropagation();
    if (isDesktop()) setSide(false); else setSheet(state === 'peek' ? 'full' : 'peek');
  });
  $('shade').addEventListener('click', () => setSheet('peek'));
  addEventListener('keydown', e => { if (e.key === 'Escape' && state === 'full' && !body.classList.contains('card-open')) setSheet('peek'); });
  dragSheet();
  addEventListener('resize', () => { setSheet(state); emit('layout'); });
  setSheet('peek');
  if (isDesktop() && innerWidth < 1200) setSide(false);
}

export function setSide(open) {
  body.classList.toggle('side-hidden', !open);
  $('infoBtn').classList.toggle('on', open);
  $('infoBtn').setAttribute('aria-pressed', String(open));
  emit('layout');
}

export function setSheet(s) {
  state = s;
  const sh = $('sheet');
  sh.style.transform = '';
  sh.classList.toggle('full', s === 'full');
  body.classList.toggle('sheet-up', s === 'full' && !isDesktop());
  $('moreBtn').textContent = 'Close ✕';
  $('moreBtn').setAttribute('aria-expanded', String(s === 'full'));
  emit('layout');
}

function dragSheet() {
  const sh = $('sheet'), g = $('sheetGrab');
  let y0 = null, t0 = 0, moved = false;
  g.addEventListener('pointerdown', e => {
    if (isDesktop() || e.target.closest('button')) return;
    y0 = e.clientY; t0 = performance.now(); moved = false;
    sh.classList.add('dragging'); g.setPointerCapture(e.pointerId);
  });
  g.addEventListener('pointermove', e => {
    if (y0 == null) return;
    const dy = e.clientY - y0;
    if (Math.abs(dy) > 4) moved = true;
    const base = state === 'full' ? 0 : sh.offsetHeight;
    sh.style.transform = `translateY(${Math.max(0, base + dy)}px)`;
  });
  const end = e => {
    if (y0 == null) return;
    const dy = e.clientY - y0, fast = Math.abs(dy) / (performance.now() - t0) > 0.5;
    sh.classList.remove('dragging'); y0 = null;
    if (!moved) setSheet(state === 'peek' ? 'full' : 'peek');
    else if (dy < -40 || (fast && dy < 0)) setSheet('full');
    else if (dy > 40 || (fast && dy > 0)) setSheet('peek');
    else setSheet(state);
  };
  g.addEventListener('pointerup', end);
  g.addEventListener('pointercancel', end);
}

export const peekPx = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--peek')) || 92;
export const sheetState = () => state;
