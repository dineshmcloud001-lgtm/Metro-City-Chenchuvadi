import fs from 'fs';
const [fsrc, bsrc, out] = process.argv.slice(2);
const f = JSON.parse(fs.readFileSync(fsrc)); let B = JSON.parse(fs.readFileSync(bsrc));
const K = 0.3898, area = P => { let A = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; A += p[0] * q[1] - q[0] * p[1]; }); return A / 2; };
const sgn = Math.sign(area(B));
let changed = true;
while (changed) { changed = false; let bi = -1, bv = 1e9;
  for (let i = 0; i < B.length; i++) { const a = B[(i - 1 + B.length) % B.length], b = B[i], c = B[(i + 1) % B.length];
    const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.sign(cr) === sgn) continue; // convex: keep
    const h = Math.abs((c[0] - a[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (c[1] - a[1])) / Math.hypot(c[0] - a[0], c[1] - a[1]) * K;
    const e1 = Math.hypot(b[0] - a[0], b[1] - a[1]) * K, e2 = Math.hypot(c[0] - b[0], c[1] - b[1]) * K;
    if (Math.min(e1, e2) > 7) continue;
    if (h < bv) { bv = h; bi = i; } }
  if (bv < 2.0) { B.splice(bi, 1); changed = true; } }
// also drop near-collinear points (< 0.15 m)
B = B.filter((b, i) => { const a = B[(i - 1 + B.length) % B.length], c = B[(i + 1) % B.length]; return Math.abs((c[0] - a[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (c[1] - a[1])) / Math.hypot(c[0] - a[0], c[1] - a[1]) * K > 0.15; });
console.log('pts', B.length, 'acres', (Math.abs(area(B)) * K * K / 4046.86).toFixed(3));
B.forEach((p, i) => { const q = B[(i + 1) % B.length]; process.stdout.write(i + ':' + (Math.hypot(q[0] - p[0], q[1] - p[1]) * K).toFixed(1) + ' '); }); console.log();
fs.writeFileSync(out, JSON.stringify(B));
