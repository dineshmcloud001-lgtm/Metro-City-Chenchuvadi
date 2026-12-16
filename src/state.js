// Shared app state and a tiny event bus.
const bus = new EventTarget();
export const on = (type, fn) => bus.addEventListener(type, e => fn(e.detail));
export const emit = (type, detail) => bus.dispatchEvent(new CustomEvent(type, { detail }));

export const S = {
  layout: null,
  project: null,
  map: null,
  landmarks: [],       // nearby villages / highway / railway with their distance (neighbourhood.js)
  nearby: null,        // surroundings.json: real roads, wind turbines … around the site (OpenStreetMap)
  status: {},          // { n: 'booked' | 'sold' | 'available' }
  hasStatus: false,
  mode: 'size',        // colour mode: facing | status | size
  sel: null,           // selected plot number
  mapOn: false,
  plotsByN: new Map(),
  qs: new URLSearchParams(location.search),
  isTouch: matchMedia('(pointer:coarse)').matches,
};

export const plot = n => S.plotsByN.get(n);
export const statusOf = n => S.status[n] || 'available';
export const isDesktop = () => innerWidth >= 900;

export const $ = id => document.getElementById(id);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
