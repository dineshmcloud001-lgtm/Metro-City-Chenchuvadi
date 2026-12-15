// Build map.json "ground" grid (layout metres) from sampled Google 3D ground heights.
// usage: node tools/ground/grid.mjs <samples.json from sample.mjs> [grid step m, default 20] [--write]
// Without --write it only prints a summary. Each grid point is the median of the samples within ~25 m.
import fs from 'fs';
import { fileURLToPath } from 'url';
const root = fileURLToPath(new URL('../..', import.meta.url)).replace(/[\\/]$/, '').replace(/\\/g, '/');
const args = process.argv.slice(2).filter(a => a !== '--write'), WRITE = process.argv.includes('--write');
const [hfile, stepArg = '20'] = args;
const step = +stepArg;
globalThis.location = { search: '' }; globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.window = globalThis; globalThis.innerWidth = 1400; globalThis.innerHeight = 900;
globalThis.localStorage = { getItem() { return null; }, setItem() {} };
const mapPath = root + '/public/data/map.json';
const L = JSON.parse(fs.readFileSync(root + '/public/data/layout.json')), M = JSON.parse(fs.readFileSync(mapPath));
const st = await import('file:///' + root + '/src/state.js'); st.S.layout = L; st.S.map = M;
const { fitGeo } = await import('file:///' + root + '/src/map/geo.js');
const geo = fitGeo(M.corners);
const raw = JSON.parse(fs.readFileSync(hfile)).filter(p => Math.abs(p[2]) > 1);   // 0 = the click missed the 3D ground
if (raw.length < 20) { console.error(`Only ${raw.length} usable samples: run sample.mjs again (see README).`); process.exit(1); }
const pts = raw.map(([la, ln, a]) => { const [x, z] = geo.loc(la, ln); return [x, z, a]; });
const inPoly = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
for (const [x, z] of L.boundary) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
x0 = Math.floor(x0 - 10); z0 = Math.floor(z0 - 10); x1 += 10; z1 += 10;
const nx = Math.ceil((x1 - x0) / step) + 1, nz = Math.ceil((z1 - z0) / step) + 1;
const med = a => { const s = [...a].sort((p, q) => p - q); return s[s.length >> 1]; };
const h = [];
let sparse = 0;
for (let j = 0; j < nz; j++) {
  const row = [];
  for (let i = 0; i < nx; i++) {
    const gx = x0 + i * step, gz = z0 + j * step;
    let r = 25, near = [];
    while ((near = pts.filter(p => Math.hypot(p[0] - gx, p[1] - gz) <= r)).length < 3 && r < 200) r *= 1.5;
    if (r > 25) sparse++;
    row.push(near.length ? +med(near.map(p => p[2])).toFixed(2) : +M.groundAltitudeM || 0);
  }
  h.push(row);
}
const ins = pts.filter(p => inPoly(p[0], p[1], L.boundary)).map(p => p[2]).sort((a, b) => a - b);
console.log(`samples ${raw.length} (inside the site ${ins.length}); ground inside: min ${ins[0].toFixed(1)}  median ${ins[ins.length >> 1].toFixed(1)}  max ${ins.at(-1).toFixed(1)} m`);
const flat = h.flat(); console.log(`grid ${nx} x ${nz} @ ${step} m: ${Math.min(...flat).toFixed(1)} .. ${Math.max(...flat).toFixed(1)} m; ${sparse} nodes needed a wider search`);
const GA = +M.groundAltitudeM || 0, above = pts.filter(p => inPoly(p[0], p[1], L.boundary) && p[2] > GA + 0.6 + 0.4).length;
console.log(`with one flat height of ${GA} m, the ground is above the plots at ${above} of ${ins.length} sampled points inside the site`);
if (WRITE) {
  const out = {};
  for (const [k, v] of Object.entries(M)) { out[k] = v; if (k === 'groundAltitudeM') out.ground = { _help: 'Google 3D ground height (m) on a grid in layout metres; the satellite-view model follows it. Re-sample if the GPS corners change (README: Ground height grid).', x0, z0, step, nx, nz, h }; }
  out.groundAltitudeM = +med(ins).toFixed(1);
  fs.writeFileSync(mapPath, JSON.stringify(out, null, 2).replace(/\[\n\s+([\d.,\s-]+?)\n\s+\]/g, (m, inner) => '[' + inner.replace(/\s+/g, ' ').trim() + ']') + '\n');
  console.log('written', mapPath);
}
