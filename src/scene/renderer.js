// Renderer, scene, camera, controls, lights and the render-on-demand loop.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { setAniso } from './textures.js';

export const LOW = matchMedia('(pointer:coarse)').matches || innerWidth < 900;

export let renderer, labelRenderer, scene, camera, controls, sun, root;
let dirty = true;
const tickers = new Set();

export const invalidate = () => { dirty = true; };
/** f(now) is called every frame until it returns false. */
export const addTicker = f => { tickers.add(f); dirty = true; };
export const removeTicker = f => tickers.delete(f);
export const updateShadows = () => { if (renderer) { renderer.shadowMap.needsUpdate = true; dirty = true; } };

export function initRenderer(el, site) {
  renderer = new THREE.WebGLRenderer({
    antialias: !(LOW && devicePixelRatio > 2.2),
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, LOW ? 1.5 : 2));
  fullPR = curPR = renderer.getPixelRatio();
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  setAniso(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  el.appendChild(renderer.domElement);

  labelRenderer = new CSS2DRenderer();
  labelRenderer.setSize(innerWidth, innerHeight);
  Object.assign(labelRenderer.domElement.style, { position: 'absolute', top: '0', left: '0', pointerEvents: 'none' });
  el.appendChild(labelRenderer.domElement);

  const R = site.radius;
  scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xcfe3ef, R * 2.4, R * 7.5);   // the far wind turbines fade into the haze

  // sky dome
  {
    const g = new THREE.SphereGeometry(R * 8, 32, 16), col = [], p = g.attributes.position;
    const top = new THREE.Color(0x6fa8dc), hor = new THREE.Color(0xe4eef4);
    for (let i = 0; i < p.count; i++) {
      const t = Math.max(0, p.getY(i) / (R * 8));
      const c = hor.clone().lerp(top, Math.pow(t, 0.6));
      col.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    scene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })));
  }

  camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 1, R * 20);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minDistance = 10;
  controls.maxDistance = R * 5;
  controls.screenSpacePanning = false;
  // Touch: one finger moves; two fingers pinch to zoom and twist to turn, as on the Google map (no tilt).
  controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
  controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
  controls.addEventListener('change', invalidate);
  twistToTurn(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xdfefff, 0x6b7a4a, 0.95));
  sun = new THREE.DirectionalLight(0xfff1dc, 2.1);
  sun.position.set(site.cx - R * 0.8, R * 1.1, site.cz + R * 0.6);
  sun.target.position.set(site.cx, 0, site.cz);
  sun.castShadow = true;
  const sm = LOW ? 2048 : 4096;
  sun.shadow.mapSize.set(sm, sm);
  const sh = R * 1.15;
  Object.assign(sun.shadow.camera, { left: -sh, right: sh, top: sh, bottom: -sh, near: 10, far: R * 4 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.4;
  scene.add(sun, sun.target);

  root = new THREE.Group();
  scene.add(root);

  addEventListener('resize', resize);
  requestAnimationFrame(frame);
  return { renderer, scene, camera, controls };
}

let viewOffsetFn = null;
/** fn() -> [dx, dy] pixel shift of the view centre (keeps the subject clear of bottom sheets). */
export const setViewOffsetFn = fn => { viewOffsetFn = fn; resize(); };

export function resize() {
  if (!renderer) return;
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h);
  labelRenderer.setSize(w, h);
  camera.aspect = w / h;
  camera.fov = w / h < 1 ? 55 : 45;
  const [dx, dy] = viewOffsetFn ? viewOffsetFn() : [0, 0];
  dx || dy ? camera.setViewOffset(w, h, dx, dy, w, h) : camera.clearViewOffset();
  camera.updateProjectionMatrix();
  dirty = true;
}

let paused = false;
export const pauseRendering = v => { paused = v; if (!v) dirty = true; };
export const beforeRender = new Set();

/* Depth precision: with the near plane fixed at 1 m, a view from 1.5 km away can only tell surfaces ~13 cm apart,
   so the roads, shoulders and water lying a few cm above the ground fought with it and flickered while moving.
   The near plane now follows the zoom (as far out as is safe for the camera's height), which keeps the depth
   steps around a millimetre at every distance. */
function fitNear() {
  const d = camera.position.distanceTo(controls.target);
  const n = Math.min(80, Math.max(0.3, Math.min(d * 0.05, Math.max(1, camera.position.y) * 0.5)));
  if (Math.abs(n - camera.near) > camera.near * 0.15) { camera.near = n; camera.updateProjectionMatrix(); }
}

/* Smooth on slower devices: if frames take too long while the view is moving, draw with fewer pixels during
   the move (never below 1 pixel per screen pixel), then redraw at full sharpness as soon as the view is still. */
let fullPR = 1, movePR = 0, curPR = 1, lastDraw = 0, slow = 0, stillSince = 0;
function setPR(pr) { if (pr !== curPR) { curPR = pr; renderer.setPixelRatio(pr); labelRenderer.setSize(innerWidth, innerHeight); } }

function frame(t) {
  requestAnimationFrame(frame);
  if (paused) return;
  let active = false;
  for (const f of tickers) { if (f(t) === false) tickers.delete(f); else active = true; }
  const moved = controls.update();
  const moving = moved || active;
  if (moving) {
    if (movePR && curPR !== movePR) setPR(movePR);
    const dt = t - lastDraw;
    if (lastDraw && dt < 200) {
      slow = dt > 26 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 10 && curPR > 1) { movePR = Math.max(1, Math.round((curPR - 0.25) * 4) / 4); setPR(movePR); slow = 0; }
    }
    stillSince = 0;
  } else if (curPR !== fullPR) {
    if (!stillSince) stillSince = t;
    else if (t - stillSince > 250) { setPR(fullPR); dirty = true; }
  }
  if (moving || dirty) {
    dirty = false;
    lastDraw = t;
    fitNear();
    beforeRender.forEach(f => f());
    renderer.render(scene, camera);
    labelRenderer.render(scene, camera);
  }
}

/** A CSS label in 3D. cls: extra class names; maxDist: hide when the camera is further away. */
export function label(text, cls, pos, maxDist = Infinity) {
  const d = document.createElement('div');
  d.className = 'lbl ' + (cls || '');
  d.textContent = text;
  const o = new CSS2DObject(d);
  o.position.copy(pos);
  o.userData.maxDist = maxDist;
  return o;
}

/** Two-finger twist turns the view about its centre, the way the fingers turn (like Google Maps).
 *  Nothing turns until the twist passes ~7°, so a plain pinch-to-zoom does not turn the view. */
function twistToTurn(el) {
  const pts = new Map(), Y = new THREE.Vector3(0, 1, 0), START = 0.12;
  let last = null, total = 0, turning = false;
  const angle = () => { const [a, b] = [...pts.values()]; return Math.atan2(b.y - a.y, b.x - a.x); };
  const reset = () => { last = pts.size === 2 ? angle() : null; total = 0; turning = false; };
  el.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); reset(); });
  el.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    p.x = e.clientX; p.y = e.clientY;
    if (pts.size !== 2 || last == null) return;
    const a = angle();
    let d = a - last;
    last = a;
    d = Math.atan2(Math.sin(d), Math.cos(d));   // keep within ±180°
    if (!turning) { total += d; if (Math.abs(total) < START) return; turning = true; d = total; }
    const off = camera.position.clone().sub(controls.target).applyAxisAngle(Y, d);
    camera.position.copy(controls.target).add(off);
    invalidate();
  });
  const up = e => { if (pts.delete(e.pointerId)) reset(); };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
}

/** Hide labels that are too far from the camera to be useful (checked before each render).
 *  A label with userData.maxZoom also hides until the view is zoomed in that close (camera to target, m). */
export function distanceCulling(group) {
  const v = new THREE.Vector3();
  let list = null, count = -1;   // the labels, collected once (walking the whole scene every frame was slow)
  beforeRender.add(() => {
    const zoom = camera.position.distanceTo(controls.target);
    if (!list || count !== group.children.length) {
      list = []; count = group.children.length;
      group.traverse(o => { if (o.isCSS2DObject && isFinite(o.userData.maxDist)) list.push(o); });
    }
    list.forEach(o => {
      o.getWorldPosition(v);
      const show = v.distanceTo(camera.position) < o.userData.maxDist && !(zoom >= o.userData.maxZoom);
      if (o.visible !== show) o.visible = show;
    });
  });
}
