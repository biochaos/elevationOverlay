# Elevation Band Overlay (for RWGPS)

*Unofficial - not affiliated with or endorsed by RideWithGPS.*

[![Downloads](https://img.shields.io/github/downloads/biochaos/elevationOverlay/total?label=downloads)](https://github.com/biochaos/elevationOverlay/releases/latest)

**See at a glance where the terrain sits between two elevations** - right on the RideWithGPS route planner map.

Planning a ride that stays below 1,500 m? Hunting for the 6,000-8,000 ft foothill band near home? Want to know what is
within 20 miles of a town *and* in a given altitude range? Enter an elevation range and the matching terrain is highlighted
on the map. Pan and zoom as usual; the overlay follows.

![Elevation band highlighted on the planner map](../docs/screenshots/01-band.png)

## Features
- **Elevation band:** highlight everything between a minimum and maximum elevation (meters or feet).
- **Radius limit:** restrict the highlight to a circle around a point you click on the map ("Set center..."), or around the
  current map center. The dashed circle shows the limit (miles or kilometers).
- **Real terrain detail:** uses open elevation data (Mapterhorn) that is 30 m worldwide and down to about 1 m where
  government lidar is available; pick AWS Terrain Tiles as an alternative.
- **Stays out of the way:** a small panel you can collapse and **drag anywhere on the page** (even into the navbar). Its
  position and settings are remembered, and it keeps its relative position when you resize the window.
- Choose the color and opacity of the overlay.

![Radius limit around a chosen point](../docs/screenshots/02-radius.png)

![Collapsed panel parked in the navbar](../docs/screenshots/03-navbar.png)

## Install (from the zip)
1. Download `elevation-band-extension-vX.Y.Z.zip` from the GitHub release and unzip it to a folder you will keep.
2. Open `chrome://extensions` (or `edge://extensions`) and switch on **Developer mode**.
3. Click **Load unpacked** and select the unzipped folder.
4. Open <https://ridewithgps.com/routes/new> - the "Elevation band" panel appears at the top-left of the map.

Needs Chrome/Edge 111 or newer (Chromium-based browsers).

## Privacy
No accounts, no analytics, no data sent to the developer. The only network traffic is fetching elevation map tiles from
Mapterhorn (or AWS). See the [privacy policy](https://biochaos.github.io/elevationOverlay/privacy.html).

## Limitations
- RideWithGPS can change its page at any time; because the extension hooks into their map, an update on their side may break
  it until it is adjusted.
- The overlay re-renders after each pan or zoom, so newly revealed edges are briefly blank while dragging.
- Elevation data is a terrain model: it does not include bridges, tunnels or buildings.

Part of the [elevationOverlay](https://github.com/biochaos/elevationOverlay) project, which also has a standalone web app you can
use without installing anything: **[Access the web app](https://biochaos.github.io/elevationOverlay/)**.

Licensed under the [AGPL-3.0](../LICENSE). Copyright (C) 2026 biochaos.
