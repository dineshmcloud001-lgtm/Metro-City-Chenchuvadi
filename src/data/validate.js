// Checks for the data files in public/data/. Pure functions (no browser or Vite APIs), so the
// app (src/data/load.js) and the command-line check (npm run validate) share them.
// Each returns a list of problems; an empty list means the file is usable.

export const isPt = p => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]);
export const isPoly = a => Array.isArray(a) && a.length >= 3 && a.every(isPt);
const isLL = p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180;

export function validateLayout(L) {
  const e = [];
  if (!L || typeof L !== 'object') return ['layout.json is empty'];
  if (!isPoly(L.boundary)) e.push('boundary must be a list of at least 3 [x, z] points');
  if (!Array.isArray(L.plots) || !L.plots.length) e.push('plots is empty');
  const seen = new Set();
  (L.plots || []).forEach((p, i) => {
    const id = `plot #${i} (n=${p && p.n})`;
    if (!Number.isInteger(p.n) || p.n < 1) e.push(`${id}: n must be a positive whole number`);
    if (seen.has(p.n)) e.push(`${id}: duplicate plot number`);
    seen.add(p.n);
    if (!isPoly(p.poly)) e.push(`${id}: poly must have 3+ points`);
    if (!(p.area > 0)) e.push(`${id}: area must be > 0`);
    if (!isPt(p.c)) e.push(`${id}: c (label point) missing`);
    if (!Array.isArray(p.facing) || !Array.isArray(p.front)) e.push(`${id}: facing and front must be lists`);
  });
  (L.roads || []).forEach(r => { if (!r.id || !(r.w > 0) || !Array.isArray(r.pts) || r.pts.length < 2) e.push(`road ${r.id || '?'}: needs id, w and 2+ pts`); });
  (L.commonUse || []).forEach(c => { if (!c.id || !isPoly(c.poly)) e.push(`common use ${c.id || '?'}: needs id and poly`); });
  if (!L.cameras || !L.cameras.aerial) e.push('cameras.aerial is missing');
  return e;
}

export function validateProject(P) {
  const e = [];
  if (!P || !P.name) e.push('project.json: name is missing');
  if (!P?.contact?.whatsapp || !/^\d{11,15}$/.test(P.contact.whatsapp)) e.push('project.json: contact.whatsapp must be digits with country code, e.g. 919876543210');
  if (!Array.isArray(P?.tabs)) e.push('project.json: tabs must be a list');
  (P?.tabs || []).forEach((t, i) => {
    if (!t.id || !t.title || !Array.isArray(t.sections)) e.push(`project.json: tabs[${i}] needs id, title and sections`);
  });
  ['lead', 'skip'].forEach(k => { if (!P?.messages?.[k]) e.push(`project.json: messages.${k} (WhatsApp text) is missing`); });
  const hex = /^#[0-9a-f]{6}$/i;
  ['accent', 'highlight'].forEach(k => { if (P?.colors?.[k] && !hex.test(P.colors[k])) e.push(`project.json: colors.${k} must be a 6-digit hex colour such as #336699`); });
  if (P?.sizeBands && !(Array.isArray(P.sizeBands) && P.sizeBands.every((x, i, a) => x > 0 && (!i || x > a[i - 1]))))
    e.push('project.json: sizeBands must be rising sq.ft numbers');
  return e;
}

/** map.json: GPS corners keyed by boundary vertex number. Problems here only switch the map off. */
/** map.json "ground": a height grid the satellite-view model follows (see src/map/ground.js) */
export const groundOk = g => !!g && [g.x0, g.z0].every(Number.isFinite) && g.step > 0
  && Number.isInteger(g.nx) && Number.isInteger(g.nz) && g.nx >= 2 && g.nz >= 2
  && Array.isArray(g.h) && g.h.length === g.nz && g.h.every(r => Array.isArray(r) && r.length === g.nx && r.every(Number.isFinite));

export function validateMap(M, L) {
  const e = [];
  if (!M || !Object.keys(M).length) return ['map.json missing: the satellite view is off'];
  const c = M.corners || {}, n = L?.boundary?.length || 0, keys = Object.keys(c);
  if (keys.length < 2) e.push('map.json: corners needs at least 2 points (3 or more recommended)');
  keys.forEach(k => {
    if (!(Number.isInteger(+k) && +k >= 0 && +k < n)) e.push(`map.json: corner "${k}" is not a boundary vertex (0–${n - 1})`);
    if (!isLL(c[k])) e.push(`map.json: corner "${k}" must be [lat, lng]`);
  });
  if (M.approxCenter && !isLL(M.approxCenter)) e.push('map.json: approxCenter must be [lat, lng]');
  if (M.mapType && !/^(SATELLITE|HYBRID|ROADMAP|TERRAIN)$/.test(M.mapType)) e.push('map.json: mapType must be SATELLITE, HYBRID, ROADMAP or TERRAIN');
  if (M.renderer && !/^(3d|2d)$/.test(M.renderer)) e.push('map.json: renderer must be "3d" or "2d"');
  if (M.groundAltitudeM != null && !Number.isFinite(+M.groundAltitudeM)) e.push('map.json: groundAltitudeM must be a number (metres)');
  if (M.ground != null && !groundOk(M.ground)) e.push('map.json: ground must be { x0, z0, step, nx, nz, h } with nz rows of nx heights (it is ignored until fixed)');
  return e;
}

/** plot-status.json: { "plot number": "available" | "booked" | "sold" }. */
export function validateStatus(raw, L) {
  const e = [], have = new Set((L?.plots || []).map(p => p.n));
  for (const k in raw || {}) {
    if (k.startsWith('_')) continue;
    const v = String(raw[k]).trim().toLowerCase();
    if (!/^(available|booked|sold)$/.test(v)) e.push(`plot-status.json: plot ${k} has "${raw[k]}" (use available, booked or sold)`);
    if (!have.has(+k)) e.push(`plot-status.json: plot ${k} is not in the layout`);
  }
  return e;
}
