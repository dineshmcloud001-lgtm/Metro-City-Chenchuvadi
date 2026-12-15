// Sample Google 3D-tile ground heights over the site: top-down camera, click a screen grid, record gmp-click positions.
// usage: node tools/ground/sample.mjs <site url with ?skip=1&calibrate> <out.json> [step px]
// Needs Chrome and puppeteer-core (npm i --no-save puppeteer-core). Set CHROME to Chrome's path if it is elsewhere.
// Serve a build (npm run build && npx vite preview), not the dev server: a reload mid-run spoils the samples.
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const MAP = JSON.parse(fs.readFileSync(new URL('../../public/data/map.json', import.meta.url)));
const [LAT, LNG] = MAP.approxCenter, ALT = +MAP.groundAltitudeM || 0, RANGE = +process.env.RANGE || 700;
const [url, out, step = '50'] = process.argv.slice(2);
const W = 1600, H = 1200, S = +step;
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'],
});
const page = await browser.newPage();
await page.setViewport({ width: W, height: H });
await page.goto(url, { waitUntil: 'networkidle0', timeout: 90000 });
await page.waitForFunction(() => document.querySelector('gmp-map-3d'), { timeout: 60000 });
await new Promise(r => setTimeout(r, 6000));
await page.evaluate(c => {
  const m = document.querySelector('gmp-map-3d');
  [...m.children].forEach(c => c.remove());                       // model, labels, line: clicks must hit the ground
  for (const el of document.body.querySelectorAll('body > *')) if (!el.contains(m)) el.style.display = 'none';
  let p = m.parentElement; while (p && p !== document.body) { p.style.cssText += ';position:fixed;inset:0;width:100vw;height:100vh;display:block;z-index:9999'; p = p.parentElement; }
  m.center = { lat: c[0], lng: c[1], altitude: c[2] }; m.range = c[3]; m.tilt = 0; m.heading = 0;
  window.__h = []; m.addEventListener('gmp-click', e => { const p = e.position; p && window.__h.push([p.lat, p.lng, p.altitude]); });
}, [LAT, LNG, ALT, RANGE]);
await new Promise(r => setTimeout(r, 15000));
await page.screenshot({ path: out.replace(/\.json$/, '.png') });
let k = 0;
for (let y = S / 2; y < (+process.env.ROWS ? S * +process.env.ROWS : H); y += S) for (let x = S / 2; x < W; x += S) {
  if (x > W - 100 || x < 60) continue;   // Google's map controls sit in the corners: clicking one spoils every later sample
  k++;
  // a tiny camera change before each click makes Google redraw; on a still frame the click misses the 3D ground (height 0)
  await page.evaluate((k, c) => { const m = document.querySelector('gmp-map-3d'); m.center = { lat: c[0], lng: c[1], altitude: c[2] }; m.range = c[3] + (k % 2) * 0.01; m.tilt = 0; m.heading = 0; }, k, [LAT, LNG, ALT, RANGE]);
  await new Promise(r => setTimeout(r, 300));
  await page.mouse.click(x, y);
  await new Promise(r => setTimeout(r, 300));
}
await new Promise(r => setTimeout(r, 1500));
const h = await page.evaluate(() => window.__h);
fs.writeFileSync(out, JSON.stringify(h));
console.log('samples', h.length);
await browser.close();
