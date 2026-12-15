import fs from 'fs';
const [fsrc, bsrc, out] = process.argv.slice(2);
const f = JSON.parse(fs.readFileSync(fsrc)), B = JSON.parse(fs.readFileSync(bsrc));
const K = 0.3898;
const inP = (x, y, P) => { let r = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) r = !r; } return r; };
const bbs = f.faces.map(fc => { const xs = fc.P.map(p => p[0]), ys = fc.P.map(p => p[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; });
const inFace = (x, y) => f.faces.some((fc, i) => { const b = bbs[i]; return x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && inP(x, y, fc.P); });
const isRoad = (x, y) => inP(x, y, B) && !inFace(x, y);
const cast = (x, y, dx, dy, max = 2000) => { let t = 0; while (t < max && isRoad(x + dx * (t + 0.5), y + dy * (t + 0.5))) t += 0.5; return t; };
const labels = f.texts.filter(t => /WIDE ROAD/.test(t.s));
let roads = [];
for (const t of labels) {
  const a = t.a * Math.PI / 180; let dx = Math.cos(a), dy = Math.sin(a); const nx = -dy, ny = dx;
  const wft = +t.s.match(/(\d+)'/)[1];
  // centre the label across the road first
  let c = [t.cx, t.cy]; const l1 = cast(c[0], c[1], nx, ny, 60), l2 = cast(c[0], c[1], -nx, -ny, 60);
  c = [c[0] + nx * (l1 - l2) / 2, c[1] + ny * (l1 - l2) / 2];
  const measuredW = (l1 + l2) * K;
  if (Math.abs(measuredW - wft * 0.3048) > 2) { console.log('skip label on a junction', t.s, t.cx.toFixed(0), t.cy.toFixed(0)); continue; }
  const w0 = (l1 + l2);
  const castW = (sx, sy, ux, uy) => { let t = 0, wideRun = 0, narrowRun = 0, wideStart = 0;
    while (t < 2000 && isRoad(sx + ux * (t + 0.5), sy + uy * (t + 0.5))) { t += 0.5;
      if (t % 2 === 0) { const px = sx + ux * t, py = sy + uy * t, cw = cast(px, py, nx, ny, 50) + cast(px, py, -nx, -ny, 50);
        if (cw < w0 * 0.85) { if (++narrowRun >= 3) return t - 6; } else narrowRun = 0;
        if (cw > w0 * 1.25) { if (!wideRun) wideStart = t; wideRun += 2; if (wideRun > 40) return wideStart; } else wideRun = 0; } }
    return t; };
  const fwd = castW(c[0], c[1], dx, dy), back = castW(c[0], c[1], -dx, -dy);
  const A = [c[0] - dx * back, c[1] - dy * back], Bp = [c[0] + dx * fwd, c[1] + dy * fwd];
  roads.push({ name: wft + ' ft Road', wft, w: +(wft * 0.3048).toFixed(2), measuredW: +measuredW.toFixed(2), a: A, b: Bp, len: +((fwd + back) * K).toFixed(1), ang: t.a });
}
// merge duplicates: same width, parallel, centre lines within 2 pt and overlapping
const merged = [];
for (const r of roads) {
  const m = merged.find(q => q.wft === r.wft && Math.abs(((q.ang - r.ang + 540) % 180)) < 3 || false);
  const same = merged.find(q => { if (q.wft !== r.wft) return false; const dA = Math.abs(((q.ang - r.ang) % 180 + 180) % 180); if (dA > 3 && dA < 177) return false;
    const dx = q.b[0] - q.a[0], dy = q.b[1] - q.a[1], L = Math.hypot(dx, dy); const off = Math.abs((r.a[0] - q.a[0]) * dy - (r.a[1] - q.a[1]) * dx) / L; if (off >= 3) return false;
    const ux = dx / L, uy = dy / L, ta = (r.a[0] - q.a[0]) * ux + (r.a[1] - q.a[1]) * uy, tb = (r.b[0] - q.a[0]) * ux + (r.b[1] - q.a[1]) * uy;
    return Math.max(ta, tb) > -4 && Math.min(ta, tb) < L + 4; });
  if (same) { // extend
    const dx = same.b[0] - same.a[0], dy = same.b[1] - same.a[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
    const ts = [0, L, (r.a[0] - same.a[0]) * ux + (r.a[1] - same.a[1]) * uy, (r.b[0] - same.a[0]) * ux + (r.b[1] - same.a[1]) * uy];
    const t0 = Math.min(...ts), t1 = Math.max(...ts), a0 = same.a.slice(); same.a = [a0[0] + ux * t0, a0[1] + uy * t0]; same.b = [a0[0] + ux * t1, a0[1] + uy * t1]; same.len = +((t1 - t0) * K).toFixed(1); same.n = (same.n || 1) + 1;
  } else merged.push({ ...r });
}
merged.forEach((r, i) => { r.id = 'r' + (i + 1); console.log(r.id, r.name, 'measured w', r.measuredW, 'm (nominal', r.w + ')', 'len', r.len, 'm', 'ang', r.ang, r.n ? 'merged x' + r.n : ''); });
fs.writeFileSync(out, JSON.stringify(merged));
