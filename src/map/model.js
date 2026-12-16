// The layout's own 3D model (plots in their current colours, roads, wall, arch, common use, trees inside the
// site) packed as a GLB data URL for Google 3D Maps. Anchored at the layout centre: Google only starts
// loading a model once its anchor is on screen, and the centre is in every opening view (the entrance is not, on phones).
import * as THREE from 'three';
import { S, plot } from '../state.js';
import { root, scene } from '../scene/renderer.js';
import { surroundGroup } from '../scene/surroundings.js';
import { inPoly } from '../scene/util.js';
import { plotColor } from '../data/status.js';
import { ft, fmt1 } from '../data/units.js';
import { canvasTex } from '../scene/textures.js';
import { writeGLB, glbDataURL } from './glb.js';
import { centre } from './shared.js';
import { lift } from './ground.js';

export const origin = () => { const [cx, cz] = centre(); return [cx, 0, cz]; };

let cache = { key: null, url: null };
const selCache = new Map();
const unit = new THREE.BoxGeometry(1, 1, 1);

function edgeBoxes(polys, y, color, w) {
  const ms = [], q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  polys.forEach(P => P.forEach((a, k) => {
    const b = P[(k + 1) % P.length], dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
    if (len < 0.05) return;
    q.setFromAxisAngle(up, -Math.atan2(dz, dx));
    ms.push(new THREE.Matrix4().compose(new THREE.Vector3((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2), q.clone(), new THREE.Vector3(len + w, 0.05, w)));
  }));
  return { mesh: new THREE.Mesh(unit, new THREE.MeshStandardMaterial({ color })), matrices: ms };
}

/** earth-coloured skirt under the boundary so the model meets uneven ground without a visible gap */
function plinth() {
  const B = S.layout.boundary, ms = [], q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  B.forEach((a, k) => {
    const b = B[(k + 1) % B.length], dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
    q.setFromAxisAngle(up, -Math.atan2(dz, dx));
    ms.push(new THREE.Matrix4().compose(new THREE.Vector3((a[0] + b[0]) / 2, -1.45, (a[1] + b[1]) / 2), q.clone(), new THREE.Vector3(len + 0.3, 3, 0.3)));
  });
  return { mesh: new THREE.Mesh(unit, new THREE.MeshStandardMaterial({ color: 0x8c7a5c, roughness: 1 })), matrices: ms };
}

// Plot numbers and side lengths lie a few cm above their plot. Once the model is bent to follow Google's sloping
// ground (ground.js), a big plot face can end up as much as 0.3 m off the bilinear surface its small number follows,
// which hides the number. On the map they are lifted 0.4 m: invisible from above, and clear of the face.
const TEXT_LIFT = new THREE.Matrix4().makeTranslation(0, 0.4, 0);
const raised = o => (o.userData.flatText ? TEXT_LIFT.clone().multiply(o.matrixWorld) : o.matrixWorld);

const modelKey = () => S.mode + '|' + JSON.stringify(S.status);

/* Plot numbers read upright from one side only. On the map they are not part of the main model: they are a small
   model of their own (numbersURL), drawn turned by `turn` quarter turns so they read upright for the way the map
   is facing, and redrawn when the map is turned past the next quarter (map3d.js). */
const isNumbers = o => !!o.geometry?.attributes?.aCenter;   // digit quads (scene/plots.js numberQuads)
function turned(o, turn) {
  const g = o.geometry.clone(), P = g.attributes.position, C = o.geometry.attributes.aCenter;
  const a = (turn * Math.PI) / 2, co = Math.round(Math.cos(a)), si = Math.round(Math.sin(a));
  for (let i = 0; i < P.count; i++) {
    const cx = C.getX(i), cz = C.getY(i), dx = P.getX(i) - cx, dz = P.getZ(i) - cz;
    P.setX(i, cx + dx * co - dz * si); P.setZ(i, cz + dx * si + dz * co);   // a quarter turn clockwise seen from above, per step
  }
  const m = new THREE.Mesh(g, o.material);
  m.userData.flatText = true;
  m.matrixWorld.copy(o.matrixWorld);
  return m;
}
const numCache = new Map();
export function numbersURL(turn = 0) {
  if (numCache.has(turn)) return numCache.get(turn);
  scene.updateMatrixWorld(true);
  const o = root.getObjectByName('plotNumbers');
  if (!o) return null;
  const t = turned(o, turn), url = glbDataURL(writeGLB([{ mesh: t, matrices: [raised(t)] }], origin(), lift));
  numCache.set(turn, url);
  return url;
}

export function modelURL() {
  const key = modelKey();
  if (cache.key === key) return cache.url;
  scene.updateMatrixWorld(true);
  const B = S.layout.boundary, parts = [];
  const visible = o => { for (let a = o; a && a !== scene; a = a.parent) if (!a.visible) return false; return true; };
  const skip = o => { for (let a = o; a && a !== root; a = a.parent) if (a === surroundGroup || a.name === 'selection') return true; return false; };
  const m = new THREE.Matrix4(), c = new THREE.Color(), p = new THREE.Vector3();
  root.traverse(o => {
    if (!o.isMesh || skip(o) || !visible(o) || o.name === 'ground' || isNumbers(o)) return;
    if (o.isInstancedMesh) {
      const ms = [], cs = o.instanceColor ? [] : null;
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m);
        p.setFromMatrixPosition(m).applyMatrix4(o.matrixWorld);
        if (o.userData.trees && !inPoly(p.x, p.z, B)) continue;
        ms.push(o.matrixWorld.clone().multiply(m));
        if (cs) { o.getColorAt(i, c); cs.push(c.clone()); }
      }
      ms.length && parts.push({ mesh: o, matrices: ms, colors: cs });
    } else if (o.geometry.attributes.position.count) {
      parts.push({ mesh: o, matrices: [raised(o)] });
    }
  });
  parts.push(edgeBoxes(S.layout.plots.map(q => q.poly), 0.42, 0xffffff, 0.14));
  parts.push(plinth());
  cache = { key, url: glbDataURL(writeGLB(parts, origin(), lift)) };
  return cache.url;
}

/** The selected plot as its own small model: raised yellow slab, orange edge, side lengths painted on top.
    Anchored at the plot's own centre (selectionOrigin), so Google loads it as soon as the plot is on screen. */
export const selectionOrigin = n => { const P = plot(n); return P ? [P.c[0], 0, P.c[1]] : origin(); };
export function selectionURL(n, turn = 0) {
  const k = n + '|' + plotColor(plot(n)) + '|' + turn;
  if (selCache.has(k)) return selCache.get(k);
  const P = plot(n);
  if (!P) return null;
  scene.updateMatrixWorld(true);
  const sel = root.getObjectByName('selection');
  const parts = [];
  sel && sel.traverse(o => { if (!o.isMesh) return; const t = isNumbers(o) ? turned(o, turn) : o; parts.push({ mesh: t, matrices: [raised(t)] }); });
  parts.push(edgeBoxes([P.poly], 0.8, 0xff7a00, 0.3));
  const sl = sideLengthQuads(P, turn);
  parts.push({ mesh: sl.mesh, matrices: sl.matrices.map(m => TEXT_LIFT.clone().multiply(m)) });
  const url = glbDataURL(writeGLB(parts, selectionOrigin(n), lift));
  selCache.set(k, url);
  return url;
}

function sideLengthQuads(p, turn = 0) {
  // "up" on the screen, in layout x / z: north, turned clockwise by the quarter turns
  const a = (turn * Math.PI) / 2, Ux = Math.round(Math.sin(a)), Uz = -Math.round(Math.cos(a));
  const E = [];
  p.poly.forEach((a, k) => { const b = p.poly[(k + 1) % p.poly.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); L >= 3 && E.push({ a, b, L }); });
  const RW = 280, RH = 72;
  const tex = canvasTex(RW, RH * E.length, x => {
    x.font = 'bold 58px "Segoe UI", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    E.forEach((e, i) => { const t = `${fmt1(ft(e.L))} ft`, cy = i * RH + RH / 2 + 3; x.lineWidth = 10; x.strokeStyle = '#fff'; x.strokeText(t, RW / 2, cy); x.fillStyle = '#7a2e00'; x.fillText(t, RW / 2, cy); });
  });
  tex.userData.rawForMap = true;
  const pos = [], uv = [], idx = [], y = 0.82, [cx, cz] = p.c;
  E.forEach(({ a, b, L }, i) => {
    // text runs along the edge and reads upright for the way the map is facing
    let rx = (b[0] - a[0]) / L, rz = (b[1] - a[1]) / L;
    const d = rz * Ux - rx * Uz;   // its "up" (rz, -rx) against the screen's up
    if (d < -1e-3 || (Math.abs(d) <= 1e-3 && rx * Ux + rz * Uz < 0)) { rx = -rx; rz = -rz; }
    const ux = rz, uz = -rx, hw = Math.min(3.6, L * 0.42), hh = (hw * RH) / RW;
    let mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
    const ix = cx - mx, iz = cz - mz, id = Math.hypot(ix, iz) || 1;
    mx += (ix / id) * (hh + 0.55); mz += (iz / id) * (hh + 0.55);
    const q = pos.length / 3;
    pos.push(mx - rx * hw - ux * hh, y, mz - rz * hw - uz * hh, mx + rx * hw - ux * hh, y, mz + rz * hw - uz * hh, mx + rx * hw + ux * hh, y, mz + rz * hw + uz * hh, mx - rx * hw + ux * hh, y, mz - rz * hw + uz * hh);
    const v1 = 1 - i / E.length, v0 = v1 - 1 / E.length;
    uv.push(0, v0, 1, v0, 1, v1, 0, v1);
    idx.push(q, q + 2, q + 1, q, q + 3, q + 2);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, transparent: true, side: THREE.DoubleSide }));
  mesh.userData.flatText = true;
  mesh.updateMatrixWorld(true);
  return { mesh, matrices: [mesh.matrixWorld] };
}
