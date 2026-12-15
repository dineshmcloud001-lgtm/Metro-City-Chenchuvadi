// Road name labels (plot numbers are painted on the plots, see plots.js).
import * as THREE from 'three';
import { S } from '../state.js';
import { root, label, distanceCulling } from './renderer.js';
import { V3 } from './util.js';
import { directionMarks } from '../map/shared.js';

export const labelGroup = new THREE.Group();

function longestMid(pts) {
  let best = null, bl = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l > bl) { bl = l; best = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
  }
  return [best, bl];
}

export function buildLabels(site) {
  root.add(labelGroup);
  (S.layout.roads || []).forEach(r => {
    const [m, len] = longestMid(r.pts);
    if (m && len > 25) labelGroup.add(label(r.name, 'road', V3(m[0], 1.2, m[1]), Math.max(260, len * 2.2)));
  });
  (S.layout.extRoads || []).forEach(r => {
    const e = S.layout.entrance;
    // public-road label on the road, ~110 m east of the entrance so it clears the entrance tag
    let best = null, bd = Infinity;
    r.pts.forEach((a, i) => { if (!i) return; const b = r.pts[i - 1]; for (let t = 0; t <= 1; t += 0.05) { const x = b[0] + (a[0] - b[0]) * t, z = b[1] + (a[1] - b[1]) * t, d = e ? Math.hypot(x - e[0] - 110, z - e[1]) : 0; if (d < bd) { bd = d; best = [x, z]; } } });
    best && labelGroup.add(label(r.name, 'road main', V3(best[0], 1.5, best[1]), site.radius * 3));
  });
  // N / E / S / W on the ground just outside the site, so every view shows which way is which
  directionMarks().forEach(d => {
    const o = label(d.t, 'cdir' + (d.t === 'N' ? ' n' : ''), V3(d.x, 3, d.z));
    o.element.title = d.name;
    labelGroup.add(o);
  });
  distanceCulling(root);
}
