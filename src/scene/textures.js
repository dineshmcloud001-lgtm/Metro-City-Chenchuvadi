// Procedural canvas textures (no image downloads needed for the scene).
import * as THREE from 'three';
import { rng } from './util.js';

const R = rng(7);
let maxAniso = 4;
export const setAniso = a => { maxAniso = a; };

export function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = maxAniso;
  return t;
}

function speckle(x, w, h, base, cols, n, size = 3) {
  x.fillStyle = base; x.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    x.fillStyle = cols[(R() * cols.length) | 0];
    x.globalAlpha = 0.2 + R() * 0.4;
    const s = 1 + R() * size;
    x.fillRect(R() * w, R() * h, s, s * (0.6 + R()));
  }
  x.globalAlpha = 1;
}

let cache = null;
export function textures() {
  if (cache) return cache;
  cache = {
    grass: canvasTex(256, 256, (x, w, h) => speckle(x, w, h, '#8ea35c', ['#7d9450', '#a3b56a', '#6f8546', '#b5b77a', '#8a8a55'], 5000)),
    lawn: canvasTex(256, 256, (x, w, h) => speckle(x, w, h, '#6f9f45', ['#5f8f3a', '#82b357', '#4f7d30', '#94c066'], 5000)),
    asphalt: canvasTex(256, 256, (x, w, h) => speckle(x, w, h, '#4a4e55', ['#3c4046', '#575b62', '#2f3237', '#64676d'], 7000, 2)),
    soil: canvasTex(256, 256, (x, w, h) => speckle(x, w, h, '#ffffff', ['#e8e8e8', '#f6f6f6', '#dcdcdc'], 3500, 3)),
    mud: canvasTex(256, 256, (x, w, h) => speckle(x, w, h, '#b59a72', ['#a88b62', '#c4ab83', '#8f7a58'], 4000)),
    rows: canvasTex(256, 256, (x, w, h) => {
      speckle(x, w, h, '#8a6e4b', ['#7a5f3f', '#9b7d58'], 2500);
      for (let n = 0; n < 8; n++) {
        const y = n * 32 + 8;
        for (let r = 0; r < 160; r++) {
          x.fillStyle = ['#5f8f3a', '#4f7d30', '#74a345', '#3f6e2a'][(R() * 4) | 0];
          x.beginPath(); x.ellipse(R() * w, y + R() * 14, 3 + R() * 4, 2 + R() * 3, R() * 3, 0, 7); x.fill();
        }
      }
    }),
    plough: canvasTex(256, 256, (x, w, h) => {
      speckle(x, w, h, '#9a7a52', ['#866843', '#ad8c61', '#7a5c3a'], 4000);
      x.globalAlpha = 0.35; x.fillStyle = '#6d5134';
      for (let n = 0; n < 16; n++) x.fillRect(0, n * 16 + 5, w, 4);
      x.globalAlpha = 1;
    }),
    dry: canvasTex(256, 256, (x, w, h) => speckle(x, w, h, '#b9ad7c', ['#a99a66', '#c9bd8c', '#9c8f5d', '#8d9a5a'], 5000)),
    lush: canvasTex(256, 256, (x, w, h) => speckle(x, w, h, '#6f9a43', ['#5f8a38', '#86ad55', '#4e7a2f', '#94b866'], 5000)),
    leaf: canvasTex(256, 256, (x, w, h) => {
      x.clearRect(0, 0, w, h);
      for (let n = 0; n < 260; n++) {
        const s = R() * 110, a = R() * Math.PI * 2;
        const cx = 128 + Math.cos(a) * s * R() ** 0.3, cy = 128 + Math.sin(a) * s * R() ** 0.3;
        x.fillStyle = ['#3f6b2a', '#4e7d33', '#5d8f3c', '#365e25', '#6c9c45'][(R() * 5) | 0];
        x.beginPath(); x.ellipse(cx, cy, 9 + R() * 7, 4 + R() * 3, R() * Math.PI, 0, 7); x.fill();
      }
    }),
    frond: canvasTex(512, 64, (x, w, h) => {
      x.clearRect(0, 0, w, h);
      x.strokeStyle = '#8a7d45'; x.lineWidth = 4; x.beginPath(); x.moveTo(0, 32); x.lineTo(w, 32); x.stroke();
      for (let n = 10; n < w - 6; n += 5) {
        const s = 26 * Math.sin((Math.PI * n) / w) ** 0.5;
        for (const r of [-1, 1]) {
          x.strokeStyle = ['#4f7d2e', '#5c8d35', '#6b9a3c', '#467027'][(R() * 4) | 0];
          x.lineWidth = 2.6; x.beginPath(); x.moveTo(n, 32);
          x.quadraticCurveTo(n + s * 0.5, 32 + r * s * 0.5, n + s * 0.9, 32 + r * s); x.stroke();
        }
      }
    }),
    kerb: canvasTex(128, 16, (x, w, h, ) => {
      // alternating stripes; colours are set per material via the kerb option below
      x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#000000'; x.fillRect(w / 2, 0, w / 2, h);
    }),
    brick: canvasTex(128, 128, (x, w, h) => {
      x.fillStyle = '#d9d0c4'; x.fillRect(0, 0, w, h);
      for (let r = 0; r < 8; r++) for (let c = 0; c < 4; c++) {
        x.fillStyle = ['#ffffff', '#efe9e9', '#f6f0ee', '#e6dede'][(R() * 4) | 0];
        x.fillRect(c * 32 + (r % 2) * 16 + 1, r * 16 + 1, 30, 14);
      }
    }),
    shutter: canvasTex(64, 64, (x, w, h) => {
      x.fillStyle = '#9aa1a8'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#7d848b';
      for (let y = 0; y < h; y += 6) x.fillRect(0, y, w, 2);
    }),
  };
  return cache;
}

/** Yellow/black (or any two colours) kerb stripes, 1 m per stripe pair. */
export function stripeTex(a, b) {
  return canvasTex(64, 8, (x, w, h) => { x.fillStyle = a; x.fillRect(0, 0, w / 2, h); x.fillStyle = b; x.fillRect(w / 2, 0, w / 2, h); });
}

/** Text drawn on a canvas, returned as a texture (signs, plates). */
export function textTex(lines, { w = 1024, h = 256, bg = '#ffffff', fg = '#222', font = 'bold 120px "Segoe UI", Arial, sans-serif', sub = 'bold 48px "Segoe UI", Arial, sans-serif' } = {}) {
  return canvasTex(w, h, (x) => {
    x.fillStyle = bg; x.fillRect(0, 0, w, h);
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    const [a, b] = Array.isArray(lines) ? lines : [lines];
    x.font = font; x.fillText(a, w / 2, b ? h * 0.4 : h / 2, w - 40);
    if (b) { x.font = sub; x.fillText(b, w / 2, h * 0.8, w - 40); }
  });
}
