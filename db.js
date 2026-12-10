const Database = require('better-sqlite3');
const TYPES = ['water_valve', 'substation', 'telecom_cabinet', 'transit_stop', 'pipeline_node'];
const LINE_TYPES = ['pipeline', 'power_line'];
const STATUSES = ['operational', 'maintenance', 'faulty', 'decommissioned'];
// Sample (fictional) managing organisations and contacts
const MANAGERS = [
  ['water_valve', 'Tejo Water Services', 'Marta Silva', 'marta.silva@example.com', '+351 210 000 101'],
  ['pipeline_node', 'Tejo Pipeline Maintenance', 'Rui Costa', 'rui.costa@example.com', '+351 210 000 102'],
  ['pipeline', 'Tejo Pipeline Maintenance', 'Rui Costa', 'rui.costa@example.com', '+351 210 000 102'],
  ['substation', 'Lisboa Grid Operations', 'Ana Ferreira', 'ana.ferreira@example.com', '+351 210 000 103'],
  ['power_line', 'Lisboa Grid Operations', 'Ana Ferreira', 'ana.ferreira@example.com', '+351 210 000 103'],
  ['telecom_cabinet', 'Atlantic Telecom Networks', 'Joao Pereira', 'joao.pereira@example.com', '+351 210 000 104'],
  ['transit_stop', 'Metro Mobility Authority', 'Sofia Almeida', 'sofia.almeida@example.com', '+351 210 000 105'],
];
const HOODS = [['Baixa',38.7107,-9.1394],['Alfama',38.7139,-9.1280],['Belem',38.6979,-9.2063],['Campo Grande',38.7603,-9.1578],['Alvalade',38.7536,-9.1431],['Marques de Pombal',38.7253,-9.1500],['Santa Apolonia',38.7140,-9.1226],['Benfica',38.7490,-9.2000],['Parque das Nacoes',38.7678,-9.0950],['Lumiar',38.7740,-9.1590],['Ajuda',38.7070,-9.1980],['Olivais',38.7600,-9.1170],['Arroios',38.7330,-9.1350],['Estrela',38.7130,-9.1600]].sort((a, b) => a[2] - b[2]);
const NAMES = { water_valve: 'Water Valve', substation: 'Substation', telecom_cabinet: 'Telecom Cabinet', transit_stop: 'Transit Stop', pipeline_node: 'Pipeline Node' };
const CYCLE = ['operational', 'operational', 'operational', 'maintenance', 'operational', 'faulty', 'operational', 'decommissioned'];
const km = ([a, b], [c, d]) => { const r = Math.PI / 180; return +(6371 * Math.hypot((d - b) * r * Math.cos(((a + c) / 2) * r), (c - a) * r)).toFixed(2); };
const SEED = [], pts = {};
HOODS.forEach(([h, la, lo], i) => TYPES.forEach((t, j) => {
  const n = SEED.length, ang = j * 1.2566, lat = +(la + 0.0055 * Math.sin(ang)).toFixed(5), lon = +(lo + 0.007 * Math.cos(ang)).toFixed(5);
  SEED.push([`${h} ${NAMES[t]}`, t, CYCLE[n % 8], lat, lon, n % 11 === 0 ? null : 1995 + (n * 7) % 29]);
  pts[t + i] = [lat, lon];
}));
const LINES = [];
for (let i = 0; i < HOODS.length - 1; i++)
  [['pipeline', 'pipeline_node', 'Water Main'], ['power_line', 'substation', 'Power Line']].forEach(([lt, pt, nm], k) => {
    const c = [pts[pt + i], pts[pt + (i + 1)]];
    LINES.push([`${HOODS[i][0]} - ${HOODS[i + 1][0]} ${nm}`, lt, CYCLE[(i * 3 + k * 2) % 8], JSON.stringify(c), km(c[0], c[1])]);
  });

function createDb(file = ':memory:') {
  const db = new Database(file);
  db.exec(`CREATE TABLE IF NOT EXISTS assets(
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, type TEXT NOT NULL, status TEXT NOT NULL,
    lat REAL NOT NULL, lon REAL NOT NULL, installed_year INTEGER);
  CREATE TABLE IF NOT EXISTS lines(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, type TEXT NOT NULL, status TEXT NOT NULL, coords TEXT NOT NULL, length_km REAL);
  CREATE TABLE IF NOT EXISTS managers(type TEXT PRIMARY KEY, organisation TEXT, contact TEXT, email TEXT, phone TEXT)`);
  const empty = (t) => !db.prepare(`SELECT COUNT(*) c FROM ${t}`).get().c;
  if (empty('assets')) { const s = db.prepare('INSERT INTO assets(name,type,status,lat,lon,installed_year) VALUES(?,?,?,?,?,?)'); SEED.forEach((r) => s.run(...r)); }
  if (empty('lines')) { const s = db.prepare('INSERT INTO lines(name,type,status,coords,length_km) VALUES(?,?,?,?,?)'); LINES.forEach((r) => s.run(...r)); }
  if (empty('managers')) { const s = db.prepare('INSERT INTO managers VALUES(?,?,?,?,?)'); MANAGERS.forEach((r) => s.run(...r)); }
  return db;
}
module.exports = { createDb, TYPES, LINE_TYPES, STATUSES };
