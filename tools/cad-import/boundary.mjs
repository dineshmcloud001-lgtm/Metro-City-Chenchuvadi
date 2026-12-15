import fs from 'fs';
const [src, out, rArg] = process.argv.slice(2);
const f = JSON.parse(fs.readFileSync(src));
const R = 2, W = 1684 * R, H = 1191 * R, N = W * H;
const L = new Uint8Array(N);
const mark = (x, y) => { const i = Math.round(x * R), j = Math.round(y * R); if (i >= 0 && j >= 0 && i < W && j < H) L[j * W + i] = 1; };
f.adj.forEach((nb, v) => nb.forEach(w => { if (w < v) return; const [x1, y1] = f.verts[v], [x2, y2] = f.verts[w]; const n = Math.ceil(Math.hypot(x2 - x1, y2 - y1) * R * 2) + 1; for (let k = 0; k <= n; k++) mark(x1 + (x2 - x1) * k / n, y1 + (y2 - y1) * k / n); }));
// chamfer distance transform (3-4) from a source mask
function dist(src) { const D = new Float32Array(N); for (let i = 0; i < N; i++) D[i] = src[i] ? 0 : 1e9;
  const a = 1, b = Math.SQRT2;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; let v = D[i];
    if (x > 0) v = Math.min(v, D[i - 1] + a); if (y > 0) { v = Math.min(v, D[i - W] + a); if (x > 0) v = Math.min(v, D[i - W - 1] + b); if (x < W - 1) v = Math.min(v, D[i - W + 1] + b); } D[i] = v; }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; let v = D[i];
    if (x < W - 1) v = Math.min(v, D[i + 1] + a); if (y < H - 1) { v = Math.min(v, D[i + W] + a); if (x < W - 1) v = Math.min(v, D[i + W + 1] + b); if (x > 0) v = Math.min(v, D[i + W - 1] + b); } D[i] = v; }
  return D; }
const r = (+rArg || 18) * R;
const DL = dist(L);
const E = new Uint8Array(N); const st = [0]; E[0] = 1;
while (st.length) { const p = st.pop(), x = p % W, y = (p / W) | 0; for (const q of [x < W - 1 ? p + 1 : -1, x > 0 ? p - 1 : -1, y < H - 1 ? p + W : -1, y > 0 ? p - W : -1]) if (q >= 0 && !E[q] && DL[q] > r) { E[q] = 1; st.push(q); } }
const DE = dist(E);
const S = new Uint8Array(N); let cnt = 0; for (let i = 0; i < N; i++) if (DE[i] > r) { S[i] = 1; cnt++; }
console.log('r', r / R, 'pt; site area pt2', (cnt / R / R).toFixed(0), 'acres', (cnt / R / R * 0.3896 ** 2 / 4046.86).toFixed(2));
// chain boundary edges (inside on the left)
const nextOf = new Map(), K = (x, y) => x * 100000 + y;
const ins = (x, y) => x >= 0 && y >= 0 && x < W && y < H && S[y * W + x];
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (!S[y * W + x]) continue;
  if (!ins(x, y - 1)) nextOf.set(K(x + 1, y), [x, y]);       // top edge: (x+1,y)->(x,y)
  if (!ins(x, y + 1)) nextOf.set(K(x, y + 1), [x + 1, y + 1]); // bottom: (x,y+1)->(x+1,y+1)
  if (!ins(x - 1, y)) nextOf.set(K(x, y), [x, y + 1]);         // left: (x,y)->(x,y+1)
  if (!ins(x + 1, y)) nextOf.set(K(x + 1, y + 1), [x + 1, y]); // right
}
let best = []; const seen = new Set();
for (const [k0] of nextOf) { if (seen.has(k0)) continue; const loop = []; let k = k0, g = 0; while (!seen.has(k) && g++ < 1e7) { seen.add(k); const p = nextOf.get(k); if (!p) break; loop.push(p); k = K(p[0], p[1]); } if (loop.length > best.length) best = loop; }
const dp = (P, eps) => { if (P.length < 3) return P; let mi = 0, md = 0; const a = P[0], b = P[P.length - 1]; const Ln = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9;
  for (let i = 1; i < P.length - 1; i++) { const d = Math.abs((b[0] - a[0]) * (a[1] - P[i][1]) - (a[0] - P[i][0]) * (b[1] - a[1])) / Ln; if (d > md) { md = d; mi = i; } }
  return md > eps ? [...dp(P.slice(0, mi + 1), eps).slice(0, -1), ...dp(P.slice(mi), eps)] : [a, b]; };
const pts = best.map(([x, y]) => [x / R, y / R]);
let far = 0, fd = 0; pts.forEach((p, i) => { const d = Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]); if (d > fd) { fd = d; far = i; } });
let simp = [...dp(pts.slice(0, far + 1), 0.9).slice(0, -1), ...dp([...pts.slice(far), pts[0]], 0.9).slice(0, -1)];
const raw = simp.slice();
simp = simp.map(p => { let bp = null, bd = 2.0; f.verts.forEach((v, i) => { if (!f.adj[i].length) return; const d = Math.hypot(v[0] - p[0], v[1] - p[1]); if (d < bd) { bd = d; bp = v; } }); return bp ? [+bp[0].toFixed(3), +bp[1].toFixed(3)] : [+p[0].toFixed(3), +p[1].toFixed(3)]; });
simp = simp.filter((p, i) => Math.hypot(p[0] - simp[(i - 1 + simp.length) % simp.length][0], p[1] - simp[(i - 1 + simp.length) % simp.length][1]) > 0.05);
let A = 0; simp.forEach((p, i) => { const q = simp[(i + 1) % simp.length]; A += p[0] * q[1] - q[0] * p[1]; });
console.log('loop', best.length, '-> pts', simp.length, 'area pt2', Math.abs(A / 2).toFixed(0), 'acres', (Math.abs(A / 2) * 0.3896 ** 2 / 4046.86).toFixed(3));
console.log(JSON.stringify(simp.map(p => p.map(v => +v.toFixed(1)))));
fs.writeFileSync(out, JSON.stringify(simp));
