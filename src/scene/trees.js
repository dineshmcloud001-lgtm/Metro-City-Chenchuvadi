// Instanced trees: broadleaf, coconut palm and bush. Call plant() for each tree, then flushTrees().
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { root, LOW } from './renderer.js';
import { textures } from './textures.js';
import { rng, V3 } from './util.js';

const R = rng(11);

function tint(g, color, jitter = 0) {
  g = g.index ? g.toNonIndexed() : g;
  const n = g.attributes.position.count, a = new Float32Array(n * 3), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    c.set(color);
    if (jitter) c.offsetHSL((R() - 0.5) * 0.02, 0, (R() - 0.5) * jitter + g.attributes.position.getY(i) * 0.006);
    a.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return g;
}

function blob(r, x, y, z, squash) {
  let g = new THREE.IcosahedronGeometry(r, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 1 + (R() - 0.5) * 0.35;
    p.setXYZ(i, p.getX(i) * k + x, p.getY(i) * k * squash + y, p.getZ(i) * k + z);
  }
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g); g.computeVertexNormals();
  return g;
}

function limb(r0, r1, h, from, dir) {
  const g = new THREE.CylinderGeometry(r1, r0, h, 5, 1);
  g.translate(0, h / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), dir.clone().normalize()));
  g.translate(from.x, from.y, from.z);
  return g;
}

function cards(n, cx, cy, cz, rad, size) {
  const gs = [];
  for (let s = 0; s < n; s++) {
    const d = V3(R() - 0.5, R() * 0.9 - 0.25, R() - 0.5).normalize(), sz = size * (0.8 + R() * 0.5);
    const q = new THREE.PlaneGeometry(sz, sz);
    q.lookAt(d);
    q.translate(cx + d.x * rad * 0.95, cy + d.y * rad * 0.8, cz + d.z * rad * 0.95);
    gs.push(tint(q, new THREE.Color(0xffffff).offsetHSL(0, 0, (R() - 0.5) * 0.25)));
  }
  return gs;
}

function broad(v) {
  const solid = [], leaf = [], h0 = 2.2 + v * 0.5, cr = 2.6 + v * 0.5;
  const lean = V3((R() - 0.5) * 0.25, 1, (R() - 0.5) * 0.25);
  solid.push(tint(limb(0.32, 0.22, h0, V3(0, 0, 0), lean), 0x5b4632, 0.08));
  const top = lean.clone().normalize().multiplyScalar(h0);
  for (let i = 0, k = 3 + (v % 2); i < k; i++) {
    const a = (i / k) * Math.PI * 2 + R();
    solid.push(tint(limb(0.2, 0.08, cr * 0.9, top, V3(Math.cos(a) * 0.9, 1, Math.sin(a) * 0.9)), 0x5e4834, 0.08));
  }
  const hc = h0 + cr * 0.85, cols = [0x3e6a2a, 0x47752f, 0x365f25, 0x4f7d33];
  for (let i = 0, k = 6 + v; i < k; i++) {
    const a = R() * Math.PI * 2, d = R() * cr * 0.75, x = Math.cos(a) * d, z = Math.sin(a) * d;
    const y = hc + (R() - 0.4) * cr * 0.6, r = cr * (0.45 + R() * 0.3);
    solid.push(tint(blob(r * 0.85, x, y, z, 0.8), new THREE.Color(cols[i % 4]).multiplyScalar(0.75), 0.12));
    leaf.push(...cards(LOW ? 3 : 6, x, y, z, r, 1.6));
  }
  return { solid: mergeGeometries(solid), cards: mergeGeometries(leaf) };
}

function palm(v) {
  const h = 9 + v * 2.2, bend = 0.6 + R() * 1.4, dir = R() * Math.PI * 2;
  const t = new THREE.CylinderGeometry(0.17, 0.26, h, 6, 8, true);
  t.translate(0, h / 2, 0);
  const p = t.attributes.position, off = y => bend * (y / h) ** 1.6;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), o = off(y); p.setXYZ(i, p.getX(i) + Math.cos(dir) * o, y, p.getZ(i) + Math.sin(dir) * o); }
  t.computeVertexNormals();
  const solid = [tint(t, 0x8a7a62, 0.1)];
  const crown = V3(Math.cos(dir) * off(h), h, Math.sin(dir) * off(h));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.28, n = new THREE.SphereGeometry(0.2, 6, 5);
    n.translate(crown.x + Math.cos(a) * 0.3, h - 0.35 - R() * 0.2, crown.z + Math.sin(a) * 0.3);
    solid.push(tint(n, i % 2 ? 0x7a8a3a : 0x8f7a3a));
  }
  const fr = [];
  for (let i = 0, k = 11; i < k; i++) {
    const a = (i / k) * Math.PI * 2 + R() * 0.3, lift = i % 3 === 0 ? 0.75 : i % 3 === 1 ? 0.3 : -0.05;
    const len = 4 + R() * 1.2, droop = 0.12 + R() * 0.08;
    const g = new THREE.PlaneGeometry(1, 1, 7, 2), P = g.attributes.position, U = g.attributes.uv;
    for (let j = 0; j < P.count; j++) {
      const s = P.getX(j) + 0.5, w = P.getY(j), m = s * len, wd = 1.25 * Math.sin(Math.PI * Math.min(1, s * 1.05)) ** 0.6;
      const hx = m * Math.cos(lift), hy = m * Math.sin(lift) - droop * m * m - Math.abs(w) * wd * 0.25, side = w * wd;
      P.setXYZ(j, crown.x + Math.cos(a) * hx - Math.sin(a) * side, crown.y + hy, crown.z + Math.sin(a) * hx + Math.cos(a) * side);
      U.setXY(j, s, w + 0.5);
    }
    g.computeVertexNormals();
    fr.push(tint(g, new THREE.Color(0xffffff).offsetHSL(0, 0, (R() - 0.5) * 0.2)));
  }
  return { solid: mergeGeometries(solid), cards: mergeGeometries(fr) };
}

function bush(v) {
  const solid = [], leaf = [];
  for (let i = 0, k = 2 + v; i < k; i++) {
    const x = (R() - 0.5) * 1.6, z = (R() - 0.5) * 1.6, r = 0.7 + R() * 0.5, y = r * 0.6;
    solid.push(tint(blob(r * 0.85, x, y, z, 0.75), new THREE.Color(0x40662a).multiplyScalar(0.8), 0.15));
    leaf.push(...cards(LOW ? 3 : 5, x, y, z, r, 1.1));
  }
  return { solid: mergeGeometries(solid), cards: mergeGeometries(leaf) };
}

let kinds = null;
const spots = { broad: [[], [], []], palm: [[], [], []], bush: [[], [], []] };

/** Queue a tree. kind: broad | palm | bush; s: scale. */
export function plant(kind, x, z, s = 1) {
  spots[kind][(R() * 3) | 0].push([x, z, s, R() * Math.PI * 2]);
}

export function flushTrees(group = root) {
  if (!kinds) kinds = { broad: [0, 1, 2].map(broad), palm: [0, 1, 2].map(palm), bush: [0, 1, 2].map(bush) };
  const T = textures();
  const solidMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ map: T.leaf, alphaTest: 0.45, side: THREE.DoubleSide, vertexColors: true, roughness: 0.9 });
  const frondMat = new THREE.MeshStandardMaterial({ map: T.frond, alphaTest: 0.4, side: THREE.DoubleSide, vertexColors: true, roughness: 0.9 });
  const depth = map => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.45, side: THREE.DoubleSide });
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(), up = V3(0, 1, 0);
  let total = 0;
  for (const k of ['broad', 'palm', 'bush']) kinds[k].forEach((geo, v) => {
    const list = spots[k][v];
    if (!list.length) return;
    const a = new THREE.InstancedMesh(geo.solid, solidMat, list.length);
    const b = new THREE.InstancedMesh(geo.cards, k === 'palm' ? frondMat : leafMat, list.length);
    b.customDepthMaterial = depth(k === 'palm' ? T.frond : T.leaf);
    list.forEach(([x, z, s, r], i) => {
      q.setFromAxisAngle(up, r);
      m.compose(V3(x, 0, z), q, V3(s, s * (0.9 + R() * 0.2), s));
      a.setMatrixAt(i, m); b.setMatrixAt(i, m);
      c.setHSL(0.22 + (R() - 0.5) * 0.05, 0.25 + R() * 0.2, 0.5 + R() * 0.12);
      b.setColorAt(i, c.multiplyScalar(1.6));
    });
    [a, b].forEach(o => { o.castShadow = true; o.receiveShadow = true; o.userData.trees = true; group.add(o); });
    total += list.length;
    spots[k][v] = [];
  });
  return total;
}
