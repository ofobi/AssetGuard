const express = require('express');
const path = require('path');
const { createDb, TYPES, STATUSES } = require('./db');

const num = (v) => v !== '' && v != null && Number.isFinite(Number(v));
function validate(b) {
  const e = [];
  if (typeof b.name !== 'string' || b.name.trim().length < 3) e.push('name must be at least 3 characters');
  if (!TYPES.includes(b.type)) e.push('type is invalid');
  if (!STATUSES.includes(b.status)) e.push('status is invalid');
  if (!num(b.lat) || Math.abs(b.lat) > 90) e.push('lat must be a number between -90 and 90');
  if (!num(b.lon) || Math.abs(b.lon) > 180) e.push('lon must be a number between -180 and 180');
  if (!e.some((m) => m.startsWith('lat') || m.startsWith('lon'))) {
    if (b.lat < 36.9 || b.lat > 42.2 || b.lon < -9.6 || b.lon > -6.1) e.push('coordinates are outside Portugal');
  }
  if (b.installed_year != null && b.installed_year !== '') {
    const y = Number(b.installed_year);
    if (!Number.isInteger(y) || y < 1900 || y > new Date().getFullYear()) e.push('installed_year must be between 1900 and this year');
  }
  return e;
}
const clean = (b) => [b.name.trim(), b.type, b.status, Number(b.lat), Number(b.lon),
  b.installed_year === '' || b.installed_year == null ? null : Number(b.installed_year)];

function createApp(db) {
  const app = express();
  app.use(express.json());
  app.use(express.static(path.join(__dirname, 'public')));
  app.use('/vendor/leaflet', express.static(path.join(__dirname, 'node_modules/leaflet/dist')));

  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

  app.get('/api/assets', (req, res) => {
    const { type, status } = req.query;
    const rows = db.prepare('SELECT a.*, m.organisation, m.contact, m.email, m.phone FROM assets a LEFT JOIN managers m ON m.type = a.type WHERE (? IS NULL OR a.type = ?) AND (? IS NULL OR a.status = ?) ORDER BY a.id')
      .all(type || null, type || null, status || null, status || null);
    res.json(rows);
  });

  app.get('/api/assets.geojson', (req, res) => {
    const rows = db.prepare('SELECT * FROM assets').all();
    res.json({
      type: 'FeatureCollection',
      features: rows.map(({ lat, lon, ...props }) => ({
        type: 'Feature', properties: props, geometry: { type: 'Point', coordinates: [lon, lat] },
      })),
    });
  });

  app.get('/api/assets/:id', (req, res) => {
    const row = db.prepare('SELECT * FROM assets WHERE id = ?').get(req.params.id);
    row ? res.json(row) : res.status(404).json({ error: 'asset not found' });
  });

  app.post('/api/assets', (req, res) => {
    const errors = validate(req.body);
    if (errors.length) return res.status(400).json({ errors });
    const v = clean(req.body);
    if (db.prepare('SELECT 1 FROM assets WHERE name = ? AND lat = ? AND lon = ?').get(v[0], v[3], v[4]))
      return res.status(409).json({ errors: ['an asset with the same name and location already exists'] });
    const info = db.prepare('INSERT INTO assets(name,type,status,lat,lon,installed_year) VALUES(?,?,?,?,?,?)').run(...v);
    res.status(201).json(db.prepare('SELECT * FROM assets WHERE id = ?').get(info.lastInsertRowid));
  });

  app.put('/api/assets/:id', (req, res) => {
    if (!db.prepare('SELECT 1 FROM assets WHERE id = ?').get(req.params.id)) return res.status(404).json({ error: 'asset not found' });
    const errors = validate(req.body);
    if (errors.length) return res.status(400).json({ errors });
    db.prepare('UPDATE assets SET name=?,type=?,status=?,lat=?,lon=?,installed_year=? WHERE id=?').run(...clean(req.body), req.params.id);
    res.json(db.prepare('SELECT * FROM assets WHERE id = ?').get(req.params.id));
  });

  app.delete('/api/assets/:id', (req, res) => {
    const info = db.prepare('DELETE FROM assets WHERE id = ?').run(req.params.id);
    info.changes ? res.status(204).end() : res.status(404).json({ error: 'asset not found' });
  });

  app.get('/api/lines', (req, res) => res.json(db.prepare('SELECT l.*, m.organisation, m.contact, m.email, m.phone FROM lines l LEFT JOIN managers m ON m.type = l.type ORDER BY l.id').all().map((l) => ({ ...l, coords: JSON.parse(l.coords) }))));
  app.get('/api/managers', (req, res) => res.json(db.prepare('SELECT * FROM managers').all()));

  app.get('/vendor/shpwrite.js', (req, res) => res.sendFile(path.join(__dirname, 'node_modules/@mapbox/shp-write/shpwrite.js')));
  const getLine = (id) => { const l = db.prepare('SELECT * FROM lines WHERE id = ?').get(id); return l && { ...l, coords: JSON.parse(l.coords) }; };
  app.get('/api/lines/:id', (req, res) => { const l = getLine(req.params.id); l ? res.json(l) : res.status(404).json({ error: 'line not found' }); });
  app.put('/api/lines/:id', (req, res) => {
    const l = getLine(req.params.id);
    if (!l) return res.status(404).json({ error: 'line not found' });
    const { name, status } = req.body, errors = [];
    if (typeof name !== 'string' || name.trim().length < 3) errors.push('name must be at least 3 characters');
    if (!STATUSES.includes(status)) errors.push('status is invalid');
    if (errors.length) return res.status(400).json({ errors });
    db.prepare('UPDATE lines SET name = ?, status = ? WHERE id = ?').run(name.trim(), status, l.id);
    res.json(getLine(l.id));
  });

  app.get('/api/quality-report', (req, res) => res.json({
    total: db.prepare('SELECT COUNT(*) c FROM assets').get().c,
    byStatus: db.prepare('SELECT status, COUNT(*) n FROM assets GROUP BY status').all(),
    missingInstallYear: db.prepare('SELECT COUNT(*) c FROM assets WHERE installed_year IS NULL').get().c,
    duplicateLocations: db.prepare('SELECT COUNT(*) c FROM (SELECT 1 FROM assets GROUP BY lat, lon HAVING COUNT(*) > 1)').get().c,
  }));
  return app;
}

if (require.main === module) {
  const port = process.env.PORT || 3000;
  createApp(createDb(process.env.DB_PATH || 'assets.db')).listen(port, () => console.log(`AssetGuard GIS on http://localhost:${port}`));
}
module.exports = { createApp, validate };
