// ?calibrate – our setup tool: click boundary corners on the satellite photo, copy the GPS settings.
import { S, $, esc } from '../state.js';

let last = null, lastAlt = null;

export function calClick(lat, lng, alt, ctx) {
  last = [lat, lng];
  lastAlt = alt != null && isFinite(alt) ? +alt : null;
  ctx.gm()?.pin(lat, lng);
  calUI(ctx);
}

export function calUI(ctx) {
  const C = $('calib'), corners = ctx.corners, geo = ctx.geo(), ks = Object.keys(corners);
  const names = S.map.cornerNames || {};
  const res = {};
  geo && geo.res.forEach(r => { res[r.k] = r.err; });
  const scaleBad = geo && geo.scale && Math.abs(geo.scale - 1) > 0.03;
  const snip = '"corners": {\n' + ks.map(k => `  "${k}": [${corners[k][0].toFixed(7)}, ${corners[k][1].toFixed(7)}]`).join(',\n') + '\n}';
  C.innerHTML = `<h4>Place the layout on the map</h4>
   <div class="mut">1. Find the site (type its lat, lng and press Go).<br>2. Click a boundary corner on the photo, then press its number (the numbers are shown on the map at each corner).<br>3. Set 2–4 corners far apart, then copy the settings into <b>public/data/map.json</b>.</div>
   <div class="row"><input id="calGo" placeholder="lat, lng  e.g. 10.6042, 77.1613"><button id="calGoB" class="pri" type="button">Go</button></div>
   <div>${last ? `Clicked: <b>${last[0].toFixed(7)}, ${last[1].toFixed(7)}</b>${lastAlt != null ? `<br><span class="mut">Ground height here: ${lastAlt.toFixed(1)} m (groundAltitudeM is ${esc(S.map.groundAltitudeM)})</span>` : ''}` : 'Click a corner on the satellite photo…'}</div>
   <div class="lets">${S.layout.boundary.map((_, i) => `<button type="button" data-k="${i}" ${last ? '' : 'disabled'} title="Set corner ${i}${names[i] ? ' (' + esc(names[i]) + ')' : ''} here">${i}</button>`).join('')}</div>
   ${ks.length ? `<table>${ks.map(k => `<tr><td><b>${esc(k)}</b>${names[k] ? ' ' + esc(names[k]) : ''}</td><td>${corners[k][0].toFixed(6)}, ${corners[k][1].toFixed(6)}</td><td>${res[k] != null && ks.length > 1 ? res[k].toFixed(1) + ' m' : ''}</td><td><button type="button" data-del="${esc(k)}" title="Remove">×</button></td></tr>`).join('')}</table>` : ''}
   ${geo && geo.n > 1 ? `<div class="mut">Layout north is ${geo.north.toFixed(1)}° from true north · scale check ${(geo.scale * 100).toFixed(1)}%</div>` : geo ? '<div class="mut">Set one more corner to fix the rotation.</div>' : ''}
   ${scaleBad ? `<div class="warn">The corners are ${(Math.abs(geo.scale - 1) * 100).toFixed(1)}% off the drawing's size: check that each number is on the right corner.</div>` : ''}
   ${ks.length ? `<textarea id="calOut" readonly>${esc(snip)}</textarea><div class="row"><button id="calCopy" class="pri" type="button">Copy settings</button></div>` : ''}`;
  C.querySelector('#calGoB').onclick = () => { const m = C.querySelector('#calGo').value.match(/(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)/); m && ctx.gm()?.goTo(+m[1], +m[2]); };
  C.querySelectorAll('[data-k]').forEach(b => (b.onclick = () => { if (!last) return; corners[b.dataset.k] = last.slice(); last = null; ctx.refresh(); }));
  C.querySelectorAll('[data-del]').forEach(b => (b.onclick = () => { delete corners[b.dataset.del]; ctx.refresh(); }));
  const cp = C.querySelector('#calCopy');
  if (cp) cp.onclick = async () => { const t = C.querySelector('#calOut'); try { await navigator.clipboard.writeText(t.value); } catch { t.select(); document.execCommand('copy'); } cp.textContent = 'Copied ✓'; };
}
