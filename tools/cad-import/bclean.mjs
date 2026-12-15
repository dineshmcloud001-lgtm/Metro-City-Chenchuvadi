import fs from 'fs';
const [fsrc, bsrc, out] = process.argv.slice(2);
const f = JSON.parse(fs.readFileSync(fsrc)); let B = JSON.parse(fs.readFileSync(bsrc));
const K = 0.3898;
// remove vertices whose removal changes the outline by < eps (iterative, smallest first)
const triA = (a, b, c) => Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;
const eps = +(process.argv[5] || 2.2); // pt; ~0.85 m
let changed = true;
while (changed) { changed = false; let bi = -1, bv = 1e9;
  for (let i = 0; i < B.length; i++) { const a = B[(i - 1 + B.length) % B.length], b = B[i], c = B[(i + 1) % B.length]; const h = 2 * triA(a, b, c) / (Math.hypot(c[0] - a[0], c[1] - a[1]) || 1e-9); if (h < bv) { bv = h; bi = i; } }
  if (bv < eps) { B.splice(bi, 1); changed = true; } }
let A = 0; B.forEach((p, i) => { const q = B[(i + 1) % B.length]; A += p[0] * q[1] - q[0] * p[1]; });
console.log('pts', B.length, 'acres', (Math.abs(A / 2) * K * K / 4046.86).toFixed(3));
const dims = f.texts.filter(t => /M\s*\)/.test(t.s)).map(t => ({ s: t.s.trim(), x: t.cx, y: t.cy }));
B.forEach((p, i) => { const q = B[(i + 1) % B.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]) * K, mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
  let near = null, nd = 1e9; dims.forEach(d => { const dd = Math.hypot(d.x - mx, d.y - my); if (dd < nd) { nd = dd; near = d; } });
  console.log(String(i).padStart(2), 'len', L.toFixed(1).padStart(6), 'm', nd < 60 ? '  plan: ' + near.s : ''); });
fs.writeFileSync(out, JSON.stringify(B));
