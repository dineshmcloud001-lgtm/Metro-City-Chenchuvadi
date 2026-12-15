# Ground height grid for the satellite view

Google's 3D ground under the site slopes by a few metres. If the layout model sits at one flat height,
the higher parts of the site cover some plots. `map.json` → `ground` stores a height grid, and the
model, labels and boundary line follow it (`src/map/ground.js`).

Measure the grid again only if the GPS corners in `map.json` change a lot.

```sh
npm i --no-save puppeteer-core          # one-off; needs Google Chrome installed (or set CHROME=path)
npm run build && npx vite preview --port 4173 --strictPort    # a build, not the dev server
node tools/ground/sample.mjs "http://localhost:4173/?skip=1&calibrate" ground-samples.json 45
node tools/ground/grid.mjs ground-samples.json 20            # prints a summary only
node tools/ground/grid.mjs ground-samples.json 20 --write    # writes ground + groundAltitudeM into map.json
npm run validate
```

- `sample.mjs` opens the map from straight above (the view centres on `approxCenter`, and `RANGE` sets
  the camera distance, 700 m by default) and clicks a grid of points. At each click it records the
  latitude, longitude and height that Google returns. It takes about 8 minutes. The API key must
  allow `http://localhost:4173/*`.
- `grid.mjs` converts the samples to layout metres. Each grid point gets the median of the samples
  within about 25 m, so a single tree or dip doesn't skew it. It also sets `groundAltitudeM` to the
  median height inside the site.
- Samples at height 0 mean a click missed Google's 3D ground, and `grid.mjs` drops them. If
  most samples are 0, check that the page did not reload during the run.
