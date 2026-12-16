// Build public/data/layout.json (+ a report) from the CAD trace and the client's plot table.
// usage: node build-layout.mjs <workdir> <xl_plots.json> <outdir>
import fs from 'node:fs';
import path from 'node:path';

const [W, XL, OUT] = process.argv.slice(2);
const rd = f => JSON.parse(fs.readFileSync(path.join(W, f), 'utf8'));
const F = rd('faces.json'), B = rd('boundary3.json'), R = rd('roads.json');
const xl = JSON.parse(fs.readFileSync(XL, 'utf8'));

const K = 0.3898;                              // metres per PDF point (checked against plot dimensions)
const GPS = {                                  // client intake: boundary vertex -> [lat, lng]
  12: { name: 'North-west', ll: [10.6061510, 77.1615821] },
  14: { name: 'North-east', ll: [10.6058070, 77.1631096] },
  25: { name: 'South-east', ll: [10.6024891, 77.1631994] },
  0:  { name: 'South-west', ll: [10.6022386, 77.1590903] },
};

/* ---------- geometry helpers (in PDF points, y up) ---------- */
const sArea = P => { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
const cen = P => { let a = 0, x = 0, y = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], c = p[0] * q[1] - q[0] * p[1]; a += c; x += (p[0] + q[0]) * c; y += (p[1] + q[1]) * c; } return [x / (3 * a), y / (3 * a)]; };
const inPoly = (pt, P) => { let s = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) s = !s; } return s; };
function clean(P) {                             // drop repeated and collinear vertices
  let Q = P.filter((p, i) => { const q = P[(i + 1) % P.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.05; });
  let ch = true;
  while (ch && Q.length > 3) {
    ch = false;
    for (let i = 0; i < Q.length; i++) {
      const a = Q[(i + Q.length - 1) % Q.length], b = Q[i], c = Q[(i + 1) % Q.length];
      const l = Math.hypot(c[0] - a[0], c[1] - a[1]); const d = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / (l || 1);
      if (d < 0.15) { Q.splice(i, 1); ch = true; break; }
    }
  }
  return Q;
}

/* ---------- georeference: rotate the drawing so local north = true north ---------- */
const DG = Math.PI / 180, RE = 6378137;
const ids = Object.keys(GPS).map(Number);
const o = GPS[ids[0]].ll, c0 = Math.cos(o[0] * DG);
const en = ll => [(ll[1] - o[1]) * DG * RE * c0, (ll[0] - o[0]) * DG * RE];
const Pp = ids.map(i => [B[i][0] * K, B[i][1] * K]), Qq = ids.map(i => en(GPS[i].ll));
const mean = A => A.reduce((s, p) => [s[0] + p[0] / A.length, s[1] + p[1] / A.length], [0, 0]);
const mp = mean(Pp), mq = mean(Qq);
let re = 0, im = 0, dd = 0;
Pp.forEach((p, i) => { const px = p[0] - mp[0], py = p[1] - mp[1], qx = Qq[i][0] - mq[0], qy = Qq[i][1] - mq[1]; re += qx * px + qy * py; im += qy * px - qx * py; dd += px * px + py * py; });
const phi = Math.atan2(im, re), simScale = Math.hypot(re, im) / dd;
const cph = Math.cos(phi), sph = Math.sin(phi);

const bc = cen(B);                              // origin: centre of the site
const L = p => {                                // PDF point -> local metres (x east, z south)
  const x = (p[0] - bc[0]) * K, n = (p[1] - bc[1]) * K;
  const xe = cph * x - sph * n, nn = sph * x + cph * n;
  return [+xe.toFixed(2), +(-nn).toFixed(2)];
};
const LP = P => P.map(L);
// residuals at fixed scale after rotation fit
const resid = ids.map((i, k) => { const p = [(B[i][0]) * K, B[i][1] * K]; const px = p[0] - mp[0], py = p[1] - mp[1]; const e = cph * px - sph * py + mq[0], n = sph * px + cph * py + mq[1]; return { v: i, name: GPS[i].name, m: +Math.hypot(e - Qq[k][0], n - Qq[k][1]).toFixed(1) }; });

/* ---------- faces ---------- */
const lots = F.faces;
const lotPolys = lots.map(f => f.P);
const inBoundary = pt => inPoly(pt, B);
const onLot = pt => lotPolys.some(P => inPoly(pt, P));
const DIR = ['North', 'North-East', 'East', 'South-East', 'South', 'South-West', 'West', 'North-West'];
const dirOf = (nx, ny) => DIR[Math.round((((Math.atan2(nx, ny) / DG) + 360) % 360) / 45) % 8];   // nx east, ny north (PDF frame)
// compass direction in the true-north frame: rotate the PDF normal by phi
const tdir = (nx, ny) => dirOf(cph * nx - sph * ny, sph * nx + cph * ny);

/* roads: local polylines + lookup */
const roads = R.map(r => ({ id: r.id, name: r.name, w: +(r.wft * 0.3048).toFixed(2), wft: r.wft, pts: [L(r.a), L(r.b)], _a: r.a, _b: r.b }));
function nearRoad(pt, nrm) {
  let best = null, bd = 1e9;
  for (const r of roads) {
    const [a, b] = [r._a, r._b], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    if (nrm && Math.abs((dx * nrm[0] + dy * nrm[1]) / Math.sqrt(l2)) > 0.4) continue;    // road must run along the edge
    let t = ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / l2; if (t < -0.02 || t > 1.02) continue; t = Math.max(0, Math.min(1, t));
    const d = Math.hypot(pt[0] - a[0] - t * dx, pt[1] - a[1] - t * dy) * K;
    const lim = r.w / 2 + 2.5;
    if (d < lim && d < bd) { bd = d; best = r; }
  }
  return best;
}

const segD = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
const onMainEdge = m => segD(m, B[12], B[13]) < 6 || segD(m, B[13], B[14]) < 6;   // north boundary = the public main road
const MAINROAD = { id: 'main', wft: 40 };
const xlBy = {}; xl.slice(1).forEach(r => { xlBy[+r.A] = r; });
const norm = s => (s || '').split('/').map(t => t.trim()).filter(Boolean).join(' / ');
const report = { missingInExcel: [], missingInDrawing: [], areaMismatch: [], blankCells: [], roadMismatch: [], facingNotOnRoad: [], noRoadEdge: [] };

const plots = [];
for (const f of F.faces.filter(f => f.labels.length)) {
  const n = +f.labels[0];
  let P = clean(f.P); if (sArea(P) < 0) P = P.slice().reverse();   // CCW in y-up frame
  const aM2 = Math.abs(sArea(P)) * K * K;
  // road edges: a point just outside the edge sits on road (inside site, on no lot)
  const edges = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
    if (l * K < 1.2) continue;
    const nx = dy / l, ny = -dx / l;                                  // outward normal for CCW
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], q = [m[0] + nx * 4, m[1] + ny * 4];
    if (onMainEdge(m) && !onLot(q)) edges.push({ dir: tdir(nx, ny), len: l * K, m: q, nrm: [nx, ny], main: true });
    else if (inBoundary(q) && !onLot(q)) edges.push({ dir: tdir(nx, ny), len: l * K, m: q, nrm: [nx, ny] });
  }
  const x = xlBy[n];
  if (!x) report.missingInExcel.push(n);
  const xf = x && x.E ? x.E.trim() : null;
  const byDir = {};
  edges.forEach(e => { byDir[e.dir] = (byDir[e.dir] || 0) + e.len; });
  let order = Object.keys(byDir).sort((a, b) => byDir[b] - byDir[a]);
  // Excel facing first; its frontage is the edge in that direction, else the longest edge whose direction shares a word with it
  let main = order[0], xfOk = true;
  if (xf) {
    if (byDir[xf] >= 3) main = xf;
    else {
      const parts = xf.split('-');
      const cand = order.filter(d => byDir[d] >= 3 && d.split('-').some(w => parts.includes(w)));
      const wft = x && x.G ? +x.G : null;
      const rOf = d => { const e = edges.filter(e => e.dir === d).sort((a, b) => b.len - a.len)[0]; const r = e.main ? MAINROAD : nearRoad(e.m, e.nrm); return r ? r.wft : null; };
      const byW = wft ? cand.filter(d => rOf(d) === wft) : [];
      if (byW.length) main = byW[0];
      else if (cand.length) main = cand[0];
      else if (order.length) { report.facingNotOnRoad.push({ n, excel: xf, drawing: order.join(', ') }); xfOk = false; }
    }
  }
  const facing = [], front = [];
  if (xf && xfOk) { facing.push(xf); front.push(+(byDir[main] || 0).toFixed(2)); order.filter(d => d !== xf && d !== main && byDir[d] >= 3).forEach(d => { facing.push(d); front.push(+byDir[d].toFixed(2)); }); }
  else { order.forEach(d => { facing.push(d); front.push(+byDir[d].toFixed(2)); }); main = order[0]; }
  if (!order.length) report.noRoadEdge.push(n);
  const mainEdge = edges.filter(e => e.dir === main).sort((a, b) => b.len - a.len)[0] || edges[0];
  const rd = e => e.main ? MAINROAD : nearRoad(e.m, e.nrm);
  let road = mainEdge ? rd(mainEdge) : null;
  if (!road) for (const e of edges.slice().sort((a, b) => b.len - a.len)) { road = rd(e); if (road) break; }
  const rec = { n, poly: LP(P), area: +aM2.toFixed(2), c: L(cen(P)), facing, front };
  if (road) rec.road = road.id;
  if (x) {
    if (x.G) rec.roadFt = +x.G;
    if (x.F) rec.corner = /^y/i.test(x.F);
    if (x.B) rec.dims = norm(x.B);
    const miss = ['B', 'C', 'D', 'E', 'F', 'G', 'H'].filter(k => !x[k]);
    if (miss.length) report.blankCells.push({ n, missing: miss.map(k => ({ B: 'Dimension', C: 'Area sq.ft', D: 'Area cent', E: 'Facing', F: 'Corner', G: 'Front road', H: 'Status' })[k]) });
    if (x.C) { const sq = aM2 * 10.7639, d = (+x.C - sq) / sq; if (Math.abs(d) > 0.08) report.areaMismatch.push({ n, excelSqft: +x.C, drawingSqft: Math.round(sq), diffPct: Math.round(d * 100) }); }
    if (road && x.G && Math.abs(+x.G - road.wft) > 0.5) report.roadMismatch.push({ n, excelFt: +x.G, drawingFt: road.wft, road: road.id });
  }
  plots.push(rec);
}
plots.sort((a, b) => a.n - b.n);
const have = new Set(plots.map(p => p.n));
Object.keys(xlBy).forEach(k => { if (!have.has(+k)) report.missingInDrawing.push(+k); });

/* ---------- common use ---------- */
const words = F.faces.filter(f => (f.words || []).length);
const parks = words.filter(f => f.words[0] === 'PARK').sort((a, b) => b.A - a.A);
const commonUse = [];
const sqft = m2 => m2 * 10.7639;
const rows = (m2, use, shows) => [['Area (approx.)', `${m2.toFixed(0)} m² · ${Math.round(sqft(m2)).toLocaleString('en-IN')} sq.ft · ${(sqft(m2) / 435.6).toFixed(2)} cents`], ['Use', use], ['Model shows', shows]];
parks.forEach((f, i) => { const P = clean(f.P), m2 = Math.abs(sArea(P)) * K * K; commonUse.push({ id: `park${i + 1}`, kind: 'park', poly: LP(P), c: L(cen(P)), title: `Park ${i + 1}`, area: +m2.toFixed(1), rows: rows(m2, 'Park (open space reserved for the residents, OSR)', 'Lawn with trees') }); });
for (const [w, kind, title, use, shows] of [['TEMPLE', 'temple', 'Temple', 'Temple site (OSR)', 'A small temple'], ['SHOP', 'shop', 'Shop', 'Shop site', 'A single-storey shop']]) {
  const f = words.find(x => x.words[0] === w); if (!f) continue; const P = clean(f.P), m2 = Math.abs(sArea(P)) * K * K;
  commonUse.push({ id: kind, kind, poly: LP(P), c: L(cen(P)), title, area: +m2.toFixed(1), rows: rows(m2, use, shows) });
}
const tri = F.faces.find(f => !f.labels.length && !(f.words || []).length);
if (tri) { const P = clean(tri.P), m2 = Math.abs(sArea(P)) * K * K; commonUse.push({ id: 'open1', kind: 'open', poly: LP(P), c: L(cen(P)), title: 'Open space', area: +m2.toFixed(1), rows: rows(m2, 'Open space (not labelled on the drawing)', 'Grass') }); }

/* ---------- surroundings: survey numbers outside the site ---------- */
const surroundings = F.texts.filter(t => /^SF NO/.test(t.s) && !inBoundary([t.cx, t.cy]))
  .map(t => ({ label: 'S.F. ' + t.s.replace(/^SF NO\s*:\s*/, '').replace(/PART/, 'part').trim(), p: L([t.cx, t.cy]) }));

/* ---------- entrance + external main road (north edge, vertices 12 -> 13 -> 14) ---------- */
const r10 = R.find(r => r.id === 'r10');
const top = r10.a[1] > r10.b[1] ? r10.a : r10.b;
function hitNorth(x) { for (let i = 12; i < 14; i++) { const a = B[i], b = B[i + 1]; if ((a[0] - x) * (b[0] - x) <= 0) { const t = (x - a[0]) / (b[0] - a[0]); return [x, a[1] + t * (b[1] - a[1])]; } } return top; }
const entPt = hitNorth(top[0]);
const extW = 12.19, gap = 0.3;                       // road reserve outside the boundary, metres
function offsetOut(a, b, d) { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); return [-dy / l * d, dx / l * d]; } // left normal = north for an eastward edge
const nb = [B[12], B[13], B[14]];
const od = (gap + extW / 2) / K;
const ext = nb.map((p, i) => { const a = nb[Math.max(0, i - 1)], b = nb[Math.min(2, i + 1)], o2 = offsetOut(a, b, od); return [p[0] + o2[0], p[1] + o2[1]]; });
const ex = (a, b, m) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); return [b[0] + dx / l * m / K, b[1] + dy / l * m / K]; };
const extPts = [ex(ext[1], ext[0], 320), ...ext, ex(ext[1], ext[2], 320)];

/* ---------- cameras (relative to the site size) ---------- */
const BL = LP(B);
const xs = BL.map(p => p[0]), zs = BL.map(p => p[1]);
const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2, Rr = Math.hypot(maxX - minX, maxZ - minZ) / 2;
const E = L(entPt);
const temple = commonUse.find(c => c.kind === 'temple'), shop = commonUse.find(c => c.kind === 'shop');
const cu = temple && shop ? [(temple.c[0] + shop.c[0]) / 2, (temple.c[1] + shop.c[1]) / 2] : commonUse[0].c;
const r1 = v => +v.toFixed(1);
const cam = (label, pos, target) => ({ label, pos: pos.map(r1), target: target.map(r1) });
const cameras = {
  aerial: cam('Aerial 3D', [cx - 0.5 * Rr, 0.72 * Rr, cz + 0.92 * Rr], [cx, 0, cz + 10]),
  top: cam('Top plan', [cx, 1.9 * Rr, cz + 0.1], [cx, 0, cz]),
  // a little above the gate (about a two-storey roof), looking gently down the main road
  entrance: cam('Entrance', [E[0] - 12, 28, E[1] - 60], [E[0], 2, E[1] + 40]),
  common: cam('Common use', [cu[0] + 70, 55, cu[1] + 55], [cu[0], 2, cu[1]]),
  // from the north, straight in line with the entrance and centred on it
  north: cam('From north', [E[0], 0.55 * Rr, E[1] - 0.9 * Rr], [E[0], 0, E[1]]),
  side: cam('From east', [maxX + 0.9 * Rr, 0.55 * Rr, cz + 0.1 * Rr], [cx + 20, 0, cz]),
  wide: cam('Neighbourhood', [cx - 1.5 * Rr, 1.25 * Rr, cz + 1.8 * Rr], [cx, 0, cz]),
};

const layout = {
  units: 'm',
  source: 'Traced from the approved layout drawing (CAD PDF), 1 pt = 0.3898 m; plot attributes from the client plot table.',
  boundary: BL,
  entrance: E,
  entranceWidth: +(r10.wft * 0.3048).toFixed(2),
  entranceDir: (() => { const t = L(top), o = L(r10.a[1] > r10.b[1] ? r10.b : r10.a), l = Math.hypot(o[0] - t[0], o[1] - t[1]); return [+((o[0] - t[0]) / l).toFixed(4), +((o[1] - t[1]) / l).toFixed(4)]; })(),
  frontage: [12, 14],
  plots,
  roads: roads.map(({ _a, _b, ...r }) => r),
  extRoads: [{ id: 'main', name: '40 ft Main Road (Chinchuvadi – Udumalai)', w: extW, pts: LP(extPts) }],
  commonUse,
  surroundings,
  cameras,
};
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'layout.json'), JSON.stringify(layout));
const boundaryIdx = ids.map(i => ({ v: i, name: GPS[i].name, ll: GPS[i].ll, local: BL[i] }));
fs.writeFileSync(path.join(W, 'build-report.json'), JSON.stringify({ phiDeg: +(phi / DG).toFixed(3), simScale: +(simScale * K).toFixed(4), resid, corners: boundaryIdx, siteAreaAc: +(Math.abs(sArea(B)) * K * K / 4046.86).toFixed(3), extents: { minX, maxX, minZ, maxZ }, plots: plots.length, commonUse: commonUse.map(c => [c.id, c.area]), surroundings: surroundings.length, ...report }, null, 1));
console.log('plots', plots.length, 'cu', commonUse.length, 'sur', surroundings.length, 'phi', (phi / DG).toFixed(3));
