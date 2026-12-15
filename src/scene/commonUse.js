// Common use sites: parks, temple, shop, open space. Each footprint is tappable (opens its card).
import * as THREE from 'three';
import { S } from '../state.js';
import { root, label } from './renderer.js';
import { textures } from './textures.js';
import { flatPoly, polyWalls, inPoly, polyDist, bbox, rng, inset, V3 } from './util.js';
import { plant } from './trees.js';
import { Y0, Y1 } from './plots.js';

export const pickables = [];

/** main axis of a polygon: angle of its longest edge (radians, about +y) */
function axis(P) {
  let best = 0, ang = 0;
  P.forEach((a, i) => { const b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > best) { best = l; ang = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); } });
  return ang;
}

export function buildCommonUse() {
  const T = textures(), R = rng(31), C = S.project.colors?.commonUse || {};
  const lawn = T.lawn.clone(); lawn.needsUpdate = true;
  // brighter, warmer than the farm grass around the site so parks read at a glance
  const lawnMat = new THREE.MeshStandardMaterial({ map: lawn, roughness: 1, emissive: 0x3d7a12, emissiveIntensity: 0.35 });
  const bandMat = {}, paveMat = new THREE.MeshStandardMaterial({ color: 0xd9cfbf, roughness: 0.95 });
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0x9a9384, roughness: 1 });

  (S.layout.commonUse || []).forEach(cu => {
    const P = cu.poly;
    // coloured kerb band (whole footprint) with the lawn inset 0.6 m on top of it
    const col = C[cu.kind] || '#5fae4f';
    bandMat[col] ||= new THREE.MeshStandardMaterial({ color: col, roughness: 0.9 });
    const top = new THREE.Mesh(flatPoly(P, Y1, 5), bandMat[col]);
    top.receiveShadow = true;
    top.userData.cu = cu.id;
    const lawnTop = new THREE.Mesh(flatPoly(inset(P, 0.6), Y1 + 0.02, 5), cu.kind === 'park' || cu.kind === 'open' ? lawnMat : paveMat);
    lawnTop.receiveShadow = true;
    lawnTop.userData.cu = cu.id;
    root.add(top, lawnTop, new THREE.Mesh(polyWalls(P, Y0, Y1), edgeMat));
    pickables.push(top, lawnTop);

    const c = cu.c || [bbox(P).cx, bbox(P).cz];
    if (cu.kind === 'park' || cu.kind === 'open') {
      // trees on a jittered grid, kept 2 m inside the edge
      const b = bbox(P), step = cu.kind === 'park' ? 8 : 10;
      for (let x = b.x0 + step / 2; x < b.x1; x += step)
        for (let z = b.z0 + step / 2; z < b.z1; z += step) {
          const px = x + (R() - 0.5) * 3, pz = z + (R() - 0.5) * 3;
          if (inPoly(px, pz, P) && polyDist(px, pz, P) > 2.2 && R() < 0.75) plant(R() < 0.75 ? 'broad' : 'bush', px, pz, 0.7 + R() * 0.35);
        }
    } else if (cu.kind === 'temple') root.add(temple(c, axis(P)));
    else if (cu.kind === 'shop') root.add(shop(P, c, axis(P)));

    root.add(label(cu.title, 'ca', V3(c[0], cu.kind === 'temple' ? 12 : 6, c[1]), 420));
  });
}

const box = (w, h, d, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y + h / 2, z); m.castShadow = m.receiveShadow = true; return m; };

/* a small South-Indian style shrine: platform, sanctum, stepped vimana, kalasam */
function temple(c, ang) {
  const g = new THREE.Group(), stone = new THREE.MeshStandardMaterial({ color: 0xf1e6cf, roughness: 0.85 });
  const ochre = new THREE.MeshStandardMaterial({ color: 0xe07b39, roughness: 0.8 }), gold = new THREE.MeshStandardMaterial({ color: 0xd4a52a, roughness: 0.35, metalness: 0.6 });
  g.add(box(7.5, 0.6, 7.5, stone));
  g.add(box(4, 3.2, 4, stone, 0, 0.6));
  g.add(box(4.3, 0.25, 4.3, ochre, 0, 3.8));
  [3.6, 2.8, 2.0].forEach((s, i) => g.add(box(s, 0.9, s, i % 2 ? ochre : stone, 0, 4.05 + i * 0.9)));
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.9, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), stone); dome.position.y = 6.75; dome.castShadow = true; g.add(dome);
  const kal = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.9, 10), gold); kal.position.y = 8.05; g.add(kal);
  g.add(box(1.6, 2.2, 0.3, new THREE.MeshStandardMaterial({ color: 0x6b3a1e }), 0, 0.6, 2.05));     // door
  g.add(box(2.6, 0.3, 2.6, stone, 0, 0.6, 4.6 - 0.9));                                                  // steps / mandapam front
  g.position.set(c[0], Y1, c[1]);
  g.rotation.y = ang;
  return g;
}

/* a single-storey shop with rolling shutters */
function shop(P, c, ang) {
  const b = bbox(P), w = Math.min(10, Math.max(b.w, b.d) * 0.7), d = Math.min(6, Math.min(b.w, b.d) * 0.7);
  const g = new THREE.Group(), wall = new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.9 });
  const sh = textures().shutter.clone(); sh.needsUpdate = true; sh.repeat.set(1, 1);
  g.add(box(w, 3.4, d, wall));
  g.add(box(w + 0.3, 0.3, d + 0.3, new THREE.MeshStandardMaterial({ color: S.project.colors?.accent || '#5a5f6a' }), 0, 3.4));
  const n = Math.max(1, Math.round(w / 3.2));
  for (let i = 0; i < n; i++) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(w / n - 0.5, 2.6), new THREE.MeshStandardMaterial({ map: sh, roughness: 0.6, metalness: 0.3 }));
    s.position.set(-w / 2 + (i + 0.5) * (w / n), 1.4, d / 2 + 0.01);
    g.add(s);
  }
  g.position.set(c[0], Y1, c[1]);
  g.rotation.y = ang;
  return g;
}
