# CAD → layout.json

These scripts turn the approved layout PDF (vector CAD export) and the client's plot table (Excel) into
`public/data/layout.json`. They were written for this layout, so expect to adjust the constants for
another project.

The `work/` folder keeps the traced intermediate files, so the last step can be re-run without
the PDF:

```bash
node build-layout.mjs work work/xl_plots.json ../../public/data
```

That command rewrites `layout.json` and writes `work/build-report.json`. Open the report and check
every place where the drawing and the Excel disagree: area, road width, or facing. Then run
`npm run validate` from the project root.

## Full pipeline (from the PDF)

Needs `npm i pdfjs-dist` in this folder and Python 3.

| Step | Command | Output |
|---|---|---|
| 1. Vector paths and text from the PDF | `node extract.mjs cad.pdf work/cad.json` | line segments and text in PDF points |
| 2. Closed faces (plots, roads, parks) with their labels | `node faces.mjs work/cad.json work/faces.json` | |
| 3. Site boundary (flood fill, road mouths closed at 18 pt) | `node boundary.mjs work/faces.json work/boundary.json 18` | |
| 4. Simplify the boundary | `node bclean.mjs work/faces.json work/boundary.json work/boundary2.json` | |
| 5. Remove small notches | `node bnotch.mjs work/faces.json work/boundary2.json work/boundary3.json` | |
| 6. Road centre lines and widths | `node roads.mjs work/faces.json work/boundary3.json work/roads.json` | |
| 7. Plot table, read by column letter | `python -I plots2json.py plots.xlsx work/xl_plots.json` | |
| 8. Build | `node build-layout.mjs work work/xl_plots.json ../../public/data` | `layout.json` and `work/build-report.json` |

## Constants in build-layout.mjs

- `K = 0.3898` metres per PDF point. This was checked against the written plot dimensions.
- `GPS`: four boundary corners → lat/lng, from the client intake. They are used to rotate the
  drawing to true north (φ = −0.613°). Keep them the same as `map.json`.
- `MAINROAD`: the public road along boundary vertices 12 → 14 (40 ft).
- How facing is chosen: the Excel facing is used when it matches a road edge at least 3 m long.
  Otherwise the drawing decides, and the report lists the plot.
