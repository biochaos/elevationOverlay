export const PANEL_HTML = `
<div id="box" class="box">
  <div id="head" class="head">
    <span class="title">Elevation band</span>
    <label class="switch" title="Show overlay"><input id="on" type="checkbox"><i></i></label>
  </div>
  <div class="body">
    <div class="sec">
      <h2>Elevation range</h2>
      <div class="row"><input id="min" type="number" step="any"><span class="dash">–</span><input id="max" type="number" step="any">
        <select id="unit"><option>m</option><option>ft</option></select></div>
    </div>
    <div class="sec">
      <h2>Radius</h2>
      <div class="row"><label class="switch"><input id="radiusOn" type="checkbox"><i></i></label><span>Limit to</span>
        <input id="radius" type="number" min="0" step="any"><select id="rUnit"><option>km</option><option>mi</option></select></div>
      <div class="row"><button id="setCenter">Set center…</button><button id="mapCenter">Map center</button></div>
      <div class="row"><span id="centerInfo" class="muted">No center set</span><button id="clearCenter" class="link">clear</button></div>
    </div>
    <div class="sec">
      <h2>Display</h2>
      <div class="field"><span>Color</span><input id="color" type="color"></div>
      <div class="field"><span>Opacity</span><input id="opacity" type="range" min="0.1" max="1" step="0.05"></div>
      <div class="field"><span>Data</span><select id="provider"></select></div>
    </div>
  </div>
</div>`;

export const PANEL_CSS = `
:host { all: initial; }
* { box-sizing: border-box; font: 13px/1.4 system-ui, -apple-system, 'Segoe UI', sans-serif; }
.box { width: 250px; background: rgba(255,255,255,.94); color: #1c1e21; border: 1px solid rgba(0,0,0,.12);
  border-radius: 12px; box-shadow: 0 6px 24px rgba(0,0,0,.25); padding: 8px 12px 10px; }
@media (prefers-color-scheme: dark) { .box { background: rgba(28,30,34,.94); color: #e7e9ee; border-color: rgba(255,255,255,.14); } }
.head { display: flex; justify-content: space-between; align-items: center; cursor: grab; touch-action: none; user-select: none; }
.head:active { cursor: grabbing; }
.title { font-weight: 650; }
.body { display: block; }
.collapsed { width: auto; }
.collapsed .body { display: none; }
.sec { margin-top: 10px; }
h2 { margin: 0 0 4px; font-size: 10.5px; font-weight: 600; text-transform: uppercase; letter-spacing: .06em; color: #6b7280; }
.row { display: flex; align-items: center; gap: 6px; margin: 5px 0; }
.row button { flex: 1; }
.field { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 5px 0; }
.field > span, .muted { color: #6b7280; font-size: 12px; }
.field select { flex: 1; min-width: 0; max-width: 150px; }
.dash { color: #6b7280; }
input, select, button { color: inherit; border-radius: 7px; }
input[type=number], select { height: 28px; padding: 0 6px; background: rgba(127,127,127,.12); border: 1px solid rgba(127,127,127,.35); min-width: 0; }
input[type=number] { width: 0; flex: 1; }
button { height: 28px; padding: 0 10px; cursor: pointer; background: rgba(127,127,127,.12); border: 1px solid rgba(127,127,127,.35); }
button:hover { background: rgba(127,127,127,.25); }
button.active { background: #ffd54a; color: #222; }
button.link { flex: none; height: auto; padding: 0; border: 0; background: none; color: #2563eb; font-size: 12px; text-decoration: underline; }
input[type=color] { width: 44px; height: 26px; padding: 1px; border: 1px solid rgba(127,127,127,.35); background: none; cursor: pointer; }
input[type=range] { flex: 1; max-width: 150px; accent-color: #2563eb; }
/* toggle switch */
.switch { position: relative; display: inline-block; width: 34px; height: 20px; flex: none; cursor: pointer; }
.switch input { position: absolute; opacity: 0; inset: 0; margin: 0; cursor: pointer; }
.switch i { position: absolute; inset: 0; border-radius: 10px; background: rgba(127,127,127,.45); transition: background .2s; pointer-events: none; }
.switch i::after { content: ''; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.35); transition: transform .2s; }
.switch input:checked + i { background: #2563eb; }
.switch input:checked + i::after { transform: translateX(14px); }
`;
