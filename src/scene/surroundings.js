// Procedural farmland, groves, houses and survey-number labels around the site (indicative only).
// The real roads, wind turbines … from surroundings.json are drawn by neighbourhood.js; fields keep off those roads.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { S } from '../state.js';
import { root, label, LOW } from './renderer.js';
import { textures } from './textures.js';
import { rng, inPoly, polyDist, V3 } from './util.js';
import { plant } from './trees.js';

export const surroundGroup = new THREE.Group();
surroundGroup.name = 'surroundings';

export function buildSurroundings(site) {
  const L = S.layout, T = textures(), R = rng(23);
  const B = L.boundary, ext = (L.extRoads || []).map(r => r.pts);
  const near = (S.nearby?.roads || []).filter(r => r.pts.some(([x, z]) => Math.hypot(x - site.cx, z - site.cz) < site.radius * 3.6));
  const nearRoad = (x, z, m) => ext.some(p => polyDist(x, z, p, false) < m) || near.some(r => polyDist(x, z, r.pts, false) < m - 10 + r.w / 2 + 3);
  const nearSite = (x, z, m) => inPoly(x, z, B) || polyDist(x, z, B) < m;
  root.add(surroundGroup);

  // ground
  const grass = T.grass.clone(); grass.needsUpdate = true;
  const span = site.radius * 16;
  grass.repeat.set(span / 6, span / 6);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(span, span), new THREE.MeshStandardMaterial({ map: grass, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(site.cx, -0.06, site.cz);
  ground.receiveShadow = true;
  ground.name = 'ground';
  root.add(ground);

  // field patches, merged per crop texture
  const kinds = ['rows', 'plough', 'dry', 'lush', 'grove', 'grove', 'rows', 'dry'];
  const byKind = { rows: [], plough: [], dry: [], lush: [] };
  const groveSpots = [];
  const reach = site.radius * 3.2, treeReach = site.radius + (LOW ? 170 : 300);
  for (let gx = site.cx - reach; gx < site.cx + reach; gx += 44)
    for (let gz = site.cz - reach; gz < site.cz + reach; gz += 34) {
      const w = 34 + R() * 8, d = 24 + R() * 8, x = gx + 22 + (R() - 0.5) * 4, z = gz + 17 + (R() - 0.5) * 4;
      const dc = Math.hypot(x - site.cx, z - site.cz);
      if (dc > reach) continue;
      if (nearSite(x, z, Math.max(w, d) / 2 + 6) || nearRoad(x, z, Math.max(w, d) / 2 + 10)) continue;
      let k = kinds[(R() * kinds.length) | 0];
      if (k === 'grove' && dc > treeReach) k = 'lush';
      const g = new THREE.PlaneGeometry(w, d);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / 14, (uv.getY(i) * d) / 14);
      g.rotateX(-Math.PI / 2);
      g.rotateY((R() - 0.5) * 0.06);
      g.translate(x, -0.02, z);
      (byKind[k === 'grove' ? 'lush' : k]).push(g);
      if (k === 'grove') groveSpots.push([x, z, w, d]);
      else if (dc < treeReach && R() < 0.6) {
        for (let i = 0, n = 2 + ((R() * 3) | 0); i < n; i++) {
          const edgeX = R() < 0.5;
          plant('broad', x + (edgeX ? (R() - 0.5) * w : ((R() < 0.5 ? -1 : 1) * w) / 2), z + (edgeX ? ((R() < 0.5 ? -1 : 1) * d) / 2 : (R() - 0.5) * d), 0.8 + R() * 0.5);
        }
      }
    }
  for (const k in byKind) {
    if (!byKind[k].length) continue;
    const m = new THREE.Mesh(mergeGeometries(byKind[k]), new THREE.MeshStandardMaterial({ map: T[k], roughness: 1 }));
    m.receiveShadow = true;
    surroundGroup.add(m);
  }
  // coconut groves (the Pollachi–Udumalai belt is coconut country)
  groveSpots.forEach(([x, z, w, d]) => {
    for (let a = -w / 2 + 3; a < w / 2 - 2; a += 7.5)
      for (let b = -d / 2 + 3; b < d / 2 - 2; b += 7.5)
        R() < 0.93 && plant('palm', x + a + (R() - 0.5), z + b + (R() - 0.5), 0.85 + R() * 0.35);
  });
  // avenue trees along the public road
  ext.forEach(p => {
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], b = p[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len;
      for (let s = 0; s < len; s += 14 + R() * 10) {
        const side = R() < 0.5 ? -1 : 1, off = 10 + R() * 3, x = a[0] + dx * s - dz * off * side, z = a[1] + dz * s + dx * off * side;
        if (!nearSite(x, z, 6) && Math.hypot(x - site.cx, z - site.cz) < treeReach) plant(R() < 0.6 ? 'broad' : 'palm', x, z, 0.9 + R() * 0.4);
      }
    }
  });

  buildHouses(R, nearSite, nearRoad, site);

  // survey numbers of the neighbouring land: hidden in the wide views (Aerial 3D, Top plan …), shown once zoomed in
  (L.surroundings || []).forEach(s => {
    const p = s.p || (s.poly && s.poly[0]);
    if (!p) return;
    const o = label(s.label, 'nb', V3(p[0], 2, p[1]), site.radius * 2.2);
    o.userData.maxZoom = site.radius;
    surroundGroup.add(o);
  });
}

/* a few village houses along the public road, away from the site (indicative) */
function buildHouses(R, nearSite, nearRoad, site) {
  const ext = (S.layout.extRoads || [])[0];
  if (!ext) return;
  const walls = [], roofs = [], flat = [];
  const p = ext.pts;
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len, ang = Math.atan2(-dz, dx);
    for (let s = 20; s < len; s += 26 + R() * 30) {
      if (R() < 0.35) continue;
      const side = R() < 0.5 ? -1 : 1, off = ext.w / 2 + 9 + R() * 6;
      const x = a[0] + dx * s - dz * off * side, z = a[1] + dz * s + dx * off * side;
      if (nearSite(x, z, 14) || nearRoad(x, z, ext.w / 2 + 4) || Math.hypot(x - site.cx, z - site.cz) > site.radius * 2.4) continue;
      const w = 7 + R() * 5, d = 8 + R() * 5, h = R() < 0.4 ? 6.2 : 3.2;
      const q = new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), ang);
      const box = new THREE.BoxGeometry(w, h, d); box.translate(0, h / 2, 0); box.applyQuaternion(q); box.translate(x, 0, z);
      walls.push(box);
      if (R() < 0.45) {
        const roof = new THREE.ConeGeometry(Math.hypot(w, d) / 2 + 0.4, 2.2, 4, 1); roof.rotateY(Math.PI / 4);
        roof.scale(w / Math.hypot(w, d) * 1.414, 1, d / Math.hypot(w, d) * 1.414);
        roof.translate(0, h + 1.1, 0); roof.applyQuaternion(q); roof.translate(x, 0, z);
        roofs.push(roof.index ? roof.toNonIndexed() : roof);
      } else {
        const par = new THREE.BoxGeometry(w + 0.2, 0.5, d + 0.2); par.translate(0, h + 0.25, 0); par.applyQuaternion(q); par.translate(x, 0, z);
        flat.push(par);
      }
    }
  }
  const add = (gs, mat) => { if (!gs.length) return; const m = new THREE.Mesh(mergeGeometries(gs.map(g => g.index ? g.toNonIndexed() : g)), mat); m.castShadow = m.receiveShadow = true; surroundGroup.add(m); };
  add(walls, new THREE.MeshStandardMaterial({ color: 0xeee6d6, roughness: 0.9 }));
  add(roofs, new THREE.MeshStandardMaterial({ color: 0xb4553a, roughness: 0.85, flatShading: true }));
  add(flat, new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.9 }));
}
