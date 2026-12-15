// Road surfaces: the whole site is an asphalt slab (plots sit on top), plus centre lines,
// the public road outside, the approach, and street lights.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { S } from '../state.js';
import { root } from './renderer.js';
import { textures } from './textures.js';
import { flatPoly, polyWalls, inPoly } from './util.js';
import { Y0 } from './plots.js';

function ribbon(pts, w, y, uvScale = 0) {
  // flat strip of width w along a polyline (mitred corners)
  const pos = [], uv = [], idx = [];
  let u = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let dx = b[0] - a[0], dz = b[1] - a[1];
    const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    let nx = -dz, nz = dx;
    if (i > 0 && i < pts.length - 1) {
      // mitre
      const p0 = pts[i - 1], p1 = pts[i], p2 = pts[i + 1];
      const d1 = norm(p1[0] - p0[0], p1[1] - p0[1]), d2 = norm(p2[0] - p1[0], p2[1] - p1[1]);
      const m = norm(-(d1[1] + d2[1]), d1[0] + d2[0]);
      const cos = Math.max(0.3, m[0] * -d1[1] + m[1] * d1[0]);
      nx = m[0] / cos; nz = m[1] / cos;
    }
    if (i > 0) u += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const [x, z] = pts[i];
    pos.push(x + nx * w / 2, y, z + nz * w / 2, x - nx * w / 2, y, z - nz * w / 2);
    uv.push(0, uvScale ? u / uvScale : 0, 1, uvScale ? u / uvScale : 0);
    if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(fixWinding(pos, idx));
  g.computeVertexNormals();
  return g;
}
const norm = (x, z) => { const l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
function fixWinding(pos, idx) {
  // make every triangle face up
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]];
    const ax = pos[a * 3], az = pos[a * 3 + 2], bx = pos[b * 3], bz = pos[b * 3 + 2], cx = pos[c * 3], cz = pos[c * 3 + 2];
    const ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    if (ny < 0) { idx[t + 1] = c; idx[t + 2] = b; }
  }
  return idx;
}

/** dashed line quads along a polyline */
function dashes(pts, y, w = 0.15, dash = 3, gap = 3) {
  const gs = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
    for (let s = gap; s + dash < L - gap; s += dash + gap)
      gs.push(ribbon([[a[0] + dx * s, a[1] + dz * s], [a[0] + dx * (s + dash), a[1] + dz * (s + dash)]], w, y));
  }
  return gs.length ? mergeGeometries(gs) : null;
}

export function buildRoads() {
  const L = S.layout, T = textures();
  const asphalt = T.asphalt.clone(); asphalt.needsUpdate = true; asphalt.repeat.set(1, 1);

  // the site slab: asphalt top + earth-coloured edge
  const slab = new THREE.Mesh(flatPoly(L.boundary, Y0, 6), new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.95 }));
  slab.receiveShadow = true;
  slab.name = 'roads';
  root.add(slab);
  const edge = new THREE.Mesh(polyWalls(L.boundary, -0.05, Y0), new THREE.MeshStandardMaterial({ color: 0x6e6a62, roughness: 1 }));
  root.add(edge);

  // centre lines on internal roads (only roads wide enough for two lanes)
  const white = new THREE.MeshBasicMaterial({ color: 0xf2f2f2, transparent: true, opacity: 0.75 });
  const dl = (L.roads || []).filter(r => r.w >= 7).map(r => dashes(r.pts, Y0 + 0.01)).filter(Boolean);
  if (dl.length) { const m = new THREE.Mesh(mergeGeometries(dl), white); m.renderOrder = 1; root.add(m); }

  // public road(s) outside the site
  (L.extRoads || []).forEach(r => {
    const shoulder = new THREE.Mesh(ribbon(r.pts, r.w + 3, 0.02), new THREE.MeshStandardMaterial({ map: T.mud, roughness: 1 }));
    shoulder.receiveShadow = true; root.add(shoulder);
    const tar = new THREE.Mesh(ribbon(r.pts, Math.min(r.w, 9), 0.05, 6), new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.95 }));
    tar.receiveShadow = true; root.add(tar);
    const d = dashes(r.pts, 0.06, 0.15, 4, 5);
    d && root.add(new THREE.Mesh(d, white));
  });

  buildStreetLights();
}

/* ---- street lights along the internal roads (instanced) ---- */
function buildStreetLights() {
  const L = S.layout, spots = [];
  (L.roads || []).forEach((r, ri) => {
    for (let i = 1; i < r.pts.length; i++) {
      const a = r.pts[i - 1], b = r.pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len;
      let side = ri % 2 ? 1 : -1;
      for (let s = 12; s < len - 8; s += 32) {
        const off = r.w / 2 - 0.35;
        const x = a[0] + dx * s - dz * off * side, z = a[1] + dz * s + dx * off * side;
        if (inPoly(x, z, L.boundary)) spots.push({ x, z, ang: Math.atan2(dz * side, -dx * side) });   // local +z (the arm) points to the road centre
        side = -side;
      }
    }
  });
  if (!spots.length) return;
  const pole = new THREE.CylinderGeometry(0.06, 0.1, 7, 6); pole.translate(0, 3.5 + Y0, 0);
  const arm = new THREE.BoxGeometry(0.08, 0.08, 1.6); arm.translate(0, 6.9 + Y0, 0.75);
  const lamp = new THREE.BoxGeometry(0.28, 0.12, 0.55); lamp.translate(0, 6.85 + Y0, 1.45);
  const metal = new THREE.MeshStandardMaterial({ color: 0x9aa3ab, roughness: 0.5, metalness: 0.4 });
  const glow = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xfff0c0, emissiveIntensity: 0.4 });
  const body = new THREE.InstancedMesh(mergeGeometries([pole, arm]), metal, spots.length);
  const head = new THREE.InstancedMesh(lamp, glow, spots.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  spots.forEach((s, i) => {
    q.setFromAxisAngle(up, s.ang);
    m.compose(new THREE.Vector3(s.x, 0, s.z), q, one);
    body.setMatrixAt(i, m); head.setMatrixAt(i, m);
  });
  body.castShadow = true;
  body.name = 'streetLights';
  root.add(body, head);
}

export { ribbon, dashes };
