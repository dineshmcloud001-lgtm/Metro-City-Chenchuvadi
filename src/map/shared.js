// Helpers shared by the 3D and 2D Google map views.
import { S, esc } from '../state.js';
import { DG } from './geo.js';

export const CAL = new URLSearchParams(location.search).has('calibrate');

export const centre = () => {
  const B = S.layout.boundary;
  let x = 0, z = 0;
  B.forEach(p => { x += p[0]; z += p[1]; });
  return [x / B.length, z / B.length];
};
export const entrance = () => S.layout.entrance || S.layout.boundary[0];

/** N / E / S / W markers on the ground, `gap` metres outside the site's bounding box (layout -z is north). */
export function directionMarks(gap = 15) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  S.layout.boundary.forEach(([x, z]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); });
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  return [
    { t: 'N', name: 'North', x: cx, z: z0 - gap }, { t: 'E', name: 'East', x: x1 + gap, z: cz },
    { t: 'S', name: 'South', x: cx, z: z1 + gap }, { t: 'W', name: 'West', x: x0 - gap, z: cz },
  ];
}

/** Map labels are SVG pictures (Google 3D markers accept SVG, not HTML). */
export function svgLabel(t, o = {}) {
  const fs = o.fs || 13, w = Math.round(String(t).length * fs * 0.6 + 16), h = Math.round(fs + 11);
  const s = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="${(h - 2) / 2}" fill="${o.bg || '#ffffff'}" fill-opacity="${o.op ?? 0.95}" stroke="${o.bd || '#1d2430'}" stroke-opacity=".35"/><text x="${w / 2}" y="${h / 2 + fs * 0.36}" font-family="Segoe UI,Arial,Helvetica,sans-serif" font-size="${fs}" font-weight="700" text-anchor="middle" fill="${o.fg || '#1d2430'}">${esc(t)}</text></svg>`;
  return { s, w, h };
}

/** Labels for the map. withPlots: also one label per plot number (2D map / polygon fallback). */
export function labelList(withPlots) {
  const L = [], acc = S.project.colors?.accent || '#1f6f5c';
  if (withPlots) S.layout.plots.forEach(p => L.push({ t: String(p.n), x: p.c[0], z: p.c[1], plot: p.n, o: { fs: 12 } }));
  const longest = pts => { let best = null, bl = 0; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > bl) { bl = l; best = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; } } return [best, bl]; };
  (S.layout.roads || []).forEach(r => { const [m, l] = longest(r.pts); m && l > 40 && L.push({ t: r.name, x: m[0], z: m[1], road: true, o: { bg: '#2b3038', fg: '#ffffff', fs: 11, op: 0.85 } }); });
  const E = entrance();
  L.push({ t: 'Entrance', x: E[0], z: E[1], o: { bg: '#f5c518', fg: '#222222', fs: 12 } });
  (S.layout.extRoads || []).forEach(r => { const [m] = longest(r.pts); m && L.push({ t: r.name, x: E[0] + 60, z: E[1] - (r.w || 8), o: { bg: '#2b3038', fg: '#ffffff', fs: 11, op: 0.85 } }); });
  (S.layout.surroundings || []).forEach(n => { const p = n.p || n.poly?.[0]; p && L.push({ t: n.label, x: p[0], z: p[1], o: { fs: 10, op: 0.6, fg: '#3b4656' } }); });
  (S.layout.commonUse || []).forEach(c => L.push({ t: c.title, x: c.c[0], z: c.c[1], cu: c.id, o: { bg: acc, fg: '#ffffff', fs: 11 } }));
  directionMarks().forEach(d => L.push({ t: d.t, x: d.x, z: d.z, dir: true, o: { bg: d.t === 'N' ? '#d23c3c' : '#1d2430', fg: '#ffffff', fs: 16, op: 0.92 } }));
  if (CAL) S.layout.boundary.forEach((p, i) => L.push({ t: String(i), x: p[0], z: p[1], o: { bg: S.map.corners?.[i] ? '#1f6f5c' : '#d23c3c', fg: '#ffffff', fs: 13 } }));
  return L;
}

/** Rectangle the map is kept to: areaRadiusM around the layout (none while calibrating). */
export function areaBox(geo) {
  const r = +S.map.areaRadiusM;
  if (!geo || CAL || !(r > 0)) return null;
  const [cx, cz] = centre(), c = geo.ll(cx, cz), dl = r / 111320, dg = r / (111320 * Math.cos(c.lat * DG));
  return { north: c.lat + dl, south: c.lat - dl, east: c.lng + dg, west: c.lng - dg, r };
}

export function startLL(geo) {
  if (geo) { const [cx, cz] = centre(); return geo.ll(cx, cz); }
  const a = S.map.approxCenter;
  if (Array.isArray(a) && isFinite(+a[0])) return { lat: +a[0], lng: +a[1] };
  return { lat: 11.0168, lng: 76.9558 };
}

export const isTall = () => innerWidth / innerHeight < 0.8;
/** opening range scales with the site size */
export const siteSpan = () => { const B = S.layout.boundary; let r = 0; const [cx, cz] = centre(); B.forEach(p => { r = Math.max(r, Math.hypot(p[0] - cx, p[1] - cz)); }); return r; };
export const homeRange = () => siteSpan() * (isTall() ? 3.2 : 2.3);

export const roadQuads = r => {
  const out = [], n = r.pts.length, hw = r.w / 2;
  for (let i = 1; i < n; i++) {
    const a = r.pts[i - 1], b = r.pts[i];
    let dx = b[0] - a[0], dz = b[1] - a[1];
    const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const nx = -dz * hw, nz = dx * hw;
    out.push([[a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz]]);
  }
  return out;
};
