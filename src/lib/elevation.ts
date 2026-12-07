// Framework-agnostic elevation tile access. Kept free of Leaflet/DOM-UI code
// so it can later be reused by a browser extension.

export interface Provider {
  id: string;
  name: string;
  /** URL template with {z} {x} {y} */
  url: string;
  tileSize: number;
  /** Highest zoom to request; deeper zooms are upsampled from this level. */
  maxZoom: number;
  attribution: string;
}

export const PROVIDERS: Provider[] = [
  {
    id: 'mapterhorn',
    name: 'Mapterhorn (best available)',
    url: 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp',
    tileSize: 512,
    maxZoom: 17,
    attribution: '<a href="https://mapterhorn.com/attribution">Mapterhorn</a>',
  },
  {
    id: 'aws',
    name: 'AWS Terrain (~30 m)',
    url: 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
    tileSize: 256,
    maxZoom: 15,
    attribution: '<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Mapzen / AWS Terrain Tiles</a>',
  },
];

export interface ElevTile {
  z: number;
  x: number;
  y: number;
  size: number;
  /** elevation in meters, row-major size*size */
  data: Float32Array;
}

const MAX_CACHE = 160;
const cache = new Map<string, Promise<ElevTile | null>>();
const missing = new Set<string>(); // keys known to be 404

function key(p: Provider, z: number, x: number, y: number) {
  return `${p.id}/${z}/${x}/${y}`;
}

async function loadTile(p: Provider, z: number, x: number, y: number): Promise<ElevTile | null> {
  const url = p.url.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y));
  let res: Response;
  try {
    res = await fetch(url, { mode: 'cors' });
  } catch {
    return null;
  }
  if (!res.ok) {
    if (res.status === 404 || res.status === 403) missing.add(key(p, z, x, y));
    return null;
  }
  const bmp = await createImageBitmap(await res.blob(), {
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
  });
  const size = bmp.width;
  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0);
  bmp.close();
  const px = ctx.getImageData(0, 0, size, size).data;
  const data = new Float32Array(size * size);
  // Terrarium: meters = (R * 256 + G + B / 256) - 32768
  for (let i = 0, j = 0; i < data.length; i++, j += 4) {
    data[i] = px[j] * 256 + px[j + 1] + px[j + 2] / 256 - 32768;
  }
  return { z, x, y, size, data };
}

function getTile(p: Provider, z: number, x: number, y: number): Promise<ElevTile | null> {
  const k = key(p, z, x, y);
  const hit = cache.get(k);
  if (hit) {
    // refresh LRU position
    cache.delete(k);
    cache.set(k, hit);
    return hit;
  }
  const prom = loadTile(p, z, x, y);
  cache.set(k, prom);
  if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value!);
  return prom;
}

/**
 * Best available elevation tile covering map tile (z,x,y): the deepest tile
 * up to provider.maxZoom, walking up the pyramid when a regional tile is
 * missing (the global base layer always exists at low zoom).
 */
export async function getBestTile(p: Provider, z: number, x: number, y: number): Promise<ElevTile | null> {
  let ez = Math.min(z, p.maxZoom);
  while (ez >= 0) {
    const d = z - ez;
    const tx = x >> d;
    const ty = y >> d;
    // skip levels we already know are absent
    if (!missing.has(key(p, ez, tx, ty))) {
      const t = await getTile(p, ez, tx, ty);
      if (t) return t;
    }
    ez--;
  }
  return null;
}

/** Bilinear sample at web-mercator world fraction (fx, fy in 0..1). */
export function sampleAt(t: ElevTile, fx: number, fy: number): number {
  const n = 2 ** t.z;
  const S = t.size;
  const clamp = (v: number) => Math.min(S - 1, Math.max(0, v));
  const u = clamp((fx * n - t.x) * S - 0.5);
  const v = clamp((fy * n - t.y) * S - 0.5);
  const u0 = Math.floor(u), v0 = Math.floor(v);
  const u1 = Math.min(S - 1, u0 + 1), v1 = Math.min(S - 1, v0 + 1);
  const fu = u - u0, fv = v - v0;
  const d = t.data;
  const top = d[v0 * S + u0] * (1 - fu) + d[v0 * S + u1] * fu;
  const bot = d[v1 * S + u0] * (1 - fu) + d[v1 * S + u1] * fu;
  return top * (1 - fv) + bot * fv;
}

export function lngLatToWorld(lng: number, lat: number): [number, number] {
  const fx = (lng + 180) / 360;
  const s = Math.sin((lat * Math.PI) / 180);
  const fy = 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
  return [fx, fy];
}

export function worldToLngLat(fx: number, fy: number): [number, number] {
  return [fx * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - 2 * fy))) * 180) / Math.PI];
}

/** Elevation in meters at a point, using the best tile at roughly this zoom. */
export async function lookupElevation(p: Provider, lat: number, lng: number, zoom: number): Promise<number | null> {
  const z = Math.max(0, Math.min(Math.round(zoom), p.maxZoom));
  const [fx, fy] = lngLatToWorld(lng, lat);
  const n = 2 ** z;
  const t = await getBestTile(p, z, Math.floor(fx * n), Math.floor(fy * n));
  return t ? sampleAt(t, fx, fy) : null;
}
