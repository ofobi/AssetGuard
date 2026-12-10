const TYPES = ['water_valve', 'substation', 'telecom_cabinet', 'transit_stop', 'pipeline_node'];
const STATUSES = ['operational', 'maintenance', 'faulty', 'decommissioned'];
const COLORS = { operational: '#2e7d32', maintenance: '#f9a825', faulty: '#c62828', decommissioned: '#757575' };
const LINE_COLORS = { pipeline: '#0b6e8a', power_line: '#7b1fa2' };
const GROUPS = { water_valve: ['💧', 'Water valves'], substation: ['⚡', 'Electrical substations'], telecom_cabinet: ['📡', 'Telecom cabinets'], transit_stop: ['🚏', 'Transit stops'], pipeline_node: ['🔧', 'Pipeline junctions'], pipeline: ['', 'Pipelines (lines)'], power_line: ['', 'Power lines (lines)'] };
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const label = (s) => s.replace('_', ' ');
const key = (i) => (i.coords ? 'l' : 'a') + i.id;
let assets = [], lines = [], managers = [], query = '', map2, fitted = false, shownItems = [], focusItems = [], ptsShown = [], showAll = false, selected = new Set(), sortKey = null, sortDir = 1;
const all = () => [...assets, ...lines];
const visible = new Set(Object.keys(GROUPS));
const items = {};

function baseLayers(m) {
  const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { crossOrigin: true, maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' });
  const esri = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', { crossOrigin: true, maxZoom: 19, attribution: 'Tiles &copy; Esri' });
  const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { crossOrigin: true, maxZoom: 19, attribution: 'Tiles &copy; Esri' });
  osm.addTo(m);
  L.control.layers({ 'OpenStreetMap': osm, 'Esri Streets': esri, 'Satellite': sat }).addTo(m);
  let swapped = false;
  osm.on('tileerror', () => { if (!swapped) { swapped = true; m.removeLayer(osm); esri.addTo(m); } });
}
const map = L.map('map', { maxZoom: 19 }).setView([38.735, -9.15], 13);
baseLayers(map);
const groups = {};
Object.keys(GROUPS).forEach((k) => { groups[k] = L.layerGroup().addTo(map); });
map.on('click', (e) => { $('#lat').value = e.latlng.lat.toFixed(5); $('#lon').value = e.latlng.lng.toFixed(5); });
for (const [sel, list] of [['#f-type', TYPES], ['#type', TYPES], ['#f-status', STATUSES], ['#status', STATUSES]])
  list.forEach((v) => $(sel).insertAdjacentHTML('beforeend', `<option value="${v}">${label(v)}</option>`));

const dirBtn = (it) => {
  const c = it.coords, [la, lo] = c ? [(c[0][0] + c[c.length - 1][0]) / 2, (c[0][1] + c[c.length - 1][1]) / 2] : [it.lat, it.lon];
  return `<a class="dir" data-testid="directions" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&amp;destination=${la},${lo}">Directions</a>`;
};
const editBtn = (it) => `<a class="dir edit" data-testid="edit" href="/edit.html?kind=${it.coords ? 'l' : 'a'}&amp;id=${it.id}">✏️ Edit</a>`;
function popupHtml(it) {
  const line = !!it.coords;
  return `<div class="pop"><div class="pop-h" style="background:${line ? LINE_COLORS[it.type] : '#0b6e8a'}">${GROUPS[it.type][0]} ${esc(it.name)}</div><div class="pop-b">
    <span class="badge" style="background:${COLORS[it.status]}">${it.status}</span> <span class="mut">${label(it.type)}${line ? ' (line)' : ''}</span>
    <dl><dt>${line ? 'Length' : 'Installed'}</dt><dd>${line ? it.length_km + ' km' : it.installed_year ?? 'unknown'}</dd>
    <dt>Managed by</dt><dd>${esc(it.organisation || 'n/a')}</dd>
    <dt>Contact</dt><dd>${esc(it.contact || '')}<br><a href="mailto:${esc(it.email || '')}">${esc(it.email || '')}</a><br>${esc(it.phone || '')}</dd></dl><div class="acts">${dirBtn(it)}${editBtn(it)}</div></div></div>`;
}
const mk = (it) => (it.coords
  ? L.polyline(it.coords, { color: LINE_COLORS[it.type], weight: it.type === 'power_line' ? 4 : 5, dashArray: it.type === 'pipeline' ? '10 6' : null, opacity: it.status === 'decommissioned' ? 0.4 : 0.9 })
  : L.marker([it.lat, it.lon], { icon: L.divIcon({ className: '', html: `<div class="sym" style="border-color:${COLORS[it.status]}">${GROUPS[it.type][0]}</div>`, iconSize: [30, 30], iconAnchor: [15, 15] }) })
).bindPopup(popupHtml(it));

function render() {
  const status = $('#f-status').value, type = $('#f-type').value;
  const lns = type ? [] : lines.filter((l) => !status || l.status === status);
  Object.values(groups).forEach((g) => g.clearLayers());
  Object.keys(items).forEach((k) => delete items[k]);
  $('#rows').innerHTML = '';
  [...assets, ...lns].forEach((it) => { items[key(it)] = mk(it); groups[it.type].addLayer(items[key(it)]); });
  const shown = [...assets, ...lns].filter((i) => visible.has(i.type)), pts = assets.filter((a) => visible.has(a.type));
  ptsShown = pts; shownItems = shown; renderRows();
  $('#count').textContent = `${pts.length} assets`;
  $('#legend').innerHTML = Object.entries(GROUPS).map(([k, [g, name]]) => {
    const n = [...assets, ...lns].filter((i) => i.type === k).length;
    return `<label class="leg"><input type="checkbox" data-testid="legend-${k}" data-t="${k}" ${visible.has(k) ? 'checked' : ''}><span class="swatch" ${LINE_COLORS[k] ? `style="background:${LINE_COLORS[k]}"` : ''}>${g}</span>${name} (${n})</label>`;
  }).join('');
  renderChart(shown);
}

function renderChart(shown) { $('#chart').innerHTML = chartHtml(shown); }
function chartHtml(shown) {
  const by = {}, tot = {};
  shown.forEach((i) => { by[i.type] ??= {}; by[i.type][i.status] = (by[i.type][i.status] || 0) + 1; tot[i.status] = (tot[i.status] || 0) + 1; });
  let acc = 0;
  const stops = STATUSES.map((s) => { const a = acc; acc += ((tot[s] || 0) / (shown.length || 1)) * 100; return `${COLORS[s]} ${a}% ${acc}%`; }).join(',');
  return `<div class="donut" style="background:conic-gradient(${stops})"><span>${shown.length}</span></div><div class="bars">`
    + Object.keys(by).map((t) => { const c = by[t], sum = Object.values(c).reduce((x, y) => x + y, 0);
      return `<div class="bar"><span>${GROUPS[t][1]}</span><div class="stack">${STATUSES.map((s) => (c[s] ? `<i title="${s}: ${c[s]}" style="width:${(c[s] / sum) * 100}%;background:${COLORS[s]}">${c[s]}</i>` : '')).join('')}</div></div>`; }).join('')
    + `</div><div class="key">${STATUSES.map((s) => `<span><b style="background:${COLORS[s]}"></b>${s}: ${tot[s] || 0}</span>`).join('')}</div>`;
}

function selectKey(k) {
  const it = all().find((i) => key(i) === k);
  if (!it) return;
  if (!visible.has(it.type)) { visible.add(it.type); map.addLayer(groups[it.type]); render(); }
  const lyr = items[k];
  if (!lyr) return;
  if (it.coords) { const b = lyr.getBounds(); map.fitBounds(b.pad(0.5), { animate: false }); lyr.openPopup(b.getCenter()); }
  else { map.setView(lyr.getLatLng(), 16, { animate: false }); lyr.openPopup(); }
  document.querySelectorAll('#rows tr').forEach((r) => r.classList.toggle('sel', r.dataset.k === k));
  $('#results').hidden = true;
}

$('#search').addEventListener('input', () => {
  query = $('#search').value.trim().toLowerCase();
  const m = query ? all().filter((i) => i.name.toLowerCase().includes(query)).slice(0, 8) : [];
  $('#results').innerHTML = m.map((i) => `<button type="button" data-testid="result" data-k="${key(i)}">${GROUPS[i.type][0]} ${esc(i.name)} <span class="mut">${label(i.type)}</span></button>`).join('');
  $('#results').hidden = !m.length;
});
$('#results').onclick = (e) => { const b = e.target.closest('button'); if (b) selectKey(b.dataset.k); };
$('#legend').onchange = (e) => {
  const t = e.target.dataset.t;
  if (e.target.checked) { visible.add(t); map.addLayer(groups[t]); } else { visible.delete(t); map.removeLayer(groups[t]); }
  render();
};

function openFocus() {
  const its = query ? all().filter((i) => i.name.toLowerCase().includes(query)) : all().filter((i) => visible.has(i.type));
  focusItems = its;
  $('#focus').hidden = false;
  $('#focus-title').textContent = `Focus map: ${its.length} infrastructure items ` + (query ? `matching "${$('#search').value}"` : '(selected layers)');
  if (!map2) { map2 = L.map('map2', { maxZoom: 19 }).setView([38.735, -9.15], 12); baseLayers(map2); }
  if (map2.fg) map2.removeLayer(map2.fg);
  map2.fg = L.featureGroup(its.map(mk)).addTo(map2);
  map2.invalidateSize();
  if (its.length) map2.fitBounds(map2.fg.getBounds().pad(0.2), { animate: false });
}
$('#focus-btn').onclick = openFocus;
$('#focus-close').onclick = () => { $('#focus').hidden = true; };

const SORTS = { name: (x) => x.name.toLowerCase(), type: (x) => x.type, status: (x) => x.status, installed: (x) => x.installed_year ?? Infinity, manager: (x) => (x.organisation || '').toLowerCase() };
function updateSel() {
  $('#selcount').textContent = `${selected.size} selected`;
  $('#exp-geojson').disabled = $('#exp-shp').disabled = !selected.size;
}
function renderRows() {
  const arr = [...ptsShown];
  if (sortKey) arr.sort((p, q) => {
    const x = SORTS[sortKey](p), y = SORTS[sortKey](q);
    if (x === Infinity || y === Infinity) return x === y ? 0 : x === Infinity ? 1 : -1;
    return (x < y ? -1 : x > y ? 1 : 0) * sortDir;
  });
  document.querySelectorAll('th[data-sort]').forEach((th) => { th.dataset.label ??= th.textContent; th.textContent = th.dataset.label + (th.dataset.sort === sortKey ? (sortDir > 0 ? ' ▲' : ' ▼') : ''); });
  $('#rows').innerHTML = '';
  (showAll ? arr : arr.slice(0, 20)).forEach((x) => {
    const tr = document.createElement('tr');
    tr.setAttribute('data-testid', 'row'); tr.dataset.k = key(x);
    tr.innerHTML = `<td><input type="checkbox" data-testid="sel" ${selected.has(key(x)) ? 'checked' : ''}></td><td>${GROUPS[x.type][0]} ${esc(x.name)}</td><td>${label(x.type)}</td><td><span class="dot" style="background:${COLORS[x.status]}"></span>${x.status}</td><td>${x.installed_year ?? 'unknown'}</td><td>${esc(x.organisation || '')}</td>`;
    tr.onclick = () => selectKey(key(x));
    tr.querySelector('input').onclick = (e) => { e.stopPropagation(); e.target.checked ? selected.add(key(x)) : selected.delete(key(x)); updateSel(); };
    $('#rows').appendChild(tr);
  });
  $('#sel-all').checked = arr.length > 0 && arr.every((x) => selected.has(key(x)));
  $('#more').innerHTML = arr.length > 20 ? `<button class="hb" id="toggle-all" data-testid="see-all">${showAll ? 'Show first 20' : `See all (${arr.length})`}</button>` : '';
  const t = $('#toggle-all'); if (t) t.onclick = () => { showAll = !showAll; renderRows(); };
  updateSel();
}

function askTitle(def) {
  return new Promise((res) => {
    const md = $('#modal'), inp = $('#title-input');
    inp.value = def; md.hidden = false; inp.focus();
    const done = (v) => { md.hidden = true; res(v); };
    $('#title-ok').onclick = () => done(inp.value.trim() || def);
    $('#title-cancel').onclick = () => done(null);
    inp.onkeydown = (e) => { if (e.key === 'Enter') done(inp.value.trim() || def); };
  });
}
const inView = (its, m) => { const b = m.getBounds(); return its.filter((i) => (i.coords ? b.intersects(L.latLngBounds(i.coords)) : b.contains([i.lat, i.lon]))); };

// Draws the current map view (tiles, features, title, north arrow, scale bar) onto a canvas
function capture(m, its, title, tiles = true) {
  const el = m.getContainer(), w = el.clientWidth, h = el.clientHeight, base = el.getBoundingClientRect();
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#ddd'; g.fillRect(0, 0, w, h);
  if (tiles) el.querySelectorAll('.leaflet-tile-pane img').forEach((im) => {
    if (im.complete && im.naturalWidth) { const r = im.getBoundingClientRect(); g.drawImage(im, r.left - base.left, r.top - base.top, r.width, r.height); }
  });
  its.filter((i) => i.coords).forEach((i) => {
    g.beginPath();
    i.coords.forEach((p, k) => { const q = m.latLngToContainerPoint(p); k ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y); });
    g.strokeStyle = LINE_COLORS[i.type]; g.lineWidth = 4; g.setLineDash(i.type === 'pipeline' ? [10, 6] : []); g.stroke(); g.setLineDash([]);
  });
  its.filter((i) => !i.coords).forEach((i) => {
    const q = m.latLngToContainerPoint([i.lat, i.lon]);
    g.beginPath(); g.arc(q.x, q.y, 14, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 3; g.strokeStyle = COLORS[i.status]; g.stroke();
    g.font = '15px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000'; g.fillText(GROUPS[i.type][0], q.x, q.y + 1);
  });
  g.textBaseline = 'alphabetic';
  g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(0, 0, w, 34);
  g.fillStyle = '#000'; g.font = 'bold 17px sans-serif'; g.textAlign = 'left'; g.fillText(title, 12, 23);
  const nx = w - 36, ny = 66;                       // north arrow
  g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(nx - 20, ny - 30, 40, 76);
  g.fillStyle = '#000'; g.beginPath(); g.moveTo(nx, ny - 22); g.lineTo(nx - 11, ny + 14); g.lineTo(nx, ny + 6); g.lineTo(nx + 11, ny + 14); g.closePath(); g.fill();
  g.font = 'bold 14px sans-serif'; g.textAlign = 'center'; g.fillText('N', nx, ny + 36);
  const y = h - 28, d = m.distance(m.containerPointToLatLng([20, y]), m.containerPointToLatLng([120, y]));  // scale bar
  const p = 10 ** Math.floor(Math.log10(d)), n = [5, 2, 1].map((k) => k * p).find((v) => v <= d), px = (100 * n) / d;
  g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(10, h - 56, px + 50, 48);
  g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.moveTo(20, y - 6); g.lineTo(20, y); g.lineTo(20 + px, y); g.lineTo(20 + px, y - 6); g.stroke();
  g.fillStyle = '#000'; g.font = '12px sans-serif'; g.textAlign = 'left'; g.fillText(n >= 1000 ? `${n / 1000} km` : `${n} m`, 20, y - 12);
  g.font = '10px sans-serif'; g.textAlign = 'right'; g.fillText('© OpenStreetMap contributors · Tiles © Esri', w - 6, h - 6);
  return c;
}
function safeCapture(m, its, title) { try { const c = capture(m, its, title, true); c.toDataURL(); return c; } catch (e) { return capture(m, its, title, false); } }

async function exportMap(m, its) {
  const title = await askTitle('Infrastructure map');
  if (title === null) return;
  safeCapture(m, inView(its, m), title).toBlob((b) => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = title.replace(/[^\w-]+/g, '_') + '.png'; a.click();
  });
}

async function generateReport(m, its) {
  const title = await askTitle('Infrastructure status report');
  if (title === null) return;
  const v = inView(its, m), types = [...new Set(v.map((i) => i.type))];
  $('#report').innerHTML = `<h1>${esc(title)}</h1><p>Generated ${new Date().toLocaleDateString('en-GB')} · Zoom level ${m.getZoom()} · Features in view: ${v.length}. Sample data.</p>
    <img alt="Map of the selected features" src="${safeCapture(m, v, title).toDataURL('image/png')}" style="width:100%;border:1px solid #999">
    <h2>Status overview</h2><div class="chart">${chartHtml(v)}</div>
    <h2>Features in view</h2><table><tr><th>Name</th><th>Type</th><th>Status</th><th>Manager</th></tr>${v.map((i) => `<tr><td>${esc(i.name)}</td><td>${label(i.type)}</td><td>${i.status}</td><td>${esc(i.organisation || '')}, ${esc(i.phone || '')}</td></tr>`).join('')}</table>
    <h2>Managers of these features</h2><table><tr><th>Organisation</th><th>Manages</th><th>Contact</th><th>Email</th><th>Phone</th></tr>${managers.filter((x) => types.includes(x.type)).map((x) => `<tr><td>${esc(x.organisation)}</td><td>${label(x.type)}</td><td>${esc(x.contact)}</td><td>${esc(x.email)}</td><td>${esc(x.phone)}</td></tr>`).join('')}</table>`;
  window.print();
}
$('#report-btn').onclick = () => generateReport(map, shownItems);
$('#export-btn').onclick = () => exportMap(map, shownItems);
$('#focus-report').onclick = () => generateReport(map2, focusItems);
$('#focus-export').onclick = () => exportMap(map2, focusItems);


async function load() {
  const q = new URLSearchParams();
  if ($('#f-type').value) q.set('type', $('#f-type').value);
  if ($('#f-status').value) q.set('status', $('#f-status').value);
  [assets, lines] = await Promise.all([fetch('/api/assets?' + q).then((r) => r.json()), fetch('/api/lines').then((r) => r.json())]);
  render();
  if (!fitted && assets.length) { fitted = true; map.fitBounds(assets.map((x) => [x.lat, x.lon]), { padding: [40, 40] }); }
  const r = await (await fetch('/api/quality-report')).json();
  $('#quality').innerHTML = `Total assets: ${r.total}<br>Missing install year: ${r.missingInstallYear}<br>Duplicate locations: ${r.duplicateLocations}`;
}

$('#form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  $('#msg').textContent = '';
  const body = { name: $('#name').value, type: $('#type').value, status: $('#status').value, lat: $('#lat').value, lon: $('#lon').value, installed_year: $('#year').value };
  const res = await fetch('/api/assets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json();
  const box = $('#errors');
  if (!res.ok) { box.innerHTML = data.errors.map((m) => `<li>${esc(m)}</li>`).join(''); box.hidden = false; return; }
  box.hidden = true;
  $('#msg').textContent = `Added ${data.name}`;
  $('#form').reset();
  load();
});
$('#f-type').onchange = load;
$('#f-status').onchange = load;
fetch('/api/managers').then((r) => r.json()).then((m) => { managers = m; });
load();

document.querySelectorAll('th[data-sort]').forEach((th) => { th.onclick = () => { sortDir = sortKey === th.dataset.sort ? -sortDir : 1; sortKey = th.dataset.sort; renderRows(); }; });
$('#sel-all').onchange = (e) => { ptsShown.forEach((x) => (e.target.checked ? selected.add(key(x)) : selected.delete(key(x)))); renderRows(); };
$('#select-view').onclick = () => { inView(shownItems, map).forEach((x) => selected.add(key(x))); renderRows(); };
$('#clear-sel').onclick = () => { selected.clear(); renderRows(); };

const feature = (i) => ({
  type: 'Feature',
  properties: { id: String(i.id), name: i.name, type: i.type, status: i.status, year: String(i.installed_year ?? ''), length_km: String(i.length_km ?? ''), manager: i.organisation || '' },
  geometry: i.coords ? { type: 'LineString', coordinates: i.coords.map(([la, lo]) => [lo, la]) } : { type: 'Point', coordinates: [i.lon, i.lat] },
});
const selectedGeojson = () => ({ type: 'FeatureCollection', features: all().filter((i) => selected.has(key(i))).map(feature) });
function saveBlob(blob, name) { const el = document.createElement('a'); el.href = URL.createObjectURL(blob); el.download = name; el.click(); }
$('#exp-geojson').onclick = () => saveBlob(new Blob([JSON.stringify(selectedGeojson(), null, 2)], { type: 'application/geo+json' }), 'assetguard_selection.geojson');
$('#exp-shp').onclick = async () => saveBlob(await shpwrite.zip(selectedGeojson(), { outputType: 'blob', compression: 'DEFLATE', folder: 'assetguard_selection', types: { point: 'points', polyline: 'lines', line: 'lines' } }), 'assetguard_selection_shapefile.zip');
