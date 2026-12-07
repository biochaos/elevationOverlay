import { PROVIDERS, worldToLngLat, lngLatToWorld } from '../../src/lib/elevation';
import { BandParams, renderBandRegion } from '../../src/lib/region';
import { findMap, MlMap } from './findMap';
import { PANEL_CSS, PANEL_HTML } from './panel';

const M_PER_FT = 0.3048;
const M_PER_MI = 1609.344;
const IMG_SRC = 'elevband-img';
const IMG_LAYER = 'elevband-img-layer';
const GEO_SRC = 'elevband-geo';
const CIRCLE_LAYER = 'elevband-circle';
const STORE = 'elevband-settings';
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

interface PanelPos { r: boolean; b: boolean; x: number; y: number }

interface Settings {
  on: boolean;
  minM: number;
  maxM: number;
  unit: 'm' | 'ft';
  rUnit: 'km' | 'mi';
  radiusM: number;
  radiusOn: boolean;
  center: [number, number] | null;
  color: string;
  opacity: number;
  provider: string;
  collapsed: boolean;
  /** panel placement: anchored to the nearer window edge on each axis, `x`/`y` = distance from that edge in px.
   *  null = default spot over the map */
  vpos: PanelPos | null;
}
const DEFAULTS: Settings = {
  on: true, minM: 500, maxM: 1000, unit: 'm', rUnit: 'km', radiusM: 25000, radiusOn: false,
  center: null, color: '#e8312f', opacity: 0.55, provider: 'mapterhorn', collapsed: true, vpos: null,
};

let st: Settings = { ...DEFAULTS };
try { st = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(STORE) || '{}') }; } catch { /* keep defaults */ }
// earlier builds stored [x, y] (px, then window fractions); convert to edge-anchored placement
if (Array.isArray(st.vpos)) {
  const [a, b] = st.vpos as unknown as [number, number];
  const l = a <= 1 ? a * window.innerWidth : a, t = b <= 1 ? b * window.innerHeight : b;
  st.vpos = { r: l + 75 > window.innerWidth / 2, b: t + 20 > window.innerHeight / 2, x: 0, y: 0 };
  st.vpos.x = st.vpos.r ? Math.max(0, window.innerWidth - l - 150) : l;
  st.vpos.y = st.vpos.b ? Math.max(0, window.innerHeight - t - 40) : t;
}
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(st)); } catch { /* ignore */ } };

const provider = () => PROVIDERS.find((p) => p.id === st.provider) ?? PROVIDERS[0];
const params = (): BandParams => ({
  minM: st.minM, maxM: st.maxM, center: st.center,
  radiusM: st.radiusOn && st.center ? st.radiusM : null, color: st.color,
});

// ---------- current map ----------
let map: MlMap | null = null;
let seq = 0;
let currentUrl: string | null = null;
let refreshTimer = 0;

function firstSymbolLayer(m: MlMap): string | undefined {
  return m.getStyle().layers.find((l) => l.type === 'symbol')?.id;
}

function circlePolygon(lat: number, lng: number, radiusM: number) {
  const pts: [number, number][] = [];
  const R = 6371008.8, d = radiusM / R, la = (lat * Math.PI) / 180, lo = (lng * Math.PI) / 180;
  for (let i = 0; i <= 120; i++) {
    const b = (i / 120) * 2 * Math.PI;
    const la2 = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(b));
    const lo2 = lo + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(la2));
    pts.push([(lo2 * 180) / Math.PI, (la2 * 180) / Math.PI]);
  }
  return pts;
}

/** (Re)create our sources/layers; safe to call repeatedly (style swaps wipe them). */
function ensureLayers(m: MlMap): boolean {
  try {
    if (!m.getSource(IMG_SRC)) {
      m.addSource(IMG_SRC, { type: 'image', url: BLANK, coordinates: [[-1, 1], [1, 1], [1, -1], [-1, -1]] });
      currentUrl = null;
    }
    if (!m.getLayer(IMG_LAYER)) {
      m.addLayer(
        { id: IMG_LAYER, type: 'raster', source: IMG_SRC,
          paint: { 'raster-opacity': st.opacity, 'raster-fade-duration': 0 },
          layout: { visibility: st.on ? 'visible' : 'none' } },
        firstSymbolLayer(m),
      );
    }
    if (!m.getSource(GEO_SRC)) m.addSource(GEO_SRC, { type: 'geojson', data: emptyGeo() });
    if (!m.getLayer(CIRCLE_LAYER)) {
      m.addLayer({ id: CIRCLE_LAYER, type: 'line', source: GEO_SRC, paint: { 'line-color': '#222', 'line-width': 2, 'line-dasharray': [3, 2] } });
    }
    return true;
  } catch {
    return false;
  }
}

function emptyGeo() { return { type: 'FeatureCollection', features: [] as unknown[] }; }

function updateGeo(m: MlMap) {
  const src = m.getSource(GEO_SRC);
  if (!src) return;
  const features: unknown[] = [];
  if (st.on && st.center && st.radiusOn) {
    features.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: circlePolygon(st.center[0], st.center[1], st.radiusM) } });
  }
  src.setData({ type: 'FeatureCollection', features });
}

async function render(m: MlMap) {
  const my = ++seq;
  if (!st.on) return;
  const src = m.getSource(IMG_SRC);
  if (!src || typeof src.updateImage !== 'function') return;

  const b = m.getBounds();
  const [fxW, fyN] = lngLatToWorld(b.getWest(), Math.min(85.05, b.getNorth()));
  let [fxE, fyS] = lngLatToWorld(b.getEast(), Math.max(-85.05, b.getSouth()));
  let fxW2 = fxW;
  if (fxE < fxW2) fxE += 1; // view spans the antimeridian
  // margin so small pans don't expose uncovered edges before the re-render
  const mx = (fxE - fxW2) * 0.25, my2 = (fyS - fyN) * 0.25;
  const fx0 = fxW2 - mx, fx1 = fxE + mx;
  const fy0 = Math.max(0, fyN - my2), fy1 = Math.min(1, fyS + my2);

  const zoom = m.getZoom();
  const ppw = 512 * 2 ** zoom; // css px per world width (MapLibre zoom is based on 512px tiles)
  let W = Math.max(1, Math.round((fx1 - fx0) * ppw));
  let H = Math.max(1, Math.round((fy1 - fy0) * ppw));
  const k = Math.min(1, 2600 / Math.max(W, H));
  W = Math.max(1, Math.round(W * k));
  H = Math.max(1, Math.round(H * k));

  const img = await renderBandRegion(
    { fx0, fy0, fx1, fy1, width: W, height: H, tileZoom: Math.max(0, Math.min(20, Math.round(zoom + Math.log2(512 / provider().tileSize)))) },
    params(), provider(), () => my !== seq,
  );
  if (!img || my !== seq) return;

  const canvas = new OffscreenCanvas(W, H);
  canvas.getContext('2d')!.putImageData(img, 0, 0);
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  if (my !== seq) return;

  const [wl, nl] = worldToLngLat(fx0, fy0);
  const [el, sl] = worldToLngLat(fx1, fy1);
  const url = URL.createObjectURL(blob);
  try {
    src.updateImage({ url, coordinates: [[wl, nl], [el, nl], [el, sl], [wl, sl]] });
  } catch { URL.revokeObjectURL(url); return; }
  const old = currentUrl;
  currentUrl = url;
  if (old) setTimeout(() => URL.revokeObjectURL(old), 3000);
}

function refresh(delay = 150) {
  clearTimeout(refreshTimer);
  refreshTimer = window.setTimeout(() => {
    if (!map) return;
    if (!ensureLayers(map)) return;
    updateGeo(map);
    map.setLayoutProperty(IMG_LAYER, 'visibility', st.on ? 'visible' : 'none');
    map.setPaintProperty(IMG_LAYER, 'raster-opacity', st.opacity);
    void render(map);
  }, delay);
}

// ---------- panel ----------
let host: HTMLElement | null = null;
let root: ShadowRoot | null = null;
const q = <T extends HTMLElement>(id: string) => root!.getElementById(id) as unknown as T;

const eToUnit = (m: number) => (st.unit === 'ft' ? m / M_PER_FT : m);
const eFromUnit = (v: number) => (st.unit === 'ft' ? v * M_PER_FT : v);
const rToUnit = (m: number) => (st.rUnit === 'mi' ? m / M_PER_MI : m / 1000);
const rFromUnit = (v: number) => (st.rUnit === 'mi' ? v * M_PER_MI : v * 1000);
const round = (v: number, d = 0) => String(Math.round(v * 10 ** d) / 10 ** d);

function syncPanel() {
  if (!root) return;
  (q('on') as HTMLInputElement).checked = st.on;
  (q('unit') as HTMLSelectElement).value = st.unit;
  (q('rUnit') as HTMLSelectElement).value = st.rUnit;
  (q('min') as HTMLInputElement).value = round(eToUnit(st.minM));
  (q('max') as HTMLInputElement).value = round(eToUnit(st.maxM));
  (q('radius') as HTMLInputElement).value = round(rToUnit(st.radiusM), 2);
  (q('radiusOn') as HTMLInputElement).checked = st.radiusOn;
  (q('color') as HTMLInputElement).value = st.color;
  (q('opacity') as HTMLInputElement).value = String(st.opacity);
  (q('provider') as HTMLSelectElement).value = st.provider;
  q('centerInfo').textContent = st.center ? `Center: ${st.center[0].toFixed(4)}, ${st.center[1].toFixed(4)}` : 'No center set';
  q('box').classList.toggle('collapsed', st.collapsed);
  applyPanelPos(host!.offsetLeft, host!.offsetTop); // size changed: keep the anchored edge fixed
}

function change(fn: () => void) { fn(); save(); syncPanel(); refresh(); }

let picking = false;
let dragging = false;
window.addEventListener('resize', () => { if (host && !dragging) applyPanelPos(host.offsetLeft, host.offsetTop); });
const swallow = (e: Event) => {
  const t = e.target as Node;
  if (!map || !map.getContainer().contains(t) || host?.contains(t)) return;
  e.stopImmediatePropagation();
  e.preventDefault();
  if (e.type === 'click' && picking) {
    const me = e as MouseEvent;
    const r = map.getContainer().getBoundingClientRect();
    const ll = map.unproject([me.clientX - r.left, me.clientY - r.top]);
    setPicking(false);
    change(() => { st.center = [ll.lat, ll.lng]; st.radiusOn = true; });
  }
};
const SWALLOW_EVENTS = ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend'];
function setPicking(on: boolean) {
  picking = on;
  for (const t of SWALLOW_EVENTS) (on ? window.addEventListener : window.removeEventListener).call(window, t, swallow, true);
  if (map) map.getCanvas().style.cursor = on ? 'crosshair' : '';
  const btn = root?.getElementById('setCenter');
  if (btn) { btn.classList.toggle('active', on); btn.textContent = on ? 'Click the map…' : 'Set center…'; }
}

/** Center of the part of the map the user can actually see (RWGPS's map element extends under its sidebars). */
function visibleCenter(m: MlMap): { lat: number; lng: number } {
  const col = document.querySelector<HTMLElement>('[class*="_mapCol_"]');
  if (!col) return m.getCenter();
  const r = col.getBoundingClientRect();
  const c = m.getContainer().getBoundingClientRect();
  return m.unproject([r.left + r.width / 2 - c.left, r.top + r.height / 2 - c.top]);
}

/** Move the panel (position: fixed, so anywhere on the page); keeps it inside the window and optionally persists. */
function placePanel(left: number, top: number, persist: boolean) {
  if (!host) return;
  const maxL = Math.max(0, window.innerWidth - host.offsetWidth);
  const maxT = Math.max(0, window.innerHeight - host.offsetHeight);
  const l = Math.round(Math.min(Math.max(0, left), maxL)), t = Math.round(Math.min(Math.max(0, top), maxT));
  host.style.left = l + 'px';
  host.style.top = t + 'px';
  if (persist) {
    const w = host.offsetWidth, h = host.offsetHeight;
    const r = l + w / 2 > window.innerWidth / 2, b = t + h / 2 > window.innerHeight / 2;
    st.vpos = { r, b, x: r ? window.innerWidth - l - w : l, y: b ? window.innerHeight - t - h : t };
    save();
  }
}

/** Position from the saved edge anchoring (or the given default px), clamped to the window. */
function applyPanelPos(defLeft: number, defTop: number) {
  const v = st.vpos;
  if (!host || !v) return placePanel(defLeft, defTop, false);
  placePanel(
    v.r ? window.innerWidth - v.x - host.offsetWidth : v.x,
    v.b ? window.innerHeight - v.y - host.offsetHeight : v.y,
    false,
  );
}

function mountPanel(m: MlMap) {
  if (host && host.isConnected) return;
  host?.remove();
  host = document.createElement('div');
  host.id = 'elevband-host';
  host.style.cssText = 'position:fixed;top:0;left:0;z-index:10000;';
  root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>${PANEL_CSS}</style>${PANEL_HTML}`;
  document.body.appendChild(host);
  // default spot: just under the fullscreen button in the visible map column
  const col = document.querySelector<HTMLElement>('[class*="_mapCol_"]');
  const cr = (col ?? m.getContainer()).getBoundingClientRect();
  applyPanelPos(cr.left + 10, cr.top + 46);
  // keep map gestures from firing when interacting with the panel
  for (const t of ['mousedown', 'dblclick', 'wheel', 'touchstart', 'pointerdown', 'click']) host.addEventListener(t, (e) => e.stopPropagation());

  for (const p of PROVIDERS) (q('provider') as HTMLSelectElement).add(new Option(p.name, p.id));
  // title bar: drag to move, click (without moving) to collapse/expand
  const head = q('head');
  let drag: { sx: number; sy: number; ox: number; oy: number; moved: boolean } | null = null;
  let justDragged = false;
  head.addEventListener('pointerdown', (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest('label') || e.button !== 0) return;
    drag = { sx: e.clientX, sy: e.clientY, ox: host!.offsetLeft, oy: host!.offsetTop, moved: false };
    head.setPointerCapture(e.pointerId);
  });
  head.addEventListener('pointermove', (e: PointerEvent) => {
    if (!drag) return;
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    dragging = true;
    placePanel(drag.ox + dx, drag.oy + dy, false);
  });
  head.addEventListener('pointerup', () => {
    if (drag?.moved) { justDragged = true; placePanel(host!.offsetLeft, host!.offsetTop, true); }
    drag = null;
    dragging = false;
  });
  head.addEventListener('click', (e) => {
    if (justDragged) { justDragged = false; return; }
    if ((e.target as HTMLElement).closest('label')) return;
    change(() => { st.collapsed = !st.collapsed; });
  });
  q('on').addEventListener('change', () => change(() => { st.on = (q('on') as HTMLInputElement).checked; }));
  // update state live while typing, without rewriting the field being edited
  const readBand = () => {
    const lo = parseFloat((q('min') as HTMLInputElement).value), hi = parseFloat((q('max') as HTMLInputElement).value);
    if (Number.isFinite(lo)) st.minM = eFromUnit(lo);
    if (Number.isFinite(hi)) st.maxM = eFromUnit(hi);
    save();
    refresh();
  };
  for (const id of ['min', 'max']) q(id).addEventListener('input', readBand);
  q('unit').addEventListener('change', () => change(() => { st.unit = (q('unit') as HTMLSelectElement).value as Settings['unit']; }));
  q('rUnit').addEventListener('change', () => change(() => { st.rUnit = (q('rUnit') as HTMLSelectElement).value as Settings['rUnit']; }));
  q('radius').addEventListener('input', () => {
    const v = parseFloat((q('radius') as HTMLInputElement).value);
    if (Number.isFinite(v) && v > 0) { st.radiusM = rFromUnit(v); save(); refresh(); }
  });
  q('radiusOn').addEventListener('change', () => change(() => { st.radiusOn = (q('radiusOn') as HTMLInputElement).checked; }));
  q('color').addEventListener('input', () => change(() => { st.color = (q('color') as HTMLInputElement).value; }));
  q('opacity').addEventListener('input', () => { st.opacity = parseFloat((q('opacity') as HTMLInputElement).value); save(); refresh(0); });
  q('provider').addEventListener('change', () => change(() => { st.provider = (q('provider') as HTMLSelectElement).value; }));
  q('setCenter').addEventListener('click', () => setPicking(!picking));
  q('mapCenter').addEventListener('click', () => {
    if (!map) return;
    const c = visibleCenter(map);
    change(() => { st.center = [c.lat, c.lng]; st.radiusOn = true; });
  });
  q('clearCenter').addEventListener('click', () => change(() => { st.center = null; st.radiusOn = false; }));
  syncPanel();
}

// RWGPS binds page-level hotkeys (map style, tools...). Registered at document_start so this capture
// listener runs before theirs; swallowing the event doesn't stop the browser inserting the typed
// character into our <input>, it only hides the keystroke from the page.
for (const type of ['keydown', 'keyup', 'keypress'] as const) {
  window.addEventListener(type, (e) => {
    if (!host || !e.composedPath().includes(host)) return;
    e.stopImmediatePropagation();
    if (type === 'keydown' && (e as KeyboardEvent).key === 'Escape') {
      if (picking) setPicking(false); // focus is still on the "Set center" button
      else (e.target as HTMLElement).blur?.();
    }
  }, true);
}
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && picking) setPicking(false); });

// ---------- attach / re-attach ----------
function attach(m: MlMap) {
  map = m;
  mountPanel(m);
  const onMove = () => refresh(120);
  const onStyle = () => {
    if (!m.getSource(IMG_SRC) || !m.getLayer(IMG_LAYER)) refresh(50);
  };
  m.on('moveend', onMove);
  m.on('styledata', onStyle);
  ensureLayers(m);
  refresh(0);
}

function tick() {
  const el = document.querySelector<HTMLElement>('.maplibregl-map');
  if (host) host.style.display = el ? '' : 'none'; // the app is a SPA: hide the panel on pages without a map
  if (!el) return;
  if (map && map.getContainer() === el && el.isConnected) {
    if (host && !host.isConnected) mountPanel(map);
    else if (host && !dragging) applyPanelPos(host.offsetLeft, host.offsetTop);
    return;
  }
  const m = findMap(el);
  if (m) attach(m);
}

// handle for debugging from the devtools console
(window as any).__elevband = { get map() { return map; }, get settings() { return st; } };

setInterval(tick, 1500);
tick();
