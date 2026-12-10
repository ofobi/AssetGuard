const { test, expect } = require('@playwright/test');
const valid = { name: 'QA Test Valve', type: 'water_valve', status: 'operational', lat: 38.72, lon: -9.14, installed_year: 2015 };

test('TC-API-01 health endpoint responds ok', async ({ request }) => {
  const res = await request.get('/api/health');
  expect(res.status()).toBe(200);
  expect(await res.json()).toEqual({ status: 'ok' });
});

test('TC-API-02 list returns seeded assets with required fields', async ({ request }) => {
  const assets = await (await request.get('/api/assets')).json();
  expect(assets.length).toBeGreaterThanOrEqual(10);
  for (const a of assets) expect(a).toEqual(expect.objectContaining({ id: expect.any(Number), name: expect.any(String), lat: expect.any(Number), lon: expect.any(Number) }));
});

test('TC-API-03 filters by type and status', async ({ request }) => {
  for (const a of await (await request.get('/api/assets?type=substation')).json()) expect(a.type).toBe('substation');
  for (const a of await (await request.get('/api/assets?status=faulty')).json()) expect(a.status).toBe('faulty');
});

test('TC-API-04 GeoJSON is a valid FeatureCollection with [lon, lat] order', async ({ request }) => {
  const gj = await (await request.get('/api/assets.geojson')).json();
  expect(gj.type).toBe('FeatureCollection');
  for (const f of gj.features) {
    const [lon, lat] = f.geometry.coordinates;
    expect(f.geometry.type).toBe('Point');
    expect(lon).toBeGreaterThan(-9.6); expect(lon).toBeLessThan(-6.1);
    expect(lat).toBeGreaterThan(36.9); expect(lat).toBeLessThan(42.2);
  }
});

test('TC-API-05 create, read, update and delete an asset', async ({ request }) => {
  const created = await request.post('/api/assets', { data: { ...valid, name: 'QA CRUD Valve' } });
  expect(created.status()).toBe(201);
  const { id } = await created.json();
  expect((await (await request.get(`/api/assets/${id}`)).json()).name).toBe('QA CRUD Valve');
  const upd = await request.put(`/api/assets/${id}`, { data: { ...valid, name: 'QA CRUD Valve', status: 'faulty' } });
  expect((await upd.json()).status).toBe('faulty');
  expect((await request.delete(`/api/assets/${id}`)).status()).toBe(204);
  expect((await request.get(`/api/assets/${id}`)).status()).toBe(404);
});

const invalid = {
  'latitude above 90': { lat: 95 }, 'latitude not a number': { lat: 'abc' }, 'longitude outside Portugal': { lon: 10 },
  'unknown type': { type: 'bridge' }, 'unknown status': { status: 'broken' }, 'name too short': { name: 'ab' }, 'year before 1900': { installed_year: 1800 },
};
for (const [label, patch] of Object.entries(invalid)) {
  test(`TC-API-06 rejects invalid input: ${label}`, async ({ request }) => {
    const res = await request.post('/api/assets', { data: { ...valid, ...patch } });
    expect(res.status()).toBe(400);
    expect((await res.json()).errors.length).toBeGreaterThan(0);
  });
}

test('TC-API-07 rejects duplicate name and location with 409', async ({ request }) => {
  const data = { ...valid, name: 'QA Duplicate Valve' };
  const first = await request.post('/api/assets', { data });
  expect((await request.post('/api/assets', { data })).status()).toBe(409);
  await request.delete(`/api/assets/${(await first.json()).id}`);
});

test('TC-API-08 unknown id returns 404', async ({ request }) => {
  expect((await request.get('/api/assets/999999')).status()).toBe(404);
});

test('TC-API-09 quality report matches the asset list', async ({ request }) => {
  const assets = await (await request.get('/api/assets')).json();
  const report = await (await request.get('/api/quality-report')).json();
  expect(report.total).toBe(assets.length);
  expect(report.byStatus.reduce((n, s) => n + s.n, 0)).toBe(assets.length);
  expect(report.missingInstallYear).toBe(assets.filter((a) => a.installed_year == null).length);
});

test('TC-API-10 lines have valid geometry, a known type and a manager', async ({ request }) => {
  const lines = await (await request.get('/api/lines')).json();
  expect(lines.length).toBeGreaterThanOrEqual(20);
  for (const l of lines) {
    expect(['pipeline', 'power_line']).toContain(l.type);
    expect(l.coords.length).toBeGreaterThanOrEqual(2);
    expect(l.length_km).toBeGreaterThan(0);
    expect(l.organisation).toBeTruthy();
  }
});

test('TC-API-11 every asset type has a manager with contact details', async ({ request }) => {
  const managers = await (await request.get('/api/managers')).json();
  expect(managers.length).toBe(7);
  for (const a of await (await request.get('/api/assets')).json()) { expect(a.organisation).toBeTruthy(); expect(a.email).toContain('@'); }
});

test('TC-API-12 a line can be read and edited, with validation and 404', async ({ request }) => {
  const orig = await (await request.get('/api/lines/1')).json();
  expect((await request.put('/api/lines/1', { data: { name: orig.name, status: 'faulty' } })).status()).toBe(200);
  expect((await (await request.get('/api/lines/1')).json()).status).toBe('faulty');
  expect((await request.put('/api/lines/1', { data: { name: 'ab', status: 'faulty' } })).status()).toBe(400);
  expect((await request.put('/api/lines/1', { data: { name: orig.name, status: 'broken' } })).status()).toBe(400);
  expect((await request.put('/api/lines/999999', { data: { name: 'abc', status: 'faulty' } })).status()).toBe(404);
  await request.put('/api/lines/1', { data: { name: orig.name, status: orig.status } });
});
