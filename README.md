# Elevation Band Overlay

[![Downloads](https://img.shields.io/github/downloads/biochaos/elevationOverlay/total?label=extension%20downloads)](https://github.com/biochaos/elevationOverlay/releases)
[![Latest release](https://img.shields.io/github/v/release/biochaos/elevationOverlay)](https://github.com/biochaos/elevationOverlay/releases/latest)
[![License: AGPL-3.0](https://img.shields.io/github/license/biochaos/elevationOverlay)](LICENSE)

![Elevation band overlay with a radius limit](docs/screenshots/04-webapp.png)

Pick an elevation range and see every part of the map that falls within it. Optionally limit the result to a radius around
a point you choose, for example "terrain between 1,500 and 2,500 m within 15 km of the trailhead". Works anywhere in the world.

You can use it in two ways:

| | |
|---|---|
| **Web app** | Open it in your browser, nothing to install. |
| **Browser extension** | Adds the same overlay to the [RideWithGPS](https://ridewithgps.com) route planner. |

## Web app

**Access the web app: <https://biochaos.github.io/elevationOverlay/>**

- Drag and zoom the map; set a minimum and maximum elevation (meters or feet).
- Limit the highlight to a radius (km or miles) around a center: click **Set center...** and then click the map, or use
  **My location**. The center marker can be dragged.
- Search for a place, read the elevation under the cursor, and choose the overlay color, opacity and base map.
- The whole view (band, center, radius, colors, base map) is stored in the page address, so **Copy link to this view** shares it.

## Browser extension for RideWithGPS

![The overlay on the RideWithGPS route planner](docs/screenshots/01-band.png)

An unofficial add-on (not affiliated with RideWithGPS) for Chrome, Edge and other Chromium-based browsers (version 111 or newer).
It adds an "Elevation band" panel to the route planner map. Click its title to collapse or expand it, or drag the title to put the
panel anywhere on the page; its position and settings are remembered.

**Install**
1. Download `elevation-band-extension-v*.zip` from the [latest release](https://github.com/biochaos/elevationOverlay/releases/latest)
   and unzip it into a folder you will keep.
2. Open `chrome://extensions` (or `edge://extensions`) and turn on **Developer mode**.
3. Click **Load unpacked** and select the unzipped folder.
4. Open <https://ridewithgps.com/routes/new>. The panel appears at the top-left of the map.

More details, screenshots and known limitations: [extension/README.md](extension/README.md).

## Run it on your own machine

You need [Git](https://git-scm.com) and [Node.js](https://nodejs.org) (version 18 or newer).

```sh
git clone https://github.com/biochaos/elevationOverlay.git
cd elevationOverlay
npm install
npm run dev
```

Then open <http://localhost:5173> in your browser. `npm run build` produces a static copy of the web app in `dist/`, which you can
host on any static web host.

**Build the extension from source.** After the steps above, run `npm run build:ext`. Then in `chrome://extensions` (with Developer
mode on) click **Load unpacked** and select the repository's `extension/` folder.

## How it works

Everything runs in your browser; there is no server component. Elevation comes as map tiles that encode height in their pixel
colors ("Terrarium" encoding). The app downloads the tiles for the area in view, decodes them, and paints the pixels whose
elevation lies in your range.

- **Web app:** a [Leaflet](https://leafletjs.com) layer (`src/lib/bandLayer.ts`) draws the overlay tile by tile.
- **Extension:** RideWithGPS draws its map with MapLibre GL. A content script finds that map, adds an image layer under the labels,
  and re-renders it after every pan or zoom (`extension/src/`, using the shared `src/lib/region.ts`). Because this relies on
  RideWithGPS's page internals, a site update on their side can break it until it is adjusted.

## Data sources and privacy

- **Elevation:** [Mapterhorn](https://mapterhorn.com) by default (30 m worldwide, down to about 1 m where open lidar data exists), or
  AWS/Mapzen Terrain Tiles (about 30 m). Providers are listed in `src/lib/elevation.ts`.
- **Base maps (web app):** OpenStreetMap, OpenTopoMap, Esri World Imagery.
- No accounts or ads. The extension sends nothing to the author; the web app counts page views with the privacy-friendly
  [GoatCounter](https://www.goatcounter.com) (no cookies; the map position in the address is not sent). Details: [privacy policy](https://biochaos.github.io/elevationOverlay/privacy.html).

Found a bug or have an idea? Please [open an issue](https://github.com/biochaos/elevationOverlay/issues).
Maintainers: see [docs/MAINTAINING.md](docs/MAINTAINING.md) for releases and deployment.

## License

Copyright (C) 2026 biochaos. Licensed under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-only).
If you modify this software and run it as a network service, the AGPL requires you to offer your modified source to its users.

Third-party: [Leaflet](https://leafletjs.com) (BSD-2-Clause) is bundled in the web app. Map and elevation data come from
OpenStreetMap contributors, OpenTopoMap, Esri, [Mapterhorn](https://mapterhorn.com/attribution) and Mapzen/AWS Terrain Tiles under
their own terms; see the attributions shown on the map.
