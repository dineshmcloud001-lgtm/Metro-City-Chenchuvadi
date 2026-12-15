// Small geometry helpers shared by the scene modules. Layout points are [x, z] in metres.
import * as THREE from 'three';

/** Seeded random numbers, so the procedural scenery looks the same on every visit. */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function inPoly(x, z, P) {
  let s = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, zi] = P[i], [xj, zj] = P[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) s = !s;
  }
  return s;
}

export function segDist(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2));
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
}

export function polyDist(x, z, P, closed = true) {
  let d = Infinity;
  const n = closed ? P.length : P.length - 1;
  for (let i = 0; i < n; i++) d = Math.min(d, segDist(x, z, P[i], P[(i + 1) % P.length]));
  return d;
}

export function polyArea(P) {
  let a = 0;
  for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; }
  return a / 2;
}

export function bbox(P) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  P.forEach(([x, z]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); });
  return { x0, x1, z0, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0 };
}

/** Shrink (d > 0) a convex-ish polygon towards its centroid by d metres (approximate inset). */
export function inset(P, d) {
  const n = P.length, out = [];
  const ccw = polyArea(P) > 0;
  for (let i = 0; i < n; i++) {
    const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n];
    const n1 = norm2(b[0] - a[0], b[1] - a[1]), n2 = norm2(c[0] - b[0], c[1] - b[1]);
    // inward normals (left of the edge for ccw in x/z with z down = right-handed flip)
    const s = ccw ? 1 : -1;
    const m1 = [-n1[1] * s, n1[0] * s], m2 = [-n2[1] * s, n2[0] * s];
    let mx = m1[0] + m2[0], mz = m1[1] + m2[1];
    const ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml;
    const cos = Math.max(0.35, mx * m1[0] + mz * m1[1]);
    out.push([b[0] + (mx * d) / cos, b[1] + (mz * d) / cos]);
  }
  return out;
}
const norm2 = (x, z) => { const l = Math.hypot(x, z) || 1; return [x / l, z / l]; };

/** Flat polygon (y up) as a triangulated BufferGeometry, optional world-space UVs (metres / uvScale). */
export function flatPoly(P, y, uvScale = 0) {
  const pts = P.map(([x, z]) => new THREE.Vector2(x, z));
  const tris = THREE.ShapeUtils.triangulateShape(pts, []);
  const pos = [], uv = [];
  P.forEach(([x, z]) => { pos.push(x, y, z); uvScale && uv.push(x / uvScale, -z / uvScale); });
  const idx = [];
  // triangles must face up (+y): with x right and z down, counter-clockwise in screen means clockwise here
  tris.forEach(([a, b, c]) => {
    const cross = (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]);
    cross > 0 ? idx.push(a, c, b) : idx.push(a, b, c);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  uvScale && g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Vertical walls around a polygon from y0 to y1 (outward facing), UV u = distance along the edge. */
export function polyWalls(P, y0, y1, uPerM = 1) {
  const pos = [], uv = [], idx = [];
  const ccw = polyArea(P) > 0;
  let u = 0;
  for (let i = 0; i < P.length; i++) {
    let a = P[i], b = P[(i + 1) % P.length];
    if (ccw) [a, b] = [b, a];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const k = pos.length / 3;
    pos.push(a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1], a[0], y1, a[1]);
    uv.push(u, 0, u + L * uPerM, 0, u + L * uPerM, 1, u, 1);
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    u += L * uPerM;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
