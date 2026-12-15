import fs from 'fs';
const [src, out] = process.argv.slice(2);
const d = JSON.parse(fs.readFileSync(src));
const TOL = 0.25;
// ---- text centres ----
const texts = d.texts.map(t => { const a = t.a * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return { ...t, cx: t.x + c * t.w / 2 - s * t.h * 0.35, cy: t.y + s * t.w / 2 + c * t.h * 0.35 }; });
const inPoly = (x, y, P) => { let r = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) r = !r; } return r; };
// ---- segments, skipping page border and SF NO label boxes ----
const [vx0, vy0, vx1, vy1] = d.view;
const sfT = texts.filter(t => /SF NO/.test(t.s));
let segs = [];
for (const s of d.segs) {
  const xs = s.p.map(p => p[0]), ys = s.p.map(p => p[1]);
  const bw = Math.max(...xs) - Math.min(...xs), bh = Math.max(...ys) - Math.min(...ys);
  if (bw > (vx1 - vx0) * 0.9) continue; // page frame
  const closed = s.p.length === 5 && Math.hypot(s.p[0][0] - s.p[4][0], s.p[0][1] - s.p[4][1]) < 0.01;
  if (closed && bh < 12 && sfT.some(t => inPoly(t.cx, t.cy, s.p))) continue;
  for (let i = 1; i < s.p.length; i++) { const a = s.p[i - 1], b = s.p[i]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-3) segs.push([a, b]); }
}
console.log('segments', segs.length);
// ---- split at intersections / touches ----
const cuts = segs.map(() => [0, 1]);
const bb = segs.map(([a, b]) => [Math.min(a[0], b[0]) - TOL, Math.min(a[1], b[1]) - TOL, Math.max(a[0], b[0]) + TOL, Math.max(a[1], b[1]) + TOL]);
const proj = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2; const tc = Math.max(0, Math.min(1, t)); return { t, d: Math.hypot(a[0] + dx * tc - p[0], a[1] + dy * tc - p[1]), L: Math.sqrt(L2) }; };
for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) {
  const A = bb[i], B = bb[j]; if (A[0] > B[2] || B[0] > A[2] || A[1] > B[3] || B[1] > A[3]) continue;
  const [p, q] = segs[i], [r, s] = segs[j];
  // endpoint touches (T-junctions)
  for (const [e, k, o] of [[r, i, segs[i]], [s, i, segs[i]], [p, j, segs[j]], [q, j, segs[j]]]) { const pr = proj(e, o[0], o[1]); if (pr.d < TOL && pr.t > TOL / pr.L && pr.t < 1 - TOL / pr.L) cuts[k].push(pr.t); }
  // proper crossing
  const d1 = [q[0] - p[0], q[1] - p[1]], d2 = [s[0] - r[0], s[1] - r[1]], den = d1[0] * d2[1] - d1[1] * d2[0];
  if (Math.abs(den) < 1e-9) continue;
  const t = ((r[0] - p[0]) * d2[1] - (r[1] - p[1]) * d2[0]) / den, u = ((r[0] - p[0]) * d1[1] - (r[1] - p[1]) * d1[0]) / den;
  if (t > 1e-6 && t < 1 - 1e-6 && u > 1e-6 && u < 1 - 1e-6) { cuts[i].push(t); cuts[j].push(u); }
}
// ---- vertices (snapped) and edges ----
const verts = [], grid = new Map(), key = (x, y) => Math.round(x / TOL) + ',' + Math.round(y / TOL);
const vid = (x, y) => { const gx = Math.round(x / TOL), gy = Math.round(y / TOL);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = grid.get((gx + a) + ',' + (gy + b)); if (l) for (const k of l) if (Math.hypot(verts[k][0] - x, verts[k][1] - y) < TOL) return k; }
  verts.push([x, y]); const kk = gx + ',' + gy; (grid.get(kk) || grid.set(kk, []).get(kk)).push(verts.length - 1); return verts.length - 1; };
const E = new Set(), edges = [];
segs.forEach(([a, b], i) => { const ts = [...new Set(cuts[i].map(t => +t.toFixed(6)))].sort((x, y) => x - y); let prev = null;
  for (const t of ts) { const v = vid(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t); if (prev !== null && prev !== v) { const k = prev < v ? prev + '-' + v : v + '-' + prev; if (!E.has(k)) { E.add(k); edges.push([prev, v]); } } prev = v; } });
// adjacency + prune dangling
let adj = verts.map(() => new Set()); edges.forEach(([a, b]) => { adj[a].add(b); adj[b].add(a); });
let changed = true; while (changed) { changed = false; adj.forEach((s, v) => { if (s.size === 1) { const [w] = s; adj[w].delete(v); s.clear(); changed = true; } }); }
// ---- face traversal ----
const ang = (a, b) => Math.atan2(verts[b][1] - verts[a][1], verts[b][0] - verts[a][0]);
const sorted = adj.map((s, v) => [...s].sort((x, y) => ang(v, x) - ang(v, y)));
const used = new Set(), faces = [];
for (let u = 0; u < verts.length; u++) for (const v of sorted[u]) {
  if (used.has(u + '>' + v)) continue; const cyc = []; let a = u, b = v, guard = 0;
  while (!used.has(a + '>' + b) && guard++ < 10000) { used.add(a + '>' + b); cyc.push(a); const L = sorted[b], i = L.indexOf(a); const c = L[(i - 1 + L.length) % L.length]; a = b; b = c; }
  const P = cyc.map(k => verts[k]); let A = 0; for (let i = 0; i < P.length; i++) { const [x1, y1] = P[i], [x2, y2] = P[(i + 1) % P.length]; A += x1 * y2 - x2 * y1; }
  faces.push({ P, A: A / 2 });
}
faces.sort((x, y) => Math.abs(y.A) - Math.abs(x.A));
console.log('faces', faces.length, 'largest areas', faces.slice(0, 3).map(f => f.A.toFixed(0)));
// interior faces have positive area (CCW) with this traversal; the outer face is negative
const inner = faces.filter(f => f.A > 0), outer = faces.filter(f => f.A < 0);
console.log('inner', inner.length, 'outer', outer.length, outer.map(f => f.A.toFixed(0)).slice(0, 5));
// ---- label faces ----
const nums = texts.filter(t => /^\d{1,3}$/.test(t.s.trim()) && t.h > 3);
const words = texts.filter(t => /PARK|SHOP|TEMPLE/.test(t.s));
for (const f of inner) { f.labels = nums.filter(t => inPoly(t.cx, t.cy, f.P)).map(t => +t.s); f.words = words.filter(t => inPoly(t.cx, t.cy, f.P)).map(t => t.s.trim()); }
const plotFaces = inner.filter(f => f.labels.length);
const multi = plotFaces.filter(f => f.labels.length > 1), seen = {};
plotFaces.forEach(f => f.labels.forEach(n => seen[n] = (seen[n] || 0) + 1));
const allNums = [...new Set(nums.map(t => +t.s))].sort((a, b) => a - b);
console.log('plot faces', plotFaces.length, 'multi-label', multi.map(f => f.labels.join('/')).join(' '));
console.log('labels found in no face', allNums.filter(n => !seen[n]).join(' '));
console.log('labels in several faces', Object.entries(seen).filter(([n, c]) => c > 1).map(([n]) => n).join(' '));
console.log('word faces', inner.filter(f => f.words.length).map(f => f.words.join('+') + ':' + f.A.toFixed(0)).join(' | '));
fs.writeFileSync(out, JSON.stringify({ verts, adj: adj.map(s => [...s]), faces: inner.map(f => ({ P: f.P, A: f.A, labels: f.labels, words: f.words })), outer: outer.map(f => f.P), texts }));
