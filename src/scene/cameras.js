// Camera presets (from layout.json), smooth moves, orbit, plot fly-to, 45° turns.
import * as THREE from 'three';
import { S, emit } from '../state.js';
import { camera, controls, addTicker, removeTicker, invalidate } from './renderer.js';

const V = a => new THREE.Vector3(a[0], a[1], a[2]);
let tween = null;

/** On tall (portrait) screens pull the camera back so the same area fits. */
function fit(pos, target, cap = 2.3) {
  const a = camera.aspect;
  if (a >= 1) return pos;
  const k = Math.min(cap, Math.max(1, 1 / a));
  return target.clone().add(pos.clone().sub(target).multiplyScalar(k));
}

/** Street-level presets only pull back a little, so they stay at eye height. */
const capFor = name => (name === 'entrance' ? 1.5 : 2.3);

export function moveTo(pos, target, secs = 1.6) {
  stopOrbit();
  const p0 = camera.position.clone(), t0 = controls.target.clone(), start = performance.now();
  if (tween) removeTicker(tween);
  tween = now => {
    const a = Math.min(1, (now - start) / (secs * 1000));
    const e = a < 0.5 ? 4 * a * a * a : 1 - Math.pow(-2 * a + 2, 3) / 2;
    camera.position.lerpVectors(p0, pos, e);
    controls.target.lerpVectors(t0, target, e);
    invalidate();
    if (a >= 1) { tween = null; return false; }
    return true;
  };
  addTicker(tween);
}

export function presetNames() { return Object.keys(S.layout.cameras || {}); }

export function go(name, secs) {
  const c = S.layout.cameras?.[name];
  if (!c) return;
  const t = V(c.target);
  moveTo(fit(V(c.pos), t, capFor(name)), t, secs);
  emit('camera', name);
}

export function jump(name) {
  const c = S.layout.cameras?.[name];
  if (!c) return;
  const t = V(c.target);
  controls.target.copy(t);
  camera.position.copy(fit(V(c.pos), t, capFor(name)));
  invalidate();
}

/** Close view of one plot, looking from the south-west so the number reads upright. */
export function flyToPlot(p) {
  const t = new THREE.Vector3(p.c[0], 0, p.c[1]);
  moveTo(fit(new THREE.Vector3(p.c[0] - 26, 42, p.c[1] + 40), t), t, 1.4);
}

/** Slide the view so the plot is the centre, keeping the angle; if far out, also come in closer. */
export function panToPlot(p, secs = 0.8) {
  const t = new THREE.Vector3(p.c[0], controls.target.y, p.c[1]);
  const off = camera.position.clone().sub(controls.target);
  const near = fit(new THREE.Vector3(0, 84, 0), new THREE.Vector3()).length() * 1.6;   // ≈ 2× the plot fly-to distance
  if (off.length() > near) off.setLength(near);
  moveTo(t.clone().add(off), t, secs);
}

/* ---- orbit (auto-rotate) ---- */
let orbitOn = false;
export function startOrbit() {
  if (tween) { removeTicker(tween); tween = null; }
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.7;
  orbitOn = true;
  invalidate();
  emit('orbit', true);
}
export function stopOrbit() {
  if (!orbitOn) return;
  controls.autoRotate = false;
  orbitOn = false;
  emit('orbit', false);
}
export const orbiting = () => orbitOn;

/** Turn the view about the target by deg degrees (the ⟳ rotate button). */
export function turn(deg) {
  const off = camera.position.clone().sub(controls.target);
  off.applyAxisAngle(new THREE.Vector3(0, 1, 0), (deg * Math.PI) / 180);
  moveTo(controls.target.clone().add(off), controls.target.clone(), 0.6);
}

/** Compass heading of the camera (0 = looking north). */
export function heading() {
  const d = new THREE.Vector3();
  camera.getWorldDirection(d);
  return (Math.atan2(d.x, -d.z) * 180) / Math.PI;
}
