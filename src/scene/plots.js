// All plots as one merged mesh (fast with hundreds of plots): coloured per vertex, picked by triangle.
import * as THREE from 'three';
import { S } from '../state.js';
import { plotColor } from '../data/status.js';
import { root, invalidate, camera, controls, beforeRender } from './renderer.js';
import { textures, stripeTex, canvasTex } from './textures.js';
import { bbox, polyArea } from './util.js';

export const Y0 = 0.08, Y1 = 0.4;   // plots sit 0.32 m above the road surface (kerb height)

let topMesh = null, colorAttr = null;
const ranges = new Map();     // n -> [firstVertex, count]
let triToPlot = null;
let hover = null;

export function buildPlots() {
  const plots = S.layout.plots;
  const pos = [], col = [], uv = [], idx = [];
  const tri = [];
  const side = { pos: [], uv: [], idx: [] };
  const lines = [];

  plots.forEach(p => {
    const P = p.poly, k0 = pos.length / 3;
    P.forEach(([x, z]) => { pos.push(x, Y1, z); col.push(1, 1, 1); uv.push(x / 6, -z / 6); });
    const tris = THREE.ShapeUtils.triangulateShape(P.map(([x, z]) => new THREE.Vector2(x, z)), []);
    tris.forEach(([a, b, c]) => {
      const cr = (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]);
      cr > 0 ? idx.push(k0 + a, k0 + c, k0 + b) : idx.push(k0 + a, k0 + b, k0 + c);
      tri.push(p.n);
    });
    ranges.set(p.n, [k0, P.length]);

    // kerb sides (outward), u = metres along the edge
    const ccw = polyArea(P) > 0;
    let u = 0;
    for (let i = 0; i < P.length; i++) {
      let a = P[i], b = P[(i + 1) % P.length];
      if (ccw) [a, b] = [b, a];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), s = side.pos.length / 3;
      side.pos.push(a[0], Y0, a[1], b[0], Y0, b[1], b[0], Y1, b[1], a[0], Y1, a[1]);
      side.uv.push(u, 0, u + L, 0, u + L, 1, u, 1);
      side.idx.push(s, s + 1, s + 2, s, s + 2, s + 3);
      u += L;
      lines.push(a[0], Y1 + 0.015, a[1], b[0], Y1 + 0.015, b[1]);
    }
  });

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  colorAttr = new THREE.Float32BufferAttribute(col, 3);
  g.setAttribute('color', colorAttr);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  triToPlot = Int32Array.from(tri);

  const T = textures();
  topMesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, map: T.soil }));
  topMesh.receiveShadow = true;
  topMesh.name = 'plots';
  root.add(topMesh);

  const kerbCols = S.project.scene?.kerb || ['#f6b80d', '#22252a'];
  const kerbTex = stripeTex(kerbCols[0], kerbCols[1]);
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(side.pos, 3));
  sg.setAttribute('uv', new THREE.Float32BufferAttribute(side.uv, 2));
  sg.setIndex(side.idx);
  sg.computeVertexNormals();
  const sides = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ map: kerbTex, roughness: 0.8 }));
  sides.receiveShadow = true;
  sides.name = 'kerbs';
  root.add(sides);

  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  const outline = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
  outline.name = 'plotLines';
  root.add(outline);

  root.add(buildNumbers(plots));
  recolor();
  return topMesh;
}

/* ---- plot numbers: one mesh of digit quads from a 10-glyph atlas, lying flat on each plot, upright to the north ---- */
const GW = 96, GH = 128;
let atlas = null;
function digitAtlas() {
  if (atlas) return atlas;
  atlas = canvasTex(GW * 10, GH, (x) => {
    x.clearRect(0, 0, GW * 10, GH);
    x.font = 'bold 112px "Segoe UI", Arial, Helvetica, sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineJoin = 'round';
    for (let d = 0; d < 10; d++) {
      const cx = d * GW + GW / 2, cy = GH / 2 + 6;
      x.lineWidth = 16; x.strokeStyle = 'rgba(255,255,255,0.95)'; x.strokeText(String(d), cx, cy);
      x.fillStyle = '#1d2430'; x.fillText(String(d), cx, cy);
    }
  });
  atlas.wrapS = atlas.wrapT = THREE.ClampToEdgeWrapping;
  atlas.generateMipmaps = true;
  return atlas;
}

/* The numbers are drawn upright for a view looking north. When the camera looks south (the Entrance view, or
   after turning the view round) every number is turned half round about its own plot centre, so it never reads
   upside down. One shared switch for all number meshes, flipped in the vertex shader (nothing is rebuilt). */
const numberFlip = { value: 0 };
beforeRender.add(() => {
  const dx = controls.target.x - camera.position.x, dz = controls.target.z - camera.position.z, k = dz / (Math.hypot(dx, dz) || 1);
  if (!numberFlip.value && k > 0.2) numberFlip.value = 1;          // looking south (+z): turn round
  else if (numberFlip.value && k < -0.2) numberFlip.value = 0;     // looking north again (a margin, so east / west views do not flicker)
});
function flippable(mat) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uFlip = numberFlip;
    sh.vertexShader = 'attribute vec2 aCenter;\nuniform float uFlip;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nif (uFlip > 0.5) { transformed.x = 2.0 * aCenter.x - transformed.x; transformed.z = 2.0 * aCenter.y - transformed.z; }');
  };
  return mat;
}

export function numberQuads(list, y, sizeOf) {
  const pos = [], uv = [], idx = [], cen = [];
  list.forEach(({ text, c, h }) => {
    const s = String(text), cw = h * (GW / GH) * 0.62, total = cw * s.length;
    let x = c[0] - total / 2;
    for (const ch of s) {
      const d = ch.charCodeAt(0) - 48;
      if (d < 0 || d > 9) { x += cw; continue; }
      const k = pos.length / 3, gw = h * (GW / GH), gx = x + cw / 2 - gw / 2;
      // north (-z) is "up" for the text
      pos.push(gx, y, c[1] + h / 2, gx + gw, y, c[1] + h / 2, gx + gw, y, c[1] - h / 2, gx, y, c[1] - h / 2);
      const u0 = d / 10, u1 = (d + 1) / 10;
      uv.push(u0, 0, u1, 0, u1, 1, u0, 1);
      cen.push(c[0], c[1], c[0], c[1], c[0], c[1], c[0], c[1]);
      idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
      x += cw;
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aCenter', new THREE.Float32BufferAttribute(cen, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, flippable(new THREE.MeshBasicMaterial({ map: digitAtlas(), transparent: true, alphaTest: 0.25, depthWrite: false, side: THREE.DoubleSide })));
  m.renderOrder = 2;
  m.userData.flatText = true;   // the satellite-view model lifts flat text clear of the sloping surface under it
  return m;
}

export const numberHeight = p => { const b = bbox(p.poly); return Math.max(1.4, Math.min(3.2, Math.min(b.w, b.d) * 0.3)); };

function buildNumbers(plots) {
  const m = numberQuads(plots.map(p => ({ text: p.n, c: p.c, h: numberHeight(p) })), Y1 + 0.03);
  m.name = 'plotNumbers';
  return m;
}

/* ---- colours ---- */
const tmp = new THREE.Color();
function paint(n, css, lift = 0) {
  const r = ranges.get(n); if (!r) return;
  tmp.set(css);
  if (lift) tmp.lerp(new THREE.Color(0xffffff), lift);
  for (let i = r[0]; i < r[0] + r[1]; i++) colorAttr.setXYZ(i, tmp.r, tmp.g, tmp.b);
}

export function recolor() {
  if (!colorAttr) return;
  S.layout.plots.forEach(p => paint(p.n, plotColor(p), p.n === hover ? 0.35 : 0));
  colorAttr.needsUpdate = true;
  invalidate();
}

export function setHover(n) {
  if (n === hover) return;
  const old = hover; hover = n;
  const P = S.plotsByN;
  if (old != null) paint(old, plotColor(P.get(old)));
  if (n != null) paint(n, plotColor(P.get(n)), 0.35);
  colorAttr.needsUpdate = true;
  invalidate();
}

/* ---- picking ---- */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
export function pickPlot(clientX, clientY, camera, dom, extra = []) {
  const r = dom.getBoundingClientRect();
  ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects([topMesh, ...extra], false);
  const h = hits[0];
  if (!h) return null;
  if (h.object === topMesh) return { plot: triToPlot[h.faceIndex] };
  return { object: h.object };
}
