// Edge pointers for landmarks (highway, villages, railway …) that are outside the view: a small tag with an
// arrow and the travel time (neighbourhood.js) at the screen edge, on the landmark's side, so the view can stay close on the layout. A landmark that
// is on screen (clear of the buttons) has its own label in the scene, and its pointer is hidden.
// Tap a pointer to read the landmark's name for 2 s. Zoomed in close, the pointers fade away so they never
// sit over the plots being looked at.
import * as THREE from 'three';
import { camera, controls, beforeRender, invalidate } from './renderer.js';
import { esc } from '../state.js';

// the visible screen size (a touch device can report a wider innerWidth when something hidden sticks out to the side)
const VW = () => document.documentElement.clientWidth || innerWidth, VH = () => document.documentElement.clientHeight || innerHeight;
const ARROW = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 2.5 14 8 3 13.5 5.5 8z" fill="currentColor"/></svg>';
const GAP = 6;            // px between a pointer and the buttons / screen edge
const OPEN_MS = 2000;     // how long a tapped pointer shows the landmark's name

/** marks: [{ text, cls, pos: Vector3, obj: its CSS2D label in the scene }]; homeDist: camera distance (m) of the
    opening view on a landscape screen. Closer than 60 % of the opening view counts as zoomed in on the plots. */
export function initPointers(marks, homeDist = 400) {
  // portrait screens open further out (cameras.js fit), so the threshold scales the same way
  const nearDist = () => homeDist * (camera.aspect >= 1 ? 1 : Math.min(2.3, 1 / camera.aspect)) * 0.6;
  const v = new THREE.Vector3(), W = () => innerWidth, H = () => innerHeight;
  const P = makePointers({
    id: 'lmk', marks, changed: invalidate,
    near: () => camera.position.distanceTo(controls.target) < nearDist(),
    project(it) {
      v.copy(it.pos).applyMatrix4(camera.matrixWorldInverse);
      const behind = v.z > 0;
      v.copy(it.pos).project(camera);
      return { x: (v.x + 1) / 2 * W(), y: (1 - v.y) / 2 * H(), behind };
    },
    before: () => camera.updateMatrixWorld(),
  });
  if (P) beforeRender.add(() => { if (!document.body.classList.contains('map-mode')) P.update(); });
}

/** The pointer machinery, for any view. project(mark) -> { x, y, behind } in screen pixels; near() -> zoomed in
    on the plots (pointers fade out); changed() is called when a tapped pointer opens or closes; onScreen(safeRect)
    -> the area where a landmark counts as seen (default: the safe rect). */
export function makePointers({ id, marks, project, near, changed, before, onScreen }) {
  marks = marks.filter(m => m.arrow !== false);   // a landmark can keep its label without an arrow
  if (!marks.length) return null;
  const box = document.createElement('div');
  box.id = id;
  box.className = 'lmkbox';
  box.setAttribute('aria-hidden', 'true');
  document.body.appendChild(box);
  const items = marks.map(m => {
    const el = document.createElement('div');
    el.className = 'lmk' + (/\broad\b/.test(m.cls) ? ' road' : '') + (/\bsite\b/.test(m.cls) ? ' site' : '') + (/\bmajor\b/.test(m.cls) ? ' major' + (/\bcollege\b/.test(m.cls) ? ' college' : '') : '') + (m.named ? ' named' : '');
    const short = esc((innerWidth < 900 && m.shortPhone) || m.short || m.text.split(' · ').pop()), full = esc(m.tap || m.text);   // arrow + travel time; the name on a tap
    el.innerHTML = `<i>${ARROW}</i>${m.icon ? `<b class="li">${m.icon}</b>` : ''}<span>${short}</span>`;   // icon: from neighbourhood.js
    box.appendChild(el);
    const it = { ...m, el, arrow: el.firstChild, w: 0, h: 0, shown: false, timer: 0 };
    const setText = open => { el.lastChild.innerHTML = open ? full : short; el.classList.toggle('open', open); it.w = 0; changed(); };
    el.addEventListener('click', e => {
      e.stopPropagation();
      if (m.onTap) return m.onTap();
      clearTimeout(it.timer);
      setText(true);
      it.timer = setTimeout(() => setText(false), OPEN_MS);
    });
    return it;
  });
  addEventListener('resize', () => items.forEach(it => { it.w = 0; }));
  const update = () => {
    // zoomed in on the plots: fade the pointers out (and back in when zooming out)
    const nr = !!near();
    if (box.classList.contains('near') !== nr) box.classList.toggle('near', nr);
    const S = safeRect();
    const cx = (S.l + S.r) / 2, cy = (S.t + S.b) / 2, W = VW(), H = VH();
    const out = [];
    before && before();
    for (const it of items) {
      const p = project(it);
      if (!p) { show(it, false); continue; }
      let { x, y } = p;
      const behind = p.behind;
      if (behind) { x = W - x; y = H - y; }                   // behind the camera: the projection is mirrored
      const V = onScreen ? onScreen(S) : S;   // (the map's own labels count as seen anywhere on the screen)
      const visible = !behind && x > V.l && x < V.r && y > V.t && y < V.b;
      if (visible) { show(it, false); continue; }
      if (!it.w) { it.el.style.display = 'flex'; it.w = it.el.offsetWidth; it.h = it.el.offsetHeight; }
      // where the line from the middle of the free area towards the landmark meets the edge of that area
      let dx = x - cx, dy = y - cy;
      if (behind && Math.hypot(dx, dy) < 1) dy = 1;
      // (the edge of the whole free area decides the side; the tag is then slid inside it, so a wide tag
      //  pointing up stays at the top instead of being pushed to a side)
      const hx = (S.r - S.l) / 2, hy = (S.b - S.t) / 2;
      const k = Math.min(hx / Math.abs(dx || 1e-6), hy / Math.abs(dy || 1e-6));
      const side = Math.abs(dx) * hy > Math.abs(dy) * hx ? 'v' : 'h';
      out.push({ it, x: cx + dx * k, y: cy + dy * k, ang: Math.atan2(dy, dx), side });
    }
    spread(out, S);
    for (const o of out) {
      show(o.it, true);
      o.it.el.style.transform = `translate(${Math.round(o.x - o.it.w / 2)}px, ${Math.round(o.y - o.it.h / 2)}px)`;
      o.it.arrow.style.transform = `rotate(${o.ang}rad)`;
    }
  };
  return { update, box };
}

function show(it, on) {
  if (it.shown === on) return;
  it.shown = on;
  it.el.style.display = on ? 'flex' : 'none';
  if (it.obj?.element) it.obj.element.style.opacity = on ? '0' : '';     // half-hidden under the buttons: the pointer stands in for it
}

/** pointers on the same edge must not overlap: push them apart along that edge */
function spread(list, S) {
  for (let pass = 0; pass < 16; pass++) {
    let moved = false;
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      const ox = (a.it.w + b.it.w) / 2 + 4 - Math.abs(a.x - b.x), oy = (a.it.h + b.it.h) / 2 + 4 - Math.abs(a.y - b.y);
      if (ox <= 0 || oy <= 0) continue;
      moved = true;
      if (a.side === 'v' && b.side === 'v') { const s = a.y <= b.y ? -1 : 1; a.y += (s * oy) / 2; b.y -= (s * oy) / 2; }
      else { const s = a.x <= b.x ? -1 : 1; a.x += (s * ox) / 2; b.x -= (s * ox) / 2; }
    }
    for (const o of list) {
      o.x = Math.min(S.r - o.it.w / 2, Math.max(S.l + o.it.w / 2, o.x));
      o.y = Math.min(S.b - o.it.h / 2, Math.max(S.t + o.it.h / 2, o.y));
    }
    if (!moved) break;
  }
  // still overlapping (more tags on one edge than fit side by side): the later one steps inwards, off the edge
  const cx = (S.l + S.r) / 2, cy = (S.t + S.b) / 2;
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j];
    const ox = (a.it.w + b.it.w) / 2 + 4 - Math.abs(a.x - b.x), oy = (a.it.h + b.it.h) / 2 + 4 - Math.abs(a.y - b.y);
    if (ox <= 3 || oy <= 3) continue;   // (a sliver left by the pushing above does not count)
    if (b.side === 'v') b.x += (b.x < cx ? 1 : -1) * ox; else b.y += (b.y < cy ? 1 : -1) * oy;
  }
}

/** the part of the screen not covered by the header, the top-right buttons and legend, the camera chips … */
export function safeRect() {
  const r = id => { const e = document.getElementById(id); if (!e || e.hidden || !e.offsetParent) return null; const b = e.getBoundingClientRect(); return b.width && b.height ? b : null; };
  const W = VW(), H = VH(), desk = innerWidth >= 900;
  let t = GAP, b = H - GAP, l = GAP, rgt = W - GAP;
  const top = r('top'), tr = r('tr'), dock = r('dock'), rot = r('rotBtn'), act = r('actions'), side = r('sheet'), mb = r('mapbar');
  if (desk) {
    if (top) t = Math.max(t, top.bottom + GAP);
    if (tr) t = Math.max(t, tr.bottom + GAP);
    if (side && !document.body.classList.contains('side-hidden')) l = Math.max(l, side.right + GAP);
    if (act) b = Math.min(b, act.top - GAP);
  } else {
    if (tr) t = Math.max(t, tr.bottom + GAP);
    else if (top) t = Math.max(t, top.bottom + GAP);
    if (rot) b = Math.min(b, rot.top - GAP);
    const fb = r('footbar'); if (fb) b = Math.min(b, fb.top - GAP);
    const pr = r('promoBtn'); if (pr) b = Math.min(b, pr.top - GAP);   // the 30% badge, bottom left
  }
  if (dock) b = Math.min(b, dock.top - GAP);
  if (mb) b = Math.min(b, mb.top - GAP);
  return { t, b, l, r: rgt };
}
