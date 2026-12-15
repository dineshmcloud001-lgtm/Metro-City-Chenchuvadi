// Real neighbourhood for the 3D view, from OpenStreetMap (© OpenStreetMap contributors, ODbL).
// Downloads wind turbines, roads, railway, power lines, water and village names around the site,
// converts them to layout metres with the GPS corners in map.json, and writes public/data/surroundings.json.
//
// usage: node tools/surroundings/osm.mjs [--cached]
//   --cached  re-use tools/surroundings/osm-cache.json (no download), e.g. after changing the conversion
// Needs the GPS corners in public/data/map.json. Re-run if they change.
import fs from 'fs';
import { fileURLToPath } from 'url';

const root = fileURLToPath(new URL('../..', import.meta.url)).replace(/[\\/]$/, '').replace(/\\/g, '/');
const CACHE = root + '/tools/surroundings/osm-cache.json', OUT = root + '/public/data/surroundings.json';
const REACH = 2400;            // metres from the site centre; the 3D world (ground, sky) ends at ~2.5 km
const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

// ---- georeference (the app's own code, so the tool and the site agree exactly)
globalThis.location = { search: '' }; globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.window = globalThis; globalThis.innerWidth = 1400; globalThis.innerHeight = 900;
globalThis.localStorage = { getItem() { return null; }, setItem() {} };
const L = JSON.parse(fs.readFileSync(root + '/public/data/layout.json')), M = JSON.parse(fs.readFileSync(root + '/public/data/map.json'));
const st = await import('file:///' + root + '/src/state.js'); st.S.layout = L; st.S.map = M;
const { fitGeo } = await import('file:///' + root + '/src/map/geo.js');
const geo = fitGeo(M.corners || {});
if (!geo) { console.error('map.json has no GPS corners yet: add them first (README: GPS corners).'); process.exit(1); }
let bx0 = 1e9, bz0 = 1e9, bx1 = -1e9, bz1 = -1e9;
for (const [x, z] of L.boundary) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); bz0 = Math.min(bz0, z); bz1 = Math.max(bz1, z); }
const cx = (bx0 + bx1) / 2, cz = (bz0 + bz1) / 2, C = geo.ll(cx, cz);
const around = r => `(around:${r},${C.lat.toFixed(6)},${C.lng.toFixed(6)})`;

// ---- download, one small query per kind (the public servers refuse big ones)
const QUERIES = {
  turbines: `node["power"="generator"]["generator:source"="wind"]${around(REACH + 100)};`,
  roads: `way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|service|track)(_link)?$"]${around(REACH)};`,
  rail: `way["railway"~"^(rail|narrow_gauge)$"]${around(REACH)};`,
  power: `way["power"="line"]${around(REACH)};`,
  water: `way["natural"="water"]${around(REACH)};way["waterway"~"^(river|stream|canal|drain)$"]${around(REACH)};way["landuse"="reservoir"]${around(REACH)};`,
  places: `node["place"~"^(town|village|hamlet|suburb)$"]${around(REACH + 600)};node["amenity"~"^(school|college|hospital|fuel|place_of_worship|bank)$"]${around(REACH)};`,
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function overpass(body) {
  const data = `[out:json][timeout:90];(${body});out geom;`;
  for (let attempt = 0; attempt < 9; attempt++) {
    const url = ENDPOINTS[attempt % ENDPOINTS.length];
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'site-map-surroundings/1.0' }, body: 'data=' + encodeURIComponent(data), signal: AbortSignal.timeout(120000) });
      const t = await r.text();
      if (r.ok && t.trimStart().startsWith('{')) return JSON.parse(t).elements;
      console.log(`  busy (${r.status}) at ${new URL(url).host}, retrying`);
    } catch (e) { console.log(`  ${e.name} at ${new URL(url).host}, retrying`); }
    await sleep(5000 * (1 + attempt));
  }
  return null;
}

let raw = fs.existsSync(CACHE) ? JSON.parse(fs.readFileSync(CACHE)) : {};
if (!process.argv.includes('--cached')) {
  for (const [k, q] of Object.entries(QUERIES)) {
    console.log('downloading', k);
    const els = await overpass(q);
    if (els) raw[k] = els; else console.log(`  ${k}: servers busy, ${raw[k] ? 'keeping the cached copy' : 'left out'} (run again later)`);
  }
  raw._fetched = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(CACHE, JSON.stringify(raw));
}

// ---- convert
const r1 = v => Math.round(v * 10) / 10;
const xz = (lat, lon) => { const [x, z] = geo.loc(lat, lon); return [r1(x), r1(z)]; };
const far = ([x, z]) => Math.hypot(x - cx, z - cz) > REACH;
const inPoly = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
const segD = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2)); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz); };
const lineD = (p, P) => { let d = 1e9; for (let i = 1; i < P.length; i++) d = Math.min(d, segD(p, P[i - 1], P[i])); return d; };
const inSite = ([x, z]) => inPoly(x, z, L.boundary) || lineD([x, z], [...L.boundary, L.boundary[0]]) < 3;
const ext = (L.extRoads || []).map(r => r.pts);

/** polylines of a way, cut where it leaves the reach or enters the site */
function pieces(geom, drop = far) {
  const out = []; let cur = [];
  for (const g of geom || []) {
    const p = xz(g.lat, g.lon);
    if (drop(p)) { cur.length > 1 && out.push(cur); cur = []; continue; }
    cur.push(p);
  }
  cur.length > 1 && out.push(cur);
  return out;
}
const els = k => raw[k] || [];

const turbines = els('turbines').map(e => xz(e.lat, e.lon)).filter(p => !far(p) && !inSite(p));

const W = { motorway: 14, trunk: 10, primary: 9, secondary: 8, tertiary: 7, unclassified: 5.5, residential: 4.5, service: 3.5, track: 3 };
const roads = [];
for (const e of els('roads')) {
  const t = e.tags || {}, k = t.highway.replace('_link', '');
  for (const pts of pieces(e.geometry, p => far(p) || inSite(p))) {
    // the public road in front of the site is already drawn from layout.json (extRoads)
    if (ext.length && pts.filter(p => ext.some(E => lineD(p, E) < 15)).length > pts.length * 0.6) continue;
    const name = t.ref && t.name ? `${t.ref.replace(/^NH(\d)/, 'NH $1')} · ${t.name}` : t.ref?.replace(/^NH(\d)/, 'NH $1') || t.name || '';
    roads.push({ k, w: W[k] || 4, ...(name ? { name } : {}), pts });
  }
}
const rail = els('rail').flatMap(e => pieces(e.geometry).map(pts => ({ ...(e.tags?.name ? { name: e.tags.name.replace(/\s*-\s*/g, ' – ') } : {}), pts })));
const power = els('power').flatMap(e => { const kv = Math.round((+String(e.tags?.voltage || '').split(';')[0] || 0) / 1000); return pieces(e.geometry).map(pts => ({ kv, pts })); });
const water = [];
for (const e of els('water')) {
  const t = e.tags || {}, area = t.natural === 'water' || t.landuse === 'reservoir';
  for (const pts of pieces(e.geometry)) water.push(area ? { area: 1, pts } : { k: t.waterway, pts });
}
const KIND = { school: 'School', college: 'College', hospital: 'Hospital', fuel: 'Fuel station', place_of_worship: 'Temple', bank: 'Bank' };
const places = els('places').map(e => {
  const t = e.tags || {}, p = xz(e.lat, e.lon), name = t['name:en'] || t.name || '';
  if (t.place) return { t: name, k: 'village', p };
  return { t: name ? name.replace(/,.*$/, '') : KIND[t.amenity], k: t.amenity, p };
}).filter(o => o.t && Math.hypot(o.p[0] - cx, o.p[1] - cz) < (o.k === 'village' ? REACH + 600 : REACH) && !inSite(o.p));

const out = {
  _help: 'Real surroundings for the 3D view, from OpenStreetMap (© OpenStreetMap contributors, ODbL). Layout metres. Made by tools/surroundings/osm.mjs; re-run it if the GPS corners change. Delete this file to fall back to the generic countryside.',
  source: '© OpenStreetMap contributors',
  fetched: raw._fetched || '',
  centre: [r1(cx), r1(cz)], reach: REACH,
  turbines, roads, rail, power, water, places,
};
const json = JSON.stringify(out, null, 1)
  .replace(/\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]/g, '[$1,$2]')                       // points on one line
  .replace(/\[\s+((?:\[-?[\d.]+,-?[\d.]+\],?\s*)+)\]/g, (m, s) => '[' + s.replace(/\s+/g, '') + ']'); // point lists on one line
fs.writeFileSync(OUT, json + '\n');
const len = a => a.reduce((s, P) => s + P.slice(1).reduce((t, p, i) => t + Math.hypot(p[0] - P[i][0], p[1] - P[i][1]), 0), 0);
console.log(`written ${OUT.replace(root + '/', '')} (${(json.length / 1024).toFixed(0)} KB, data from ${out.fetched}):`);
console.log(`  ${turbines.length} wind turbines, ${roads.length} road pieces (${(len(roads.map(r => r.pts)) / 1000).toFixed(1)} km), ${(len(rail.map(r => r.pts)) / 1000).toFixed(1)} km railway, ${power.length} power lines, ${water.length} water, ${places.length} places`);
