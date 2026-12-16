// Map mode: switches between the Three.js model and the Google satellite view; drives the map bar.
import { S, $, on, emit, esc } from '../state.js';
import { waitHTML, runOffers } from '../ui/waiting.js';
import { pauseRendering, invalidate } from '../scene/renderer.js';
import { go as camGo, turn as camTurn, stopOrbit, orbiting } from '../scene/cameras.js';
import { hasKey, loadGoogle, setErrorHandler, authProblem } from './google-loader.js';
import { fitGeo } from './geo.js';
import { build3D } from './map3d.js';
import { build2D } from './map2d.js';
import { closeSV, svOpen, svMessage } from './streetview.js';
import { calClick, calUI } from './calibrate.js';
import { CAL } from './shared.js';

const body = document.body;
const corners = {};   // filled from map.json in initMap (S.map is not loaded yet when this module is evaluated)
let geo = null, GM = null, building = null, mapType = 'SATELLITE';
let handlers = { onPlot() {}, onCommon() {} };

/** h: HTML for the box over the map (null hides it). wait: the branded loading screen with the offers ticker. */
const msg = (h, wait = false) => {
  const m = $('gmapMsg');
  m.innerHTML = h || '';
  m.classList.toggle('show', !!h);
  m.classList.toggle('waiting', !!h && wait);
  if (h && wait) runOffers(m);
};

/** Resolves once Google's 3D map has drawn its first full view, or after ms (whichever is first). */
const steady = (m, ms) => new Promise(done => {
  if (!m) return done();
  const t = setTimeout(done, ms);
  m.addEventListener('gmp-steadychange', e => { if (e.isSteady) { clearTimeout(t); done(); } });
});

const ctx = {
  geo: () => geo,
  gm: () => GM,
  corners,
  msg,
  onPlot: (n, fly) => handlers.onPlot(n, fly),
  onCommon: id => handlers.onCommon(id),
  calClick: (lat, lng, alt) => calClick(lat, lng, alt, ctx),
  refresh() { geo = fitGeo(corners); try { GM && GM.draw(); } catch (e) { console.warn('[map] redraw:', e); } calUI(ctx); },
};

/** true when 🛰 Map can be offered (key set and the layout can be placed, or ?calibrate) */
export const mapAvailable = () => hasKey() && (!!geo || CAL);

export function initMap(h) {
  handlers = h;
  Object.assign(corners, S.map.corners || {});
  S.map.mapType = String(S.map.mapType || 'SATELLITE').toUpperCase() === 'HYBRID' ? 'HYBRID' : 'SATELLITE';
  mapType = S.map.mapType;
  geo = fitGeo(corners);
  setErrorHandler(h2 => { msg(h2); svOpen() && svMessage('Google Maps could not start, so Street View cannot load. See the message on the map.'); });

  $('mbFit').onclick = () => (S.mapOn ? GM?.home() : camGo('aerial'));
  $('mbTop').onclick = () => (S.mapOn ? GM?.top() : camGo('top'));
  $('mbRot').onclick = () => (S.mapOn ? GM?.rotate?.(45) : camTurn(45));
  $('svX').onclick = closeSV;
  const typeLbl = () => { $('mbType').textContent = (mapType === 'HYBRID' ? 'Hide' : 'Show') + ' names'; };
  typeLbl();
  $('mbType').onclick = () => { mapType = mapType === 'HYBRID' ? 'SATELLITE' : 'HYBRID'; GM?.setType(mapType); typeLbl(); };
  addEventListener('keydown', e => { if (e.key === 'Escape' && svOpen()) closeSV(); });

  // keep the map in step with the 3D view
  on('select', n => { if (GM) { GM.select(n); } });
  on('recolor', () => GM?.recolor());
  on('mapNorthUp', () => GM?.northUp?.());
  // wandered off the site (or zoomed far out): a big "Back to site" button
  on('mapAway', away => { $('mapBack').hidden = !away; });
  $('mapBack').onclick = () => GM?.home();

  if (CAL) setMap(true);
}

export function setMap(onMap) {
  if (onMap && !hasKey()) {
    body.classList.add('map-mode'); S.mapOn = true; emit('mapMode', true);
    msg('<h3>Satellite map – setup needed</h3>Set <code>VITE_GMAPS_KEY</code> (Google Maps API key) in the Vercel project settings or <code>.env.local</code>, then rebuild.<br><br><button type="button" class="pri" id="gmBack">Back to 3D view</button>');
    $('gmBack').onclick = () => setMap(false);
    return;
  }
  S.mapOn = onMap;
  body.classList.toggle('map-mode', onMap);
  emit('mapMode', onMap);
  $('calib').classList.toggle('on', onMap && CAL);
  if (onMap) {
    orbiting() && stopOrbit();
    pauseRendering(true);
    ensureMap();
    GM && emit('mapHeading', GM.heading());
  } else {
    closeSV();
    GM?.stopOrbit?.();
    pauseRendering(false);
    invalidate();
  }
}

async function ensureMap() {
  if (GM || building) return building;
  if (!geo && !CAL) {
    msg('<h3>Satellite map – setup needed</h3>Add the GPS position of 2 or more boundary corners to <code>public/data/map.json</code>.<br><br>Easiest: open this page with <code>?calibrate</code> at the end of the address and click each corner on the satellite photo.');
    return;
  }
  msg(waitHTML('Loading satellite map…'), true);
  building = (async () => {
    try {
      await loadGoogle();
      const el = $('gmap');
      try {
        if (String(S.map.renderer).toLowerCase() === '2d') throw new Error('2D requested in map.json');
        GM = await build3D(el, ctx);
      } catch (e) {
        console.warn('[map] using the 2D satellite map:', e && e.message);
        el.querySelectorAll('gmp-map-3d').forEach(n => n.remove());
        GM = await build2D(el, ctx);
      }
      body.classList.toggle('no-3d', GM.kind !== '3d');
      GM.draw();
      emit('mapHeading', GM.heading());
      if (S.sel != null) { GM.select(S.sel); GM.jumpPlot(S.sel); }
      // keep the waiting screen up until the 3D photo has filled in (at most 6 s), not over a blurry half-drawn map
      if (GM.kind === '3d') await steady(el.querySelector('gmp-map-3d'), 6000);
      authProblem() || msg(null);
      CAL && calUI(ctx);
    } catch (e) {
      building = null;
      msg(`<h3>Could not load Google Maps</h3>${esc(e && e.message || e)}<br><br>The 3D view still works: tap <b>3D View</b>.`);
    }
  })();
  return building;
}

export const flyPlotOnMap = n => { if (S.mapOn && GM) GM.flyPlot(n); };
/** the map back at its opening view (nothing happens before the map is first built: it opens there anyway) */
export const resetMapView = () => { GM?.reset ? GM.reset() : GM?.home(); };
export const mapOrbit = () => GM?.orbit?.();
