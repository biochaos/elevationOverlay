import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './style.css';

// CSS-drawn pin: avoids Leaflet's default PNG icons, whose paths break under bundlers.
const pinIcon = L.divIcon({ className: 'pin', html: '<div></div>', iconSize: [24, 32], iconAnchor: [12, 32] });
import { PROVIDERS, lookupElevation } from './lib/elevation';
import { BandParams, createBandLayer } from './lib/bandLayer';

const M_PER_FT = 0.3048;
const M_PER_MI = 1609.344;

type ElevUnit = 'm' | 'ft';
type DistUnit = 'km' | 'mi';

interface State {
  minM: number;
  maxM: number;
  unit: ElevUnit;
  center: [number, number] | null;
  radiusM: number;
  rUnit: DistUnit;
  radiusOn: boolean;
  color: string;
  opacity: number;
  base: string;
  provider: string;
  view: [number, number, number]; // lat, lng, zoom
}

const BASES: Record<string, { name: string; url: string; attr: string; maxZoom: number }> = {
  osm: {
    name: 'OpenStreetMap',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attr: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
  },
  topo: {
    name: 'OpenTopoMap',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attr: '&copy; OpenStreetMap contributors, SRTM | &copy; <a href="https://opentopomap.org">OpenTopoMap</a>',
    maxZoom: 17,
  },
  sat: {
    name: 'Satellite (Esri)',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attr: 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community',
    maxZoom: 19,
  },
};

const DEFAULTS: State = {
  minM: 1000,
  maxM: 2000,
  unit: 'm',
  center: null,
  radiusM: 25000,
  rUnit: 'km',
  radiusOn: false,
  color: '#e8312f',
  opacity: 0.55,
  base: 'osm',
  provider: 'mapterhorn',
  view: [46.8, 8.2, 8],
};

// ---------- URL state ----------
function loadState(): State {
  const s: State = { ...DEFAULTS };
  const q = new URLSearchParams(location.hash.slice(1));
  const num = (k: string) => (q.has(k) && Number.isFinite(+q.get(k)!) ? +q.get(k)! : undefined);
  const view = q.get('v')?.split(',').map(Number);
  if (view && view.length === 3 && view.every(Number.isFinite)) s.view = view as State['view'];
  s.minM = num('min') ?? s.minM;
  s.maxM = num('max') ?? s.maxM;
  if (q.get('u') === 'ft') s.unit = 'ft';
  const c = q.get('c')?.split(',').map(Number);
  if (c && c.length === 2 && c.every(Number.isFinite)) s.center = c as [number, number];
  s.radiusM = num('r') ?? s.radiusM;
  if (q.get('ru') === 'mi') s.rUnit = 'mi';
  s.radiusOn = q.get('ro') === '1';
  if (/^[0-9a-f]{6}$/i.test(q.get('col') ?? '')) s.color = '#' + q.get('col');
  s.opacity = num('op') ?? s.opacity;
  if (q.get('base') && BASES[q.get('base')!]) s.base = q.get('base')!;
  if (PROVIDERS.some((p) => p.id === q.get('p'))) s.provider = q.get('p')!;
  return s;
}

function saveState() {
  const c = map.getCenter();
  const q = new URLSearchParams();
  q.set('v', `${c.lat.toFixed(5)},${c.lng.toFixed(5)},${map.getZoom()}`);
  q.set('min', String(Math.round(st.minM * 10) / 10));
  q.set('max', String(Math.round(st.maxM * 10) / 10));
  q.set('u', st.unit);
  if (st.center) q.set('c', `${st.center[0].toFixed(5)},${st.center[1].toFixed(5)}`);
  q.set('r', String(Math.round(st.radiusM)));
  q.set('ru', st.rUnit);
  q.set('ro', st.radiusOn ? '1' : '0');
  q.set('col', st.color.slice(1));
  q.set('op', String(st.opacity));
  q.set('base', st.base);
  q.set('p', st.provider);
  history.replaceState(null, '', '#' + q.toString());
}

const st = loadState();

// ---------- map ----------
const map = L.map('map', { center: [st.view[0], st.view[1]], zoom: st.view[2], minZoom: 2, worldCopyJump: true,
  zoomSnap: 0.25, zoomDelta: 0.5, wheelPxPerZoomLevel: 150 });

let baseLayer: L.TileLayer;
function setBase(id: string) {
  baseLayer?.remove();
  const b = BASES[id];
  baseLayer = L.tileLayer(b.url, { attribution: b.attr, maxZoom: b.maxZoom, subdomains: 'abc' }).addTo(map);
  baseLayer.setZIndex(1);
  map.setMaxZoom(Math.min(b.maxZoom, 19));
}

const provider = () => PROVIDERS.find((p) => p.id === st.provider)!;
const params = (): BandParams => ({
  minM: st.minM,
  maxM: st.maxM,
  center: st.center,
  radiusM: st.radiusOn && st.center ? st.radiusM : null,
  color: st.color,
});

const band = createBandLayer(params, provider);
band.setZIndex(10);
band.setOpacity(st.opacity);
band.addTo(map);

let providerAttr = '';
function setProviderAttribution() {
  if (providerAttr) map.attributionControl.removeAttribution(providerAttr);
  providerAttr = 'Elevation: ' + provider().attribution;
  map.attributionControl.addAttribution(providerAttr);
}

// ---------- center marker + circle ----------
let marker: L.Marker | null = null;
let circle: L.Circle | null = null;

function refreshCenterGraphics() {
  if (!st.center) {
    marker?.remove(); marker = null;
    circle?.remove(); circle = null;
    return;
  }
  if (!marker) {
    marker = L.marker(st.center, { draggable: true, icon: pinIcon }).addTo(map);
    marker.on('dragend', () => {
      const p = marker!.getLatLng();
      setCenter([p.lat, p.lng]);
    });
  } else marker.setLatLng(st.center);

  if (st.radiusOn) {
    if (!circle) circle = L.circle(st.center, { radius: st.radiusM, fill: false, weight: 2, color: '#333', dashArray: '6 4', interactive: false }).addTo(map);
    else circle.setLatLng(st.center).setRadius(st.radiusM);
  } else {
    circle?.remove(); circle = null;
  }
}

// ---------- UI ----------
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const minIn = $<HTMLInputElement>('min'), maxIn = $<HTMLInputElement>('max');
const unitSel = $<HTMLSelectElement>('unit'), rUnitSel = $<HTMLSelectElement>('rUnit');
const radiusIn = $<HTMLInputElement>('radius'), radiusOn = $<HTMLInputElement>('radiusOn');
const colorIn = $<HTMLInputElement>('color'), opacityIn = $<HTMLInputElement>('opacity');
const baseSel = $<HTMLSelectElement>('base'), provSel = $<HTMLSelectElement>('provider');
const centerInfo = $('centerInfo'), cursorInfo = $('cursorInfo'), setCenterBtn = $('setCenter');

const round = (v: number, d = 0) => String(Math.round(v * 10 ** d) / 10 ** d);
const eToUnit = (m: number) => (st.unit === 'ft' ? m / M_PER_FT : m);
const eFromUnit = (v: number) => (st.unit === 'ft' ? v * M_PER_FT : v);
const rToUnit = (m: number) => (st.rUnit === 'mi' ? m / M_PER_MI : m / 1000);
const rFromUnit = (v: number) => (st.rUnit === 'mi' ? v * M_PER_MI : v * 1000);

function syncInputs() {
  unitSel.value = st.unit;
  rUnitSel.value = st.rUnit;
  minIn.value = round(eToUnit(st.minM));
  maxIn.value = round(eToUnit(st.maxM));
  radiusIn.value = round(rToUnit(st.radiusM), 2);
  radiusOn.checked = st.radiusOn;
  colorIn.value = st.color;
  opacityIn.value = String(st.opacity);
  baseSel.value = st.base;
  provSel.value = st.provider;
  centerInfo.textContent = st.center ? `Center: ${st.center[0].toFixed(4)}, ${st.center[1].toFixed(4)}` : 'No center set';
}

for (const [id, b] of Object.entries(BASES)) baseSel.add(new Option(b.name, id));
for (const p of PROVIDERS) provSel.add(new Option(p.name, p.id));

let redrawTimer = 0;
function redraw() {
  clearTimeout(redrawTimer);
  redrawTimer = window.setTimeout(() => band.redraw(), 150);
  refreshCenterGraphics();
  saveState();
}

function setCenter(c: [number, number] | null) {
  st.center = c;
  syncInputs();
  redraw();
}

function readBand() {
  const lo = parseFloat(minIn.value), hi = parseFloat(maxIn.value);
  if (Number.isFinite(lo)) st.minM = eFromUnit(lo);
  if (Number.isFinite(hi)) st.maxM = eFromUnit(hi);
  redraw();
}
minIn.addEventListener('input', readBand);
maxIn.addEventListener('input', readBand);
unitSel.addEventListener('change', () => { st.unit = unitSel.value as ElevUnit; syncInputs(); saveState(); });
rUnitSel.addEventListener('change', () => { st.rUnit = rUnitSel.value as DistUnit; syncInputs(); saveState(); });
radiusIn.addEventListener('input', () => {
  const v = parseFloat(radiusIn.value);
  if (Number.isFinite(v) && v > 0) { st.radiusM = rFromUnit(v); redraw(); }
});
radiusOn.addEventListener('change', () => { st.radiusOn = radiusOn.checked; redraw(); });
colorIn.addEventListener('input', () => { st.color = colorIn.value; redraw(); });
opacityIn.addEventListener('input', () => { st.opacity = parseFloat(opacityIn.value); band.setOpacity(st.opacity); saveState(); });
baseSel.addEventListener('change', () => { st.base = baseSel.value; setBase(st.base); saveState(); });
provSel.addEventListener('change', () => { st.provider = provSel.value; setProviderAttribution(); redraw(); });

// "Set center" pick mode
let picking = false;
function setPicking(on: boolean) {
  picking = on;
  setCenterBtn.classList.toggle('active', on);
  setCenterBtn.textContent = on ? 'Click the map…' : 'Set center…';
  $('map').classList.toggle('picking', on);
}
setCenterBtn.addEventListener('click', () => setPicking(!picking));
map.on('click', (e: L.LeafletMouseEvent) => {
  if (!picking) return;
  setPicking(false);
  st.radiusOn = true;
  setCenter([e.latlng.lat, e.latlng.lng]);
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setPicking(false); });

// Geolocation
$('locate').addEventListener('click', () => {
  navigator.geolocation?.getCurrentPosition(
    (pos) => {
      const c: [number, number] = [pos.coords.latitude, pos.coords.longitude];
      map.setView(c, Math.max(map.getZoom(), 11));
      setCenter(c);
    },
    (err) => alert('Could not get your location: ' + err.message),
  );
});

// Place search (Nominatim; only on explicit user action)
async function search() {
  const q = $<HTMLInputElement>('search').value.trim();
  if (!q) return;
  try {
    const res = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + encodeURIComponent(q));
    const hits = await res.json();
    if (!hits.length) return alert('No results for "' + q + '"');
    const [s, n, w, e] = hits[0].boundingbox.map(Number);
    map.fitBounds([[s, w], [n, e]], { maxZoom: 13 });
  } catch (err) {
    alert('Search failed: ' + err);
  }
}
$('searchBtn').addEventListener('click', search);
$('search').addEventListener('keydown', (e) => { if (e.key === 'Enter') search(); });

// Elevation under cursor: shown in a tooltip next to the pointer and in the panel
const tip = document.createElement('div');
tip.id = 'tip';
$('map').appendChild(tip);
let hoverTimer = 0;
let hoverSeq = 0;
map.on('mousemove', (e: L.LeafletMouseEvent) => {
  tip.style.transform = `translate(${e.containerPoint.x + 14}px, ${e.containerPoint.y + 14}px)`;
  clearTimeout(hoverTimer);
  hoverTimer = window.setTimeout(async () => {
    const seq = ++hoverSeq;
    const m = await lookupElevation(provider(), e.latlng.lat, e.latlng.lng, map.getZoom());
    if (seq !== hoverSeq) return; // a newer hover superseded this one
    const txt = m == null ? 'n/a' : st.unit === 'ft' ? `${round(m / M_PER_FT)} ft` : `${round(m)} m`;
    const both = m == null ? 'n/a' : `${round(m)} m / ${round(m / M_PER_FT)} ft`;
    tip.textContent = txt;
    tip.style.display = 'block';
    cursorInfo.textContent = 'Elevation at cursor: ' + both;
  }, 60);
});
map.on('mouseout', () => { clearTimeout(hoverTimer); hoverSeq++; tip.style.display = 'none'; });
map.on('movestart zoomstart', () => { tip.style.display = 'none'; });

// Collapse panel
$('collapse').addEventListener('click', () => {
  const c = $('panel').classList.toggle('collapsed');
  $('collapse').innerHTML = c ? '+' : '&#8211;';
  $('collapse').setAttribute('aria-label', c ? 'Expand panel' : 'Collapse panel');
});

// Share
$('share').addEventListener('click', async () => {
  saveState();
  try {
    await navigator.clipboard.writeText(location.href);
    $('share').textContent = 'Link copied!';
  } catch {
    prompt('Copy this link:', location.href);
  }
  setTimeout(() => ($('share').textContent = 'Copy link to this view'), 1500);
});

map.on('moveend', saveState);

// ---------- init ----------
setBase(st.base);
setProviderAttribution();
syncInputs();
refreshCenterGraphics();
saveState();
