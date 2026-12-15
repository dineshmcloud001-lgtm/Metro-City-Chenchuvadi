// Entrance arch (colours and sign from project.json) and the compound wall.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { S } from '../state.js';
import { root, label } from './renderer.js';
import { textures, textTex } from './textures.js';
import { V3, polyArea } from './util.js';
import { Y0 } from './plots.js';

/** brand colour from project.json; neutral grey if none is set */
const acc = () => S.project.colors?.accent || '#5a5f6a';

export function buildEntrance() {
  const L = S.layout;
  if (!L.entrance) return;
  buildWall();
  const A = S.project.scene?.arch || {};
  // The whole arch stands inside the road: the plots on either side run right up to the road edge,
  // so nothing may reach past the edge (O = outer face of each pillar, 0.2 m in from the edge).
  const w = L.entranceWidth || 10, O = w / 2 - 0.2;
  const pw = Math.min(3.8, Math.max(1.8, w * 0.2)), k = pw / 3.8;   // swept pillar width; k scales its shape
  const e = O - pw;                                                  // inner face of the swept pillar
  const bx = -(O - 0.5);                                             // centre of the 1 m brick column
  const g = new THREE.Group();
  const mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 });
  const maroon = mat(A.pillarLeft || acc()), yellow = mat(A.beam || '#f6b80d');

  // left pillar (as seen arriving): a tall swept slab
  const s = new THREE.Shape();
  s.moveTo(e, 0); s.lineTo(e + 3.8 * k, 0); s.lineTo(e + 3.8 * k, 1.6);
  s.quadraticCurveTo(e + 3.4 * k, 5.6, e + 1.1 * k, 7.0);
  s.lineTo(e + 0.3 * k, 6.8); s.quadraticCurveTo(e, 6.4, e, 5.8); s.lineTo(e, 0);
  const pg = new THREE.ExtrudeGeometry(s, { depth: 0.9, bevelEnabled: false, curveSegments: 16 });
  pg.translate(0, 0, -0.45);
  const pillar = new THREE.Mesh(pg, maroon);
  g.add(pillar);
  // three discs on both faces
  const rk = Math.max(k, 0.7);
  [[2.2, 2.6, 0.5], [1.9, 3.9, 0.45], [1.45, 5.1, 0.4]].forEach(([x, y, r]) => {
    r *= rk;
    for (const side of [-1, 1]) {
      const d = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.1, 24), A.discs ? mat(A.discs) : yellow);
      d.rotation.x = Math.PI / 2; d.position.set(e + x * k, y, side * 0.5); g.add(d);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.06, 6, 24), yellow);
      ring.position.set(e + x * k, y, side * 0.56); g.add(ring);
    }
  });
  // right pillar: brick column with a cap
  const brick = textures().brick.clone(); brick.needsUpdate = true; brick.repeat.set(1, 6);
  const rp = new THREE.Mesh(new THREE.BoxGeometry(1.0, 6.0, 1.0), new THREE.MeshStandardMaterial({ color: A.pillarRight || acc(), map: brick, roughness: 0.8 }));
  rp.position.set(bx, 3.0, 0); g.add(rp);
  // curved beam from the swept pillar to the brick column
  const mid = (e + bx) / 2;
  const curve = new THREE.CatmullRomCurve3([V3(e + 0.7 * k, 6.55, 0), V3(e - 1.5, 6.85, 0), V3(mid, 6.6, 0), V3(bx, 6.05, 0)]);
  const beam = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.42, 10, false), yellow);
  g.add(beam);
  // name board hanging under the beam, centred in the opening
  const bw = Math.min((e - bx - 0.5) * 0.9, 9), bh = 1.35;
  const tex = textTex([A.sign || S.project.name.toUpperCase(), A.subSign || ''], { w: 1024, h: 160, bg: A.beam || '#f6b80d', fg: A.signText || acc(), font: 'bold 92px "Segoe UI", Arial, sans-serif', sub: 'bold 30px "Segoe UI", Arial, sans-serif' });
  const boardMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.12), [maroon, maroon, maroon, maroon, boardMat, boardMat]);
  board.position.set((e + bx + 0.5) / 2, 5.55, 0); g.add(board);   // box UVs make the text read correctly from both sides

  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const [dx, dz] = L.entranceDir || [0, 1];
  g.rotation.y = Math.atan2(dx, dz);
  g.position.set(L.entrance[0], Y0, L.entrance[1]);
  root.add(g);
  root.add(label('Entrance', 'dir', V3(L.entrance[0] - dx * 6, 9, L.entrance[1] - dz * 6), 900));
}

/* Openings in one boundary edge: wherever a layout road ends on it, a gap the road's width
   (measured across the road, so a road meeting the edge at a slant gets a longer gap). */
function roadGaps(a, b, len, dx, dz) {
  const gaps = [];
  for (const r of S.layout.roads || []) {
    const P = r.pts;
    for (const [end, next] of [[P[0], P[1]], [P[P.length - 1], P[P.length - 2]]]) {
      const ex = end[0] - a[0], ez = end[1] - a[1];
      const s = ex * dx + ez * dz, off = Math.abs(ex * dz - ez * dx);
      if (off > 1.5 || s < -r.w || s > len + r.w) continue;          // this road does not end on this edge
      const rl = Math.hypot(next[0] - end[0], next[1] - end[1]) || 1;
      const sin = Math.abs(((next[0] - end[0]) * dz - (next[1] - end[1]) * dx) / rl);
      const half = r.w / 2 / Math.max(sin, 0.3);
      gaps.push([s - half, s + half]);
    }
  }
  return gaps.sort((p, q) => p[0] - q[0]);
}

/* compound wall along every boundary edge. On the public-road frontage (layout.frontage: boundary
   edges f0..f1) it opens where a road meets the public road: the main entrance under the arch and
   any other road out. Roads that stop at the boundary elsewhere stay walled off. */
function buildWall() {
  const L = S.layout, B = L.boundary, W = S.project.scene?.wall || {};
  const [f0, f1] = L.frontage || [-1, -1];
  const front = i => f0 >= 0 && (f0 <= f1 ? i >= f0 && i < f1 : i >= f0 || i < f1);
  const sign = polyArea(B) > 0 ? 1 : -1;
  const body = [], cap = [], posts = [];
  const H = 1.5, T = 0.23, inset = 0.2;
  // one straight run of wall from s0 to s1 along edge a→b
  const run = (a, dx, dz, nx, nz, s0, s1) => {
    const len = s1 - s0;
    if (len < 0.3) return;
    const sm = (s0 + s1) / 2, mx = a[0] + dx * sm + nx, mz = a[1] + dz * sm + nz, ang = Math.atan2(-dz, dx);
    const q = new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), ang);
    const bg = new THREE.BoxGeometry(len + T, H, T); bg.translate(0, Y0 + H / 2, 0); bg.applyQuaternion(q); bg.translate(mx, 0, mz); body.push(bg);
    const cg = new THREE.BoxGeometry(len + 0.32, 0.09, 0.32); cg.translate(0, Y0 + H + 0.045, 0); cg.applyQuaternion(q); cg.translate(mx, 0, mz); cap.push(cg);
    for (let s = s0; s <= s1 + 0.01; s += 3) posts.push([a[0] + dx * s + nx, a[1] + dz * s + nz]);
    posts.push([a[0] + dx * s1 + nx, a[1] + dz * s1 + nz]);               // a post at every opening's edge
  };
  for (let i = 0; i < B.length; i++) {
    const a = B[i], b = B[(i + 1) % B.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.5) continue;
    const dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len, nx = -dz * sign * inset, nz = dx * sign * inset;
    let s = 0;
    for (const [g0, g1] of front(i) ? roadGaps(a, b, len, dx, dz) : []) {
      run(a, dx, dz, nx, nz, s, Math.min(g0, len));
      s = Math.max(s, g1);
    }
    run(a, dx, dz, nx, nz, s, len);
  }
  if (!body.length) return;
  const m1 = new THREE.Mesh(mergeGeometries(body), new THREE.MeshStandardMaterial({ color: W.body || '#efe6d2', roughness: 0.9 }));
  const m2 = new THREE.Mesh(mergeGeometries(cap), new THREE.MeshStandardMaterial({ color: W.coping || '#f6b80d', roughness: 0.7 }));
  const pg = new THREE.BoxGeometry(0.36, H + 0.25, 0.36); pg.translate(0, Y0 + (H + 0.25) / 2, 0);
  const m3 = new THREE.InstancedMesh(pg, new THREE.MeshStandardMaterial({ color: W.caps || acc(), roughness: 0.8 }), posts.length);
  const m = new THREE.Matrix4();
  posts.forEach(([x, z], i) => { m.makeTranslation(x, 0, z); m3.setMatrixAt(i, m); });
  [m1, m2, m3].forEach(o => { o.castShadow = true; o.receiveShadow = true; root.add(o); });
}
