# myElevation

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

## Deploy (GitHub Pages)
Push to `main` on GitHub, set Settings → Pages → Source: "GitHub Actions". `.github/workflows/deploy.yml` does the rest.
