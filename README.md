# myElevation

[![Downloads](https://img.shields.io/github/downloads/biochaos/elevationOverlay/total?label=extension%20downloads)](https://github.com/biochaos/elevationOverlay/releases)
[![Latest release](https://img.shields.io/github/v/release/biochaos/elevationOverlay)](https://github.com/biochaos/elevationOverlay/releases/latest)
[![License: AGPL-3.0](https://img.shields.io/github/license/biochaos/elevationOverlay)](LICENSE)

![Elevation band overlay with a radius limit](docs/screenshots/04-webapp.png)

**Access the web app: <https://biochaos.github.io/elevationOverlay/>**

Highlights every area of the map within an elevation band, optionally limited to a radius around a chosen point.
Fully client-side (Leaflet + TypeScript + Vite): elevation tiles are decoded in the browser, so nothing is precomputed.

## Run
```
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in dist/
```

## Features
- Drag/zoom map; min/max elevation (m or ft); radius (km or mi) around a center
- "Set center…" then click the map (marker is draggable); "My location"; place search
- Elevation readout under the cursor
- Whole view (band, center, radius, colors, base map) is stored in the URL hash — use "Copy link"

## Data
- Default: [Mapterhorn](https://mapterhorn.com) terrain tiles (global 30 m, up to 0.25–1 m where open lidar exists)
- Alternative: AWS/Mapzen Terrain Tiles (~30 m)
Providers live in `src/lib/elevation.ts`; add one by giving a URL template (Terrarium-encoded tiles).

## RideWithGPS extension (`extension/`)
Adds the same elevation-band overlay (with radius + click-to-set-center) to the RideWithGPS route planner / route pages.
```
npm run build:ext          # writes extension/content.js
```
Then in Chrome/Edge: `chrome://extensions` -> Developer mode -> **Load unpacked** -> select the `extension/` folder.
Open <https://ridewithgps.com/routes/new>; an "Elevation band" panel appears at the top-left of the map. Click its title to expand/collapse; drag the title to move it anywhere on the page (navbar, sidebars...) - the position is remembered.

How it works: RWGPS draws with MapLibre GL. A content script (page context) finds the live map instance through React internals,
adds an image source/layer (under the labels, above the base map) and re-renders it from the elevation tiles on every pan/zoom.
Settings persist in `localStorage`. While "Set center..." is active, map clicks are intercepted so no route point is added.
Because it relies on RWGPS page internals (React fiber lookup, a `_mapCol_` CSS-module class for panel placement) it may need
updating if they change their front end. Shared code lives in `src/lib/` (`elevation.ts`, `region.ts`).

## Packaging the extension
```
npm run pack:ext           # -> dist-ext/elevation-band-extension-v<version>.zip
```
The zip holds `manifest.json`, `content.js` and `icons/`; attach it to a GitHub release. Listing text and screenshots:
[extension/README.md](extension/README.md). Privacy policy: [public/privacy.html](public/privacy.html), served at
<https://biochaos.github.io/elevationOverlay/privacy.html>.

## Deploy (GitHub Pages)
Push to `main` on GitHub, set Settings → Pages → Source: "GitHub Actions". `.github/workflows/deploy.yml` does the rest.

## License
Copyright (C) 2026 biochaos. Licensed under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-only).
If you modify this software and run it as a network service, the AGPL requires you to offer your modified source to its users.

Third-party: [Leaflet](https://leafletjs.com) (BSD-2-Clause) is bundled in the web app. Map and elevation data come from
OpenStreetMap contributors, OpenTopoMap, Esri, [Mapterhorn](https://mapterhorn.com/attribution) and Mapzen/AWS Terrain Tiles under
their own terms; see the attributions shown on the map.
