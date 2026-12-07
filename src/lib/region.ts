// Renders the elevation band for an arbitrary web-mercator rectangle into an
// ImageData. Used by the browser extension (which draws onto someone else's
// map); has no Leaflet/DOM dependency apart from ImageData.
import { ElevTile, Provider, getBestTile } from './elevation';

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

export interface RegionSpec {
  /** web-mercator world fractions (0..1 spans the world; x may fall outside to wrap) */
  fx0: number;
  fy0: number;
  fx1: number;
  fy1: number;
  width: number;
  height: number;
  /** zoom of the tiles to sample from */
  tileZoom: number;
}

const EARTH_R = 6371008.8;
const DEG = Math.PI / 180;

export async function renderBandRegion(
  spec: RegionSpec,
  p: BandParams,
  provider: Provider,
  isStale: () => boolean = () => false,
): Promise<ImageData | null> {
  const { fx0, fy0, fx1, fy1, width: W, height: H, tileZoom: z } = spec;
  const n = 2 ** z;

  // Fetch every tile covering the region (plus the 1px bilinear neighbour).
  const txMin = Math.floor(fx0 * n), txMax = Math.floor(fx1 * n);
  const tyMin = Math.max(0, Math.floor(fy0 * n)), tyMax = Math.min(n - 1, Math.floor(fy1 * n));
  const tiles = new Map<string, ElevTile | null>();
  const jobs: Promise<void>[] = [];
  for (let ty = tyMin; ty <= tyMax; ty++) {
    for (let tx = txMin; tx <= txMax; tx++) {
      const wx = ((tx % n) + n) % n;
      jobs.push(getBestTile(provider, z, wx, ty).then((t) => void tiles.set(`${wx}/${ty}`, t)));
    }
  }
  await Promise.all(jobs);
  if (isStale()) return null;

  // Per-column world x (wrapped) and lng terms; per-row world y and lat terms.
  const colFx = new Float64Array(W);
  const rowFy = new Float64Array(H);
  const colTx = new Int32Array(W);
  const rowTy = new Int32Array(H);
  const colSin2 = new Float64Array(W);
  const rowSin2 = new Float64Array(H);
  const rowCos = new Float64Array(H);

  const useRadius = p.center != null && p.radiusM != null;
  const cLat = p.center ? p.center[0] * DEG : 0;
  const cLng = p.center ? p.center[1] : 0;
  const cosC = Math.cos(cLat);
  const aMax = useRadius ? Math.sin(p.radiusM! / (2 * EARTH_R)) ** 2 : 0;

  for (let i = 0; i < W; i++) {
    const fx = fx0 + ((i + 0.5) / W) * (fx1 - fx0);
    const wrapped = fx - Math.floor(fx);
    colFx[i] = wrapped;
    colTx[i] = Math.min(n - 1, Math.floor(wrapped * n));
    if (useRadius) {
      let dl = fx * 360 - 180 - cLng;
      dl = ((((dl + 180) % 360) + 360) % 360) - 180;
      colSin2[i] = Math.sin((dl * DEG) / 2) ** 2;
    }
  }
  for (let j = 0; j < H; j++) {
    const fy = fy0 + ((j + 0.5) / H) * (fy1 - fy0);
    rowFy[j] = fy;
    rowTy[j] = Math.min(n - 1, Math.max(0, Math.floor(fy * n)));
    if (useRadius) {
      const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * fy)));
      rowSin2[j] = Math.sin((lat - cLat) / 2) ** 2;
      rowCos[j] = Math.cos(lat);
    }
  }

  const r = parseInt(p.color.slice(1, 3), 16);
  const g = parseInt(p.color.slice(3, 5), 16);
  const b = parseInt(p.color.slice(5, 7), 16);
  const img = new ImageData(W, H);
  const out = img.data;
  const { minM, maxM } = p;

  for (let j = 0; j < H; j++) {
    if (j % 128 === 0 && isStale()) return null;
    if (rowFy[j] < 0 || rowFy[j] > 1) continue;
    const ty = rowTy[j];
    const rowTerm = rowSin2[j];
    const rowK = cosC * rowCos[j];
    for (let i = 0; i < W; i++) {
      if (useRadius && rowTerm + rowK * colSin2[i] > aMax) continue;
      const t = tiles.get(`${colTx[i]}/${ty}`);
      if (!t) continue;
      const S = t.size;
      const scale = 2 ** t.z;
      let u = (colFx[i] * scale - t.x) * S - 0.5;
      let v = (rowFy[j] * scale - t.y) * S - 0.5;
      u = u < 0 ? 0 : u > S - 1 ? S - 1 : u;
      v = v < 0 ? 0 : v > S - 1 ? S - 1 : v;
      const u0 = u | 0, v0 = v | 0;
      const u1 = u0 + 1 < S ? u0 + 1 : u0, v1 = v0 + 1 < S ? v0 + 1 : v0;
      const fu = u - u0, fv = v - v0;
      const d = t.data;
      const top = d[v0 * S + u0] * (1 - fu) + d[v0 * S + u1] * fu;
      const bot = d[v1 * S + u0] * (1 - fu) + d[v1 * S + u1] * fu;
      const e = top * (1 - fv) + bot * fv;
      if (e >= minM && e <= maxM) {
        const o = (j * W + i) * 4;
        out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = 255;
      }
    }
  }
  return img;
}
