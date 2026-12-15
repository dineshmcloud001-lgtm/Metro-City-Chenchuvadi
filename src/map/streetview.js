// Street View panel: the nearest Google photo to the entrance (or map.json streetView).
import { S, $, esc } from '../state.js';
import { loadGoogle, hasKey, authProblem } from './google-loader.js';
import { distM, bearing } from './geo.js';
import { centre, entrance } from './shared.js';

let found = false;
const msg = h => { const m = $('svMsg'); m.innerHTML = h ? `<div>${h}</div>` : ''; m.classList.toggle('show', !!h); };
export const svOpen = () => $('svPanel').classList.contains('open');
export const svMessage = msg;

export function closeSV() { $('svPanel').classList.remove('open'); document.body.classList.remove('sv-open'); }

export async function openSV(geo) {
  $('svPanel').classList.add('open');
  document.body.classList.add('sv-open');
  if (found) return;
  if (!hasKey()) { msg('Street View needs the Google Maps API key (<code>VITE_GMAPS_KEY</code>).'); return; }
  const LM = S.map;
  if (!geo && !LM.streetView) { msg('Add the layout corner coordinates first (map.json), so Street View knows where the entrance is.'); return; }
  msg('<div class="spin"></div>Finding the nearest Street View photo…');
  try {
    await loadGoogle();
    const { StreetViewPanorama, StreetViewService, StreetViewPreference, StreetViewSource } = await google.maps.importLibrary('streetView');
    const E = entrance();
    const tgt = LM.streetView ? { lat: +LM.streetView[0], lng: +LM.streetView[1] } : geo.ll(E[0], E[1]);
    const svc = new StreetViewService(), near = StreetViewPreference && StreetViewPreference.NEAREST;
    let r = null;
    for (const q of [{ location: tgt, radius: 150, preference: near, sources: [StreetViewSource.GOOGLE] }, { location: tgt, radius: 150, preference: near, source: StreetViewSource.OUTDOOR }, { location: tgt, radius: 600, preference: near }]) {
      try { r = await svc.getPanorama(q); if (r && r.data && r.data.location) break; r = null; } catch { r = null; }
    }
    if (authProblem()) { msg('Google rejected the API key, so Street View cannot load. See the message on the map.'); return; }
    if (!r) { msg('Google has no Street View photos within 600 m of the entrance yet.'); $('svInfo').textContent = ''; return; }
    const loc = r.data.location, pl = { lat: loc.latLng.lat(), lng: loc.latLng.lng() };
    const [cx, cz] = centre();
    const look = geo ? geo.ll(cx, cz) : tgt, hd = LM.streetViewHeading != null ? +LM.streetViewHeading : bearing(pl, look);
    const dm = Math.round(distM(pl, tgt));
    $('svInfo').textContent = dm > 15 ? `Nearest Google photo: ${dm} m from the entrance` : 'At the layout entrance';
    $('svOpen').href = `https://www.google.com/maps/@?api=1&map_action=pano&pano=${encodeURIComponent(loc.pano)}&heading=${Math.round(hd)}&pitch=0&fov=90`;
    $('svOpen').hidden = false;
    msg(null);
    new StreetViewPanorama($('svPano'), { pano: loc.pano, pov: { heading: hd, pitch: 0 }, zoom: 0, addressControl: false, fullscreenControl: true, motionTracking: false, motionTrackingControl: false, enableCloseButton: false, showRoadLabels: true });
    found = true;
  } catch (e) {
    msg('Could not load Street View: ' + esc(e && e.message || e));
  }
}
