import fs from 'fs';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
const [src, out] = process.argv.slice(2);
const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(src)), disableFontFace: true }).promise;
const page = await doc.getPage(1);
const ops = await page.getOperatorList();
const O = pdfjs.OPS, N = Object.fromEntries(Object.entries(O).map(([k, v]) => [v, k]));
const mul = (a, b) => [a[0]*b[0]+a[2]*b[1], a[1]*b[0]+a[3]*b[1], a[0]*b[2]+a[2]*b[3], a[1]*b[2]+a[3]*b[3], a[0]*b[4]+a[2]*b[5]+a[4], a[1]*b[4]+a[3]*b[5]+a[5]];
let dash = 0, ctm = [1,0,0,1,0,0], stack = [], color = '#000', lw = 1, pending = [];
const segs = [], fills = [], colorsSeen = {};
const P = (x, y) => [ctm[0]*x+ctm[2]*y+ctm[4], ctm[1]*x+ctm[3]*y+ctm[5]];
for (let i = 0; i < ops.fnArray.length; i++) {
  const f = ops.fnArray[i], a = ops.argsArray[i];
  if (f === O.save) stack.push({ ctm, color, lw, dash });
  else if (f === O.restore) ({ ctm, color, lw, dash } = stack.pop());
  else if (f === O.transform) ctm = mul(ctm, a);
  else if (f === O.setStrokeRGBColor || f === O.setStrokeColor) color = typeof a[0] === 'string' ? a[0] : '#' + a.slice(0,3).map(v => Math.round(v).toString(16).padStart(2,'0')).join('');
  else if (f === O.setLineWidth) lw = a[0];
  else if (f === O.setDash) dash = (a[0] && a[0].length) ? 1 : 0;
  else if (f === O.constructPath) {
    const [cmds, coords] = a; let k = 0, cur = null, start = null; const polys = []; let poly = null;
    for (const c of cmds) {
      if (c === O.moveTo) { cur = P(coords[k], coords[k+1]); k += 2; start = cur; poly = [cur]; polys.push(poly); }
      else if (c === O.lineTo) { const p = P(coords[k], coords[k+1]); k += 2; poly.push(p); cur = p; }
      else if (c === O.curveTo) { const p = P(coords[k+4], coords[k+5]); k += 6; poly.push(p); cur = p; }
      else if (c === O.curveTo2 || c === O.curveTo3) { const p = P(coords[k+2], coords[k+3]); k += 4; poly.push(p); cur = p; }
      else if (c === O.rectangle) { const [x, y, w, h] = coords.slice(k, k+4); k += 4; poly = [P(x,y), P(x+w,y), P(x+w,y+h), P(x,y+h), P(x,y)]; polys.push(poly); }
      else if (c === O.closePath) { if (poly && start) poly.push(start); }
    }
    pending = polys;
  } else if (f === O.stroke || f === O.closeStroke || f === O.fillStroke || f === O.eoFillStroke) {
    colorsSeen[color] = (colorsSeen[color] || 0) + 1;
    for (const pl of pending) segs.push({ d: dash, c: color, w: lw * Math.hypot(ctm[0], ctm[1]), p: pl.map(([x, y]) => [+x.toFixed(3), +y.toFixed(3)]) });
    pending = [];
  } else if (f === O.fill || f === O.eoFill) { for (const pl of pending) fills.push({ c: color, p: pl }); pending = []; }
  else if (f === O.endPath) pending = [];
}
const tc = await page.getTextContent();
const texts = tc.items.filter(t => t.str.trim()).map(t => ({ s: t.str, x: +t.transform[4].toFixed(2), y: +t.transform[5].toFixed(2), h: +Math.hypot(t.transform[2], t.transform[3]).toFixed(2), a: +(Math.atan2(t.transform[1], t.transform[0]) * 180 / Math.PI).toFixed(1), w: +t.width.toFixed(2) }));
fs.writeFileSync(out, JSON.stringify({ view: page.view, segs, fills: fills.length, texts }));
console.log('paths', segs.length, 'fills', fills.length, 'texts', texts.length, 'colors', colorsSeen);
