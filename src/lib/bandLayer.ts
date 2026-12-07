import L from 'leaflet';
import { getBestTile, Provider } from './elevation';

export interface BandParams {
  minM: number;
  maxM: number;
  /** [lat, lng] or null */
  center: [number, number] | null;
  /** meters, or null for unlimited */
  radiusM: number | null;
  /** '#rrggbb' */
  color: string;
}

const EARTH_R = 6371008.8;
const TILE = 256;
const DEG = Math.PI / 180;

/**
 * Leaflet layer that paints every pixel whose elevation lies in [minM, maxM],
 * optionally restricted to a circle around `center`.
 */
export function createBandLayer(getParams: () => BandParams, getProvider: () => Provider): L.GridLayer {
  const layer = new L.GridLayer({ tileSize: TILE, opacity: 0.55, updateWhenZooming: false, keepBuffer: 2 });

  (layer as unknown as { createTile: L.GridLayer['createTile'] }).createTile = function (coords: L.Coords, done: L.DoneCallback) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = TILE;
    const params = getParams();
    const provider = getProvider();
    render(canvas, coords, params, provider).then(
      () => done(undefined, canvas),
      (e) => done(e, canvas),
    );
    return canvas;
  };
  return layer;
}

async function render(canvas: HTMLCanvasElement, c: L.Coords, p: BandParams, provider: Provider) {
  const { x, y, z } = c;
  const n = 2 ** z;
  const wrapX = ((x % n) + n) % n; // tiles repeat horizontally past the antimeridian
  if (y < 0 || y >= n) return;

  const centerLatR = p.center ? p.center[0] * DEG : 0;
  const centerLng = p.center ? p.center[1] : 0;

  const lngAt = (px: number) => (px / (TILE * n)) * 360 - 180;
  const latAt = (py: number) => Math.atan(Math.sinh(Math.PI * (1 - (2 * py) / (TILE * n)))) / DEG;

  const tile = await getBestTile(provider, z, wrapX, y);
  if (!tile) return;

  // Per-column / per-row source coordinates (bilinear) and distance terms.
  const S = tile.size;
  const colU0 = new Int32Array(TILE), colU1 = new Int32Array(TILE);
  const colF = new Float32Array(TILE);
  const rowV0 = new Int32Array(TILE), rowV1 = new Int32Array(TILE);
  const rowF = new Float32Array(TILE);
  const colSin2 = new Float64Array(TILE); // sin²(Δlng/2)
  const rowSin2 = new Float64Array(TILE); // sin²(Δlat/2)
  const rowCos = new Float64Array(TILE); // cos(lat)
  const cosC = Math.cos(centerLatR);

  for (let i = 0; i < TILE; i++) {
    const gx = (wrapX * TILE + i + 0.5) / (TILE * n);
    let u = (gx * 2 ** tile.z - tile.x) * S - 0.5;
    u = Math.min(S - 1, Math.max(0, u));
    colU0[i] = Math.floor(u);
    colU1[i] = Math.min(S - 1, colU0[i] + 1);
    colF[i] = u - colU0[i];

    const gy = (y * TILE + i + 0.5) / (TILE * n);
    let v = (gy * 2 ** tile.z - tile.y) * S - 0.5;
    v = Math.min(S - 1, Math.max(0, v));
    rowV0[i] = Math.floor(v);
    rowV1[i] = Math.min(S - 1, rowV0[i] + 1);
    rowF[i] = v - rowV0[i];

    if (p.center && p.radiusM != null) {
      // use the unwrapped x so distance is measured to the nearest world copy
      const lng = lngAt(x * TILE + i + 0.5);
      let dl = lng - centerLng;
      dl = ((((dl + 180) % 360) + 360) % 360) - 180;
      colSin2[i] = Math.sin((dl * DEG) / 2) ** 2;
      const lat = latAt(y * TILE + i + 0.5) * DEG;
      rowSin2[i] = Math.sin((lat - centerLatR) / 2) ** 2;
      rowCos[i] = Math.cos(lat);
    }
  }

  const useRadius = p.center != null && p.radiusM != null;
  const aMax = useRadius ? Math.sin(p.radiusM! / (2 * EARTH_R)) ** 2 : 0;

  const r = parseInt(p.color.slice(1, 3), 16);
  const g = parseInt(p.color.slice(3, 5), 16);
  const b = parseInt(p.color.slice(5, 7), 16);

  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(TILE, TILE);
  const out = img.data;
  const d = tile.data;
  const { minM, maxM } = p;

  for (let row = 0; row < TILE; row++) {
    const v0 = rowV0[row] * S, v1 = rowV1[row] * S, fv = rowF[row];
    const rowTerm = rowSin2[row];
    const rowK = cosC * rowCos[row];
    for (let col = 0; col < TILE; col++) {
      if (useRadius && rowTerm + rowK * colSin2[col] > aMax) continue;
      const u0 = colU0[col], u1 = colU1[col], fu = colF[col];
      const top = d[v0 + u0] * (1 - fu) + d[v0 + u1] * fu;
      const bot = d[v1 + u0] * (1 - fu) + d[v1 + u1] * fu;
      const e = top * (1 - fv) + bot * fv;
      if (e >= minM && e <= maxM) {
        const o = (row * TILE + col) * 4;
        out[o] = r;
        out[o + 1] = g;
        out[o + 2] = b;
        out[o + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}
