// Recover the MapLibre Map instance that RideWithGPS (a React app) keeps
// private, by searching the object graph reachable from the container
// element's React fiber. Heuristic: relies on React internals, so it may
// need updating if RideWithGPS changes how it builds the map.

export interface MlMap {
  getContainer(): HTMLElement;
  getCenter(): { lng: number; lat: number };
  getZoom(): number;
  getBounds(): { getWest(): number; getEast(): number; getNorth(): number; getSouth(): number };
  getCanvas(): HTMLCanvasElement;
  getStyle(): { layers: { id: string; type: string }[] };
  getSource(id: string): any;
  getLayer(id: string): unknown;
  addSource(id: string, spec: unknown): unknown;
  addLayer(spec: unknown, before?: string): unknown;
  removeLayer(id: string): unknown;
  removeSource(id: string): unknown;
  setLayoutProperty(layer: string, prop: string, v: unknown): unknown;
  setPaintProperty(layer: string, prop: string, v: unknown): unknown;
  unproject(p: [number, number]): { lng: number; lat: number };
  isStyleLoaded(): boolean;
  on(type: string, fn: (...a: any[]) => void): unknown;
  off(type: string, fn: (...a: any[]) => void): unknown;
}

const isMap = (o: any): o is MlMap =>
  o && typeof o === 'object' && typeof o.getCenter === 'function' && typeof o.addSource === 'function' &&
  typeof o.getContainer === 'function';

export function findMap(el: HTMLElement): MlMap | null {
  const keys = Object.getOwnPropertyNames(el).filter((k) => k.startsWith('__react'));
  const queue: any[] = keys.map((k) => (el as any)[k]);
  const seen = new Set<any>();
  let budget = 30000;
  while (queue.length && budget-- > 0) {
    const o = queue.shift();
    if (!o || typeof o !== 'object' || seen.has(o)) continue;
    seen.add(o);
    if (o instanceof Node && o !== el) continue;
    if (o === window || o === document) continue;
    if (isMap(o) && o.getContainer() === el) return o;
    let ks: string[];
    try { ks = Object.keys(o); } catch { continue; }
    for (const k of ks) {
      let v: any;
      try { v = o[k]; } catch { continue; }
      if (v && typeof v === 'object' && !seen.has(v)) queue.push(v);
    }
  }
  return null;
}
