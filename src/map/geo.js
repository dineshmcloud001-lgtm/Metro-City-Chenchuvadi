// Georeference: layout metres (x = east, z = south) <-> lat/lng.
// Rotation + translation are fitted to the GPS corners by least squares; scale is fixed at 1
// because the layout is already in true metres. With one corner, rotationDeg sets the turn.
import { S } from '../state.js';

const RE = 6378137, DG = Math.PI / 180;

/** corners: { vertexIndex: [lat, lng] } */
export function fitGeo(corners) {
  const B = S.layout.boundary;
  const ks = Object.keys(corners).filter(k => B[+k] && Array.isArray(corners[k]) && isFinite(corners[k][0]) && +corners[k][0] !== 0);
  if (!ks.length) return null;
  const o = corners[ks[0]], c0 = Math.cos(o[0] * DG);
  const en = (la, ln) => [(ln - o[1]) * DG * RE * c0, (la - o[0]) * DG * RE];
  const P = ks.map(k => [B[+k][0], -B[+k][1]]), Q = ks.map(k => en(corners[k][0], corners[k][1]));
  const n = ks.length, mp = [0, 0], mq = [0, 0];
  for (let i = 0; i < n; i++) { mp[0] += P[i][0] / n; mp[1] += P[i][1] / n; mq[0] += Q[i][0] / n; mq[1] += Q[i][1] / n; }
  let ca, sa, scale = null;
  if (n < 2) { const t = (+S.map.rotationDeg || 0) * DG; ca = Math.cos(t); sa = Math.sin(t); }
  else {
    let re = 0, im = 0, dd = 0;
    for (let i = 0; i < n; i++) {
      const px = P[i][0] - mp[0], py = P[i][1] - mp[1], qx = Q[i][0] - mq[0], qy = Q[i][1] - mq[1];
      re += qx * px + qy * py; im += qy * px - qx * py; dd += px * px + py * py;
    }
    const m = Math.hypot(re, im) || 1; ca = re / m; sa = im / m; scale = dd ? m / dd : null;
  }
  // local (x, north = -z) rotated by the fitted angle, then moved
  const bx = mq[0] - (ca * mp[0] - sa * mp[1]), by = mq[1] - (sa * mp[0] + ca * mp[1]);
  const toEN = (x, z) => [ca * x + sa * z + bx, sa * x - ca * z + by];
  const ll = (x, z) => { const [e, nn] = toEN(x, z); return { lat: o[0] + nn / RE / DG, lng: o[1] + e / (RE * c0) / DG }; };
  const res = ks.map((k, i) => { const [e, nn] = toEN(B[+k][0], B[+k][1]); return { k, err: Math.hypot(e - Q[i][0], nn - Q[i][1]) }; });
  const loc = (la, ln) => { const [e, nn] = en(la, ln), de = e - bx, dn = nn - by; return [ca * de + sa * dn, sa * de - ca * dn]; };
  const brg = (dx, dz) => ((Math.atan2(ca * dx + sa * dz, sa * dx - ca * dz) / DG) + 360) % 360;
  return { ll, loc, res, scale, n, north: brg(0, -1), view: brg(1, 0) };
}

export const distM = (a, b) => Math.hypot((b.lat - a.lat) * DG * RE, (b.lng - a.lng) * DG * RE * Math.cos(a.lat * DG));
export const bearing = (a, b) => {
  const f1 = a.lat * DG, f2 = b.lat * DG, dl = (b.lng - a.lng) * DG;
  return ((Math.atan2(Math.sin(dl) * Math.cos(f2), Math.cos(f1) * Math.sin(f2) - Math.sin(f1) * Math.cos(f2) * Math.cos(dl)) / DG) + 360) % 360;
};
export { DG };
