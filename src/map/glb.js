// Tiny GLB (binary glTF 2.0, core only: Google 3D Maps accepts no extensions) writer.
// parts: [{ mesh, matrices: [Matrix4...], colors: [Color|null...] }] -> ArrayBuffer.
// Three.js (x, y up, z) minus `origin` is written as Google 3D Maps expects: X = x, Y = -z (north), Z = y (up).
import * as THREE from 'three';

// lift(x, z), optional: metres added to every vertex at that point, so the model follows sloping ground.
// With it, triangles longer than MAX_EDGE are split first, so long roads and lawns bend with the ground too.
const MAX_EDGE = 16;

export function writeGLB(parts, origin, lift = null) {
  const groups = new Map();
  const v = new THREE.Vector3(), nv = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const { mesh, matrices, colors } of parts) {
    const mm = mesh.material;
    if (!mm) continue;
    let g = mesh.geometry;
    const pos = g.attributes.position;
    if (!pos) continue;
    if (!g.attributes.normal) { g = g.clone(); g.computeVertexNormals(); }
    const nor = g.attributes.normal, idx = g.index ? g.index.array : null, nIdx = idx ? idx.length : pos.count;
    const subs = Array.isArray(mm)
      ? (g.groups.length ? g.groups : [{ start: 0, count: nIdx, materialIndex: 0 }]).map(gr => ({ mat: mm[gr.materialIndex], start: gr.start, count: Math.min(gr.count, nIdx - gr.start) }))
      : [{ mat: mm, start: 0, count: nIdx }];
    for (const { mat, start, count } of subs) {
      if (!mat || mat.visible === false || count <= 0) continue;
      const uv = mat.map ? g.attributes.uv : null, vc = mat.vertexColors ? g.attributes.color : null;
      const key = mat.uuid + (colors && colors[0] ? '|ic' : '');
      let G = groups.get(key);
      if (!G) { G = { mat, P: [], N: [], U: mat.map ? [] : null, C: [], I: [], W: [], hasC: false, n: 0 }; groups.set(key, G); }
      for (let k = 0; k < matrices.length; k++) {
        const M = matrices[k], ic = colors ? colors[k] : null;
        nm.getNormalMatrix(M);
        const base = G.n;
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(M);
          G.W.push(v.x, v.y, v.z);
          G.P.push(v.x - origin[0], -(v.z - origin[2]), v.y - origin[1] + (lift ? lift(v.x, v.z) : 0));
          nv.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
          G.N.push(nv.x || 0, -nv.z || 0, nv.y || 0);
          if (G.U) {
            if (uv) { const t = mat.map, u = uv.getX(i) * t.repeat.x + t.offset.x, w = uv.getY(i) * t.repeat.y + t.offset.y; G.U.push(u, t.flipY ? 1 - w : w); }
            else G.U.push(0, 0);
          }
          let r = 1, gg = 1, b = 1;
          if (vc) { r = vc.getX(i); gg = vc.getY(i); b = vc.getZ(i); }
          if (ic) { r *= ic.r; gg *= ic.g; b *= ic.b; }
          if (vc || ic) G.hasC = true;
          G.C.push(r, gg, b);
        }
        G.n += pos.count;
        for (let q = start; q + 2 < start + count; q += 3) {
          const t = [0, 1, 2].map(j => base + (idx ? idx[q + j] : q + j));
          if (lift) tri(G, t[0], t[1], t[2], lift, origin, 0); else G.I.push(t[0], t[1], t[2]);
        }
      }
    }
  }

  const bin = [];
  let blen = 0;
  const views = [], accs = [], prims = [], mats = [], texs = [], imgs = [], texCache = new Map();
  const push = (typed, target) => {
    const pad = (4 - (blen % 4)) % 4;
    if (pad) { bin.push(new Uint8Array(pad)); blen += pad; }
    views.push(Object.assign({ buffer: 0, byteOffset: blen, byteLength: typed.byteLength }, target ? { target } : {}));
    bin.push(new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength));
    blen += typed.byteLength;
    return views.length - 1;
  };
  const acc = (arr, type, comp, target, minmax, normalized) => {
    const T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }[comp];
    const a = arr instanceof T ? arr : new T(arr), bv = push(a, target), n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[type];
    const o = { bufferView: bv, componentType: comp, count: a.length / n, type };
    if (normalized) o.normalized = true;
    if (minmax) {
      const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < a.length; i += 3) for (let j = 0; j < 3; j++) { mn[j] = Math.min(mn[j], a[i + j]); mx[j] = Math.max(mx[j], a[i + j]); }
      o.min = mn; o.max = mx;
    }
    accs.push(o);
    return accs.length - 1;
  };
  const texIndex = t => {
    if (texCache.has(t.uuid)) return texCache.get(t.uuid);
    const im = t.image;
    if (!im || !im.width) return null;
    const sc = Math.min(1, 1024 / Math.max(im.width, im.height));
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(im.width * sc)); cv.height = Math.max(1, Math.round(im.height * sc));
    const x = cv.getContext('2d');
    // Google lights models more darkly than our view: lift dark textures (asphalt) more than light ones
    let f = 1.15;
    try {
      const t8 = document.createElement('canvas'); t8.width = t8.height = 8;
      const c8 = t8.getContext('2d'); c8.drawImage(im, 0, 0, 8, 8);
      const d = c8.getImageData(0, 0, 8, 8).data; let L = 0;
      for (let q = 0; q < d.length; q += 4) L += (0.2126 * d[q] + 0.7152 * d[q + 1] + 0.0722 * d[q + 2]) / 255;
      if (L / 64 < 0.32) f = 1.75;
    } catch { /* tainted */ }
    if (!t.userData.rawForMap) x.filter = `brightness(${f})`;
    x.drawImage(im, 0, 0, cv.width, cv.height);
    const raw = atob(cv.toDataURL('image/png').split(',')[1]), u8 = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) u8[i] = raw.charCodeAt(i);
    imgs.push({ bufferView: push(u8), mimeType: 'image/png' });
    texs.push({ source: imgs.length - 1, sampler: 0 });
    texCache.set(t.uuid, texs.length - 1);
    return texs.length - 1;
  };
  for (const G of groups.values()) {
    if (!G.n) continue;
    const m = G.mat, c = m.color || { r: 1, g: 1, b: 1 }, ti = m.map ? texIndex(m.map) : null;
    const lf = x => Math.min(1, x * 1.35 + 0.04);
    const pm = { baseColorFactor: ti != null ? [lf(c.r), lf(c.g), lf(c.b), m.opacity ?? 1] : [lf(c.r), lf(c.g), lf(c.b), m.opacity ?? 1], metallicFactor: 0, roughnessFactor: Math.max(0.6, m.roughness ?? 1) };
    if (ti != null && (c.r + c.g + c.b) > 2.9) pm.baseColorFactor = [1, 1, 1, m.opacity ?? 1];
    const M = { pbrMetallicRoughness: pm, doubleSided: m.side === THREE.DoubleSide };
    if (ti != null) pm.baseColorTexture = { index: ti };
    if (m.alphaTest > 0) { M.alphaMode = 'MASK'; M.alphaCutoff = m.alphaTest; }
    else if (m.transparent && ((m.opacity ?? 1) < 1 || m.map)) M.alphaMode = 'BLEND';
    mats.push(M);
    const at = { POSITION: acc(G.P, 'VEC3', 5126, 34962, true), NORMAL: acc(G.N, 'VEC3', 5126, 34962) };
    if (G.U) at.TEXCOORD_0 = acc(G.U, 'VEC2', 5126, 34962);
    if (G.hasC) {
      const c8 = new Uint8Array(G.n * 4);
      for (let q = 0, w = 0; q < G.C.length; q += 3, w += 4) {
        // vertex colours are linear in three.js; glTF COLOR_0 is linear too
        c8[w] = Math.min(255, Math.round(G.C[q] * 255)); c8[w + 1] = Math.min(255, Math.round(G.C[q + 1] * 255)); c8[w + 2] = Math.min(255, Math.round(G.C[q + 2] * 255)); c8[w + 3] = 255;
      }
      at.COLOR_0 = acc(c8, 'VEC4', 5121, 34962, false, true);
    }
    prims.push({ attributes: at, indices: G.n < 65536 ? acc(G.I, 'SCALAR', 5123, 34963) : acc(G.I, 'SCALAR', 5125, 34963), material: mats.length - 1 });
  }
  const json = {
    asset: { version: '2.0', generator: 'site-map' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: prims }],
    materials: mats, accessors: accs, bufferViews: views, buffers: [{ byteLength: blen }],
  };
  if (texs.length) { json.textures = texs; json.images = imgs; json.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }]; }
  const js = new TextEncoder().encode(JSON.stringify(json)), jp = (4 - (js.length % 4)) % 4;
  const jsb = new Uint8Array(js.length + jp); jsb.set(js); jsb.fill(32, js.length);
  const bp = (4 - (blen % 4)) % 4, total = 12 + 8 + jsb.length + 8 + blen + bp;
  const out = new ArrayBuffer(total), dv = new DataView(out), u8 = new Uint8Array(out);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
  dv.setUint32(12, jsb.length, true); dv.setUint32(16, 0x4e4f534a, true); u8.set(jsb, 20);
  let o = 20 + jsb.length;
  dv.setUint32(o, blen + bp, true); dv.setUint32(o + 4, 0x004e4942, true); o += 8;
  for (const b of bin) { u8.set(b, o); o += b.byteLength; }
  return out;
}

/** add triangle (a, b, c) of group G, split in four while any side is longer than MAX_EDGE (ground-following) */
function tri(G, a, b, c, lift, origin, depth) {
  const d = (p, q) => Math.hypot(G.W[3 * p] - G.W[3 * q], G.W[3 * p + 2] - G.W[3 * q + 2]);
  if (depth >= 6 || Math.max(d(a, b), d(b, c), d(c, a)) <= MAX_EDGE) { G.I.push(a, b, c); return; }
  const ab = mid(G, a, b, lift, origin), bc = mid(G, b, c, lift, origin), ca = mid(G, c, a, lift, origin);
  tri(G, a, ab, ca, lift, origin, depth + 1); tri(G, ab, b, bc, lift, origin, depth + 1);
  tri(G, ca, bc, c, lift, origin, depth + 1); tri(G, ab, bc, ca, lift, origin, depth + 1);
}

/** new vertex half-way between vertices p and q of group G (cached per edge), lifted to the ground there */
function mid(G, p, q, lift, origin) {
  const key = p < q ? p + ',' + q : q + ',' + p;
  const cache = G.mid || (G.mid = new Map());
  if (cache.has(key)) return cache.get(key);
  const avg = (A, n) => { for (let j = 0; j < n; j++) A.push((A[n * p + j] + A[n * q + j]) / 2); };
  avg(G.W, 3);
  const x = G.W[G.W.length - 3], y = G.W[G.W.length - 2], z = G.W[G.W.length - 1];
  G.P.push(x - origin[0], -(z - origin[2]), y - origin[1] + lift(x, z));
  avg(G.N, 3);
  const nl = G.N.length, len = Math.hypot(G.N[nl - 3], G.N[nl - 2], G.N[nl - 1]) || 1;
  for (let j = 1; j <= 3; j++) G.N[nl - j] /= len;
  G.U && avg(G.U, 2);
  avg(G.C, 3);
  const i = G.n++;
  cache.set(key, i);
  return i;
}

export function glbDataURL(buf) {
  const u8 = new Uint8Array(buf);
  let b = '';
  for (let i = 0; i < u8.length; i += 32768) b += String.fromCharCode.apply(null, u8.subarray(i, i + 32768));
  return 'data:model/gltf-binary;base64,' + btoa(b);
}
