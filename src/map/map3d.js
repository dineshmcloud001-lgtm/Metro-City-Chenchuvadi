// Google 3D satellite map: the layout model (GLB) placed at its GPS position, plus labels.
import { S, plot, emit } from '../state.js';
import { plotColor } from '../data/status.js';
import { inPoly } from '../scene/util.js';
import { modelURL, selectionURL, origin } from './model.js';
import { groundAt } from './ground.js';
import { CAL, centre, entrance, svgLabel, labelList, areaBox, startLL, isTall, homeRange, siteSpan } from './shared.js';
import { DG } from './geo.js';

export async function build3D(el, ctx) {
  const lib = await google.maps.importLibrary('maps3d');
  if (!lib || !lib.Map3DElement) throw new Error('3D Maps not available');
  const { Map3DElement, Polygon3DElement, Polyline3DElement, Marker3DElement, Marker3DInteractiveElement, Model3DElement } = lib;
  const LM = S.map, GA = +LM.groundAltitudeM || 0;
  let geo = ctx.geo();
  const home = () => { const [cx, cz] = centre(), E = entrance(); return geo.ll(cx + (E[0] - cx) * 0.15, cz + (E[1] - cz) * 0.15); };
  const ar = areaBox(geo);
  const map = new Map3DElement({
    center: { ...(geo ? home() : startLL(geo)), altitude: GA }, range: geo ? homeRange() : 1500, tilt: geo ? 45 : 0, heading: geo ? geo.view : 0, mode: LM.mapType,
    ...(ar ? { bounds: { north: ar.north, south: ar.south, east: ar.east, west: ar.west }, maxAltitude: GA + Math.max(600, ar.r * 2.2) } : {}),
  });
  // Google's own buttons (compass, full screen) would sit under ours; the page has its own compass, Fit / Top / Rotate.
  // The Google logo and terms stay, as Google requires.
  try { map.defaultUIHidden = true; } catch { /* older API: keep Google's buttons */ }
  // One finger moves the map, as in the 3D view (Google's default on phones asks for two fingers).
  // The map fills the screen and the page never scrolls, so there is nothing for one finger to scroll instead.
  try { map.gestureHandling = (lib.GestureHandling && lib.GestureHandling.GREEDY) || 'GREEDY'; } catch { /* older API: keep Google's default */ }
  el.appendChild(map);
  map.addEventListener('gmp-error', () => ctx.msg('<h3>Google 3D map error</h3>The 3D map could not start on this device. Try another browser, or set <code>"renderer": "2d"</code> in map.json.'));
  map.addEventListener('gmp-click', e => { const p = e.position; CAL && p && ctx.calClick(p.lat, p.lng, p.altitude); });

  let items = [], sel = null, selEl = null, mdl = null, pin = null, useModel = !!Model3DElement, orbitT = null, orbitOn = false, rotH = 0, rotT = 0;
  const add = x => { map.appendChild(x); items.push(x); return x; };
  // The model is anchored at GA + 0.6 m and bent to follow map.json "ground" (see ground.js); labels and the
  // boundary line sit the same 0.6 m above the ground at their own spot.
  const H0 = GA + 0.6;
  const AB = (x, z, h) => ({ ...geo.ll(x, z), altitude: groundAt(x, z) + 0.6 + h });
  const A = (x, z, h) => ({ ...geo.ll(x, z), altitude: h });
  const ORI = () => { const o = origin(); return { position: { ...geo.ll(o[0], o[2]), altitude: H0 }, orientation: { heading: geo.north, tilt: 0, roll: 0 }, altitudeMode: 'ABSOLUTE' }; };
  const stopOrbit = () => { clearTimeout(orbitT); if (orbitOn) { orbitOn = false; try { map.stopCameraAnimation(); } catch { /* none */ } } };
  const cam = (c, range, tilt, heading) => { stopOrbit(); map.flyCameraTo({ endCamera: { center: { ...c, altitude: GA }, range, tilt, heading }, durationMillis: 1300 }); };
  ['pointerdown', 'wheel'].forEach(ev => map.addEventListener(ev, () => orbitOn && stopOrbit(), { passive: true }));
  const plotCam = (n, h) => {
    const p = plot(n); if (!p || !geo) return null;
    const r = isTall() ? 110 : 80, c = geo.ll(p.c[0], p.c[1]);
    // phones: the card covers the lower half, so aim past the plot to keep it in the upper half
    if (isTall()) { const d = r * 0.3; c.lat -= (d * Math.cos(h * DG)) / 111320; c.lng -= (d * Math.sin(h * DG)) / (111320 * Math.cos(c.lat * DG)); }
    return { c, r, h };
  };

  // Google reports a click on the model at the wrong height (near the top of the model, ~10 m up), though on the
  // right line of sight: in a tilted view that lands one or two plots towards the camera. Follow the line from the
  // camera through the reported point down to the plot surface (ground + 0.6 m anchor + 0.4 m plot top) instead.
  const onSurface = p => {
    const c = map.center, R = 6378137, k = Math.cos(c.lat * DG);
    const t = (+map.tilt || 0) * DG, h = (+map.heading || 0) * DG, r = +map.range || 0;
    const cam = [-r * Math.sin(t) * Math.sin(h), -r * Math.sin(t) * Math.cos(h), (c.altitude || 0) + r * Math.cos(t)];   // east, north, alt
    const pt = [(p.lng - c.lng) * DG * R * k, (p.lat - c.lat) * DG * R, p.altitude || 0];
    const at = s => [cam[0] + (pt[0] - cam[0]) * s, cam[1] + (pt[1] - cam[1]) * s, cam[2] + (pt[2] - cam[2]) * s];
    const ll = q => ({ lat: c.lat + q[1] / R / DG, lng: c.lng + q[0] / (R * k) / DG });
    const surf = q => { const L = ll(q), [x, z] = geo.loc(L.lat, L.lng); return groundAt(x, z) + 1; };
    if (!(cam[2] - pt[2] > 0.5) || !isFinite(p.altitude)) return geo.loc(p.lat, p.lng);
    let s = 1;
    for (let i = 0; i < 4; i++) s = (cam[2] - surf(at(s))) / (cam[2] - pt[2]);   // ground changes slowly: a few steps settle
    if (!(s > 0 && s < 5)) return geo.loc(p.lat, p.lng);
    const L = ll(at(s));
    return geo.loc(L.lat, L.lng);
  };

  map.addEventListener('gmp-headingchange', () => emit('mapHeading', +map.heading || 0));

  const G = {
    kind: '3d',
    heading: () => +map.heading || 0,
    northUp() { stopOrbit(); map.flyCameraTo({ endCamera: { center: map.center, range: map.range, tilt: map.tilt, heading: 0 }, durationMillis: 700 }); },
    draw() {
      geo = ctx.geo();
      items.forEach(x => { try { x.remove(); } catch { /* gone */ } });
      items = []; mdl = null; selEl && selEl.remove(); selEl = null;
      if (!geo) return;
      if (useModel) {
        try {
          const M = (!CAL && lib.Model3DInteractiveElement) || Model3DElement;
          mdl = add(new M({ src: modelURL(), ...ORI() }));
          if (!CAL) mdl.addEventListener('gmp-click', e => {
            const p = e && e.position; if (!p) return;
            const [x, z] = onSurface(p);
            const hit = S.layout.plots.find(q => inPoly(x, z, q.poly));
            if (hit) return ctx.onPlot(hit.n, true);
            const cu = (S.layout.commonUse || []).find(c => inPoly(x, z, c.poly));
            cu && ctx.onCommon(cu.id);
          });
        } catch (e) { useModel = false; mdl = null; console.warn('[map] 3D model:', e); }
      }
      if (!useModel) {
        S.layout.plots.forEach(p => add(new Polygon3DElement({ path: p.poly.map(([x, z]) => A(x, z, 0.8)), altitudeMode: 'RELATIVE_TO_GROUND', extruded: true, fillColor: plotColor(p) + 'e6', strokeColor: '#ffffff', strokeWidth: 1.5, drawsOccludedSegments: true })));
      }
      const b = S.layout.boundary.concat([S.layout.boundary[0]]);
      add(new Polyline3DElement({ path: b.map(([x, z]) => (useModel ? AB(x, z, 0.55) : A(x, z, 1.2))), altitudeMode: useModel ? 'ABSOLUTE' : 'RELATIVE_TO_GROUND', strokeColor: '#f5c518', strokeWidth: 4, outerColor: '#3a2c00', outerWidth: 0.3, drawsOccludedSegments: true }));
      labelList(!useModel).filter(l => !(useModel && l.road)).forEach(l => {
        const ia = (l.plot || l.cu) && !CAL;
        const m = add(new (ia ? Marker3DInteractiveElement : Marker3DElement)({ position: useModel ? AB(l.x, l.z, l.cu ? 11 : 8) : A(l.x, l.z, l.plot ? 6 : 7), altitudeMode: useModel ? 'ABSOLUTE' : 'RELATIVE_TO_GROUND', drawsWhenOccluded: true }));
        const tp = document.createElement('template');
        tp.innerHTML = svgLabel(l.t, l.o).s;
        m.appendChild(tp);
        ia && m.addEventListener('gmp-click', () => (l.plot ? ctx.onPlot(l.plot, false) : ctx.onCommon(l.cu)));
      });
      G.select(sel);
    },
    recolor() { if (useModel) { if (mdl) try { mdl.src = modelURL(); } catch (e) { console.warn(e); } } else G.draw(); },
    select(n) {
      sel = n;
      selEl && selEl.remove(); selEl = null;
      if (n != null && geo && useModel) { const u = selectionURL(n); if (u) { selEl = new Model3DElement({ src: u, ...ORI() }); map.appendChild(selEl); } }
    },
    flyPlot(n) { const v = plotCam(n, map.heading || geo.view); v && cam(v.c, v.r, 40, v.h); },
    jumpPlot(n) { const v = plotCam(n, geo ? geo.view : 0); if (v) { map.center = { ...v.c, altitude: GA }; map.range = v.r; map.tilt = 40; map.heading = v.h; } },
    home() { geo && cam(home(), homeRange(), 45, geo.view); },
    top() { geo && cam(home(), siteSpan() * (isTall() ? 3.6 : 2.6), 0, geo.north); },
    orbit() {
      if (!geo) return;
      if (orbitOn) return stopOrbit();
      const [cx, cz] = centre(), c = { ...geo.ll(cx, cz), altitude: GA }, r = homeRange(), h = map.heading || geo.view;
      cam(geo.ll(cx, cz), r, 60, h);
      orbitOn = true;
      orbitT = setTimeout(() => { orbitOn && map.flyCameraAround({ camera: { center: c, range: r, tilt: 60, heading: h }, durationMillis: 60000, repeatCount: 50 }); }, 1450);
    },
    stopOrbit,
    rotate(d) {
      stopOrbit();
      const now = Date.now(), h0 = now - rotT < 650 ? rotH : map.heading || 0;
      rotH = (h0 + d + 360) % 360; rotT = now;
      map.flyCameraTo({ endCamera: { center: map.center, range: map.range, tilt: map.tilt, heading: rotH }, durationMillis: 550 });
    },
    goTo(lat, lng) { cam({ lat, lng }, 800, 0, 0); },
    setType(t) { map.mode = t; },
    pin(lat, lng) { pin && pin.remove(); pin = new Marker3DElement({ position: { lat, lng, altitude: 2 }, altitudeMode: 'RELATIVE_TO_GROUND' }); map.appendChild(pin); },
    element: map,
  };
  return G;
}
