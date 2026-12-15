// Google's 3D ground height under the site, in layout metres (x = east, z = south).
// map.json "ground" is an optional grid sampled from Google's 3D map (see README: "Ground height grid"):
//   { x0, z0, step, nx, nz, h: [nz rows of nx absolute heights in metres] }
// Without it, the whole site uses groundAltitudeM. The 3D model is bent to follow this surface, so a
// sloping site is not half-buried under Google's ground.
import { S } from '../state.js';
import { groundOk } from '../data/validate.js';

const flat = () => +S.map.groundAltitudeM || 0;
const checked = new WeakMap();   // grid object -> valid? (checked once: groundAt runs for every model vertex)
const valid = g => { if (!g || typeof g !== 'object') return false; if (!checked.has(g)) checked.set(g, groundOk(g)); return checked.get(g); };

/** absolute ground height (metres) at layout point (x, z), bilinear inside the grid, clamped outside */
export function groundAt(x, z) {
  const g = S.map.ground;
  if (!valid(g)) return flat();
  const fx = Math.min(Math.max((x - g.x0) / g.step, 0), g.nx - 1), fz = Math.min(Math.max((z - g.z0) / g.step, 0), g.nz - 1);
  const i = Math.min(Math.floor(fx), g.nx - 2), j = Math.min(Math.floor(fz), g.nz - 2), u = fx - i, v = fz - j;
  const H = (a, b) => +g.h[b][a];
  return (H(i, j) * (1 - u) + H(i + 1, j) * u) * (1 - v) + (H(i, j + 1) * (1 - u) + H(i + 1, j + 1) * u) * v;
}

/** metres to add to the model at (x, z), relative to the flat groundAltitudeM the model is anchored at */
export const lift = (x, z) => groundAt(x, z) - flat();
