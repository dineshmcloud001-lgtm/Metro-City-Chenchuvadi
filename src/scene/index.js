// Builds the 3D scene from layout.json and wires pointer picking.
import { S, emit } from '../state.js';
import { initRenderer, renderer, camera, updateShadows, invalidate, beforeRender } from './renderer.js';
import { buildPlots, pickPlot, setHover, recolor } from './plots.js';
import { buildRoads } from './roads.js';
import { buildCommonUse, pickables } from './commonUse.js';
import { buildSurroundings } from './surroundings.js';
import { buildNeighbourhood } from './neighbourhood.js';
import { buildEntrance } from './entrance.js';
import { buildLabels } from './labels.js';
import { flushTrees } from './trees.js';
import { stopOrbit, heading, jump } from './cameras.js';
import { bbox } from './util.js';

export function siteInfo() {
  const b = bbox(S.layout.boundary);
  return { cx: b.cx, cz: b.cz, radius: Math.hypot(b.w, b.d) / 2 };
}

export function buildScene(el) {
  const site = siteInfo();
  initRenderer(el, site);
  buildRoads();
  buildPlots();
  buildCommonUse();
  buildEntrance();
  buildSurroundings(site);
  buildNeighbourhood(site);
  flushTrees();
  buildLabels(site);
  jump('aerial');
  updateShadows();
  wirePointer();
  beforeRender.add(() => emit('heading', heading()));
  return site;
}

function wirePointer() {
  const dom = renderer.domElement;
  let down = null;
  dom.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch' || down) return;
    const h = pickPlot(e.clientX, e.clientY, camera, dom);
    setHover(h && h.plot != null ? h.plot : null);
    dom.style.cursor = h ? 'pointer' : 'grab';
  });
  dom.addEventListener('pointerleave', () => setHover(null));
  dom.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; stopOrbit(); emit('interact'); });
  dom.addEventListener('pointerup', e => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down[0], e.clientY - down[1]);
    down = null;
    if (moved > 6) return;
    const h = pickPlot(e.clientX, e.clientY, camera, dom, pickables);
    if (h && h.plot != null) emit('tapPlot', h.plot);
    else if (h && h.object?.userData.cu) emit('tapCommon', h.object.userData.cu);
    else emit('tapEmpty');
  });
  dom.addEventListener('pointercancel', () => { down = null; });
}

export { recolor, invalidate };
