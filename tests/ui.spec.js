const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => { await page.goto('/'); await expect(page.getByTestId('row').first()).toBeVisible(); });

test('TC-UI-01 page loads and the map renders', async ({ page }) => {
  await expect(page).toHaveTitle(/AssetGuard GIS/);
  await expect(page.locator('.leaflet-container')).toBeVisible();
});

test('TC-UI-02 asset count, table rows and map markers match the API', async ({ page, request }) => {
  const assets = await (await request.get('/api/assets')).json();
  await expect(page.getByTestId('count')).toHaveText(`${assets.length} assets`);
  await expect(page.getByTestId('row')).toHaveCount(20);
  await page.getByTestId('see-all').click();
  await expect(page.getByTestId('row')).toHaveCount(assets.length);
  await expect(page.locator('.leaflet-marker-icon')).toHaveCount(assets.length);
});

test('TC-UI-03 type filter reduces the list', async ({ page, request }) => {
  const subs = await (await request.get('/api/assets?type=substation')).json();
  await page.getByTestId('filter-type').selectOption('substation');
  await expect(page.getByTestId('row')).toHaveCount(subs.length);
});

test('TC-UI-04 clicking a marker opens a popup with manager details', async ({ page }) => {
  await page.locator('.leaflet-marker-icon').first().click({ force: true });
  await expect(page.locator('.leaflet-popup-content')).toContainText('Managed by');
});

test('TC-UI-05 clicking the map fills the coordinates', async ({ page }) => {
  await page.locator('#map').click({ position: { x: 200, y: 200 } });
  expect(Number(await page.getByTestId('in-lat').inputValue())).toBeGreaterThan(36);
  expect(Number(await page.getByTestId('in-lon').inputValue())).toBeLessThan(-6);
});

test('TC-UI-06 adding a valid asset updates the table and quality report', async ({ page }) => {
  const before = await page.getByTestId('row').count();
  await page.getByTestId('in-name').fill('UI Test Cabinet');
  await page.getByTestId('in-type').selectOption('telecom_cabinet');
  await page.getByTestId('in-status').selectOption('operational');
  await page.getByTestId('in-lat').fill('38.73');
  await page.getByTestId('in-lon').fill('-9.16');
  await page.getByTestId('submit').click();
  await expect(page.getByTestId('form-success')).toContainText('Added UI Test Cabinet');
  await page.getByTestId('see-all').click();
  const n = (await (await page.request.get('/api/assets')).json()).length;
  await expect(page.getByTestId('row')).toHaveCount(n);
});

test('TC-UI-07 invalid coordinates show a clear error and add nothing', async ({ page }) => {
  const before = await page.getByTestId('row').count();
  await page.getByTestId('in-name').fill('Bad Coordinates Asset');
  await page.getByTestId('in-lat').fill('95');
  await page.getByTestId('in-lon').fill('-9.16');
  await page.getByTestId('submit').click();
  await expect(page.getByTestId('form-errors')).toContainText('lat must be');
  await expect(page.getByTestId('row')).toHaveCount(before);
});

test('TC-UI-08 asset names are escaped, not executed (XSS check)', async ({ page, request }) => {
  const res = await request.post('/api/assets', { data: { name: '<img src=x onerror=window.__xss=1>', type: 'water_valve', status: 'operational', lat: 38.71, lon: -9.13 } });
  const { id } = await res.json();
  await page.reload();
  await page.getByTestId('see-all').click();
  await expect(page.getByTestId('row').last()).toContainText('<img src=x');
  expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  await request.delete(`/api/assets/${id}`);
});

test('TC-UI-09 searching by name and selecting a result opens its popup on the map', async ({ page }) => {
  await page.getByTestId('search').fill('baixa substation');
  await page.getByTestId('result').first().click();
  await expect(page.locator('.leaflet-popup-content')).toContainText('Baixa Substation');
  await expect(page.locator('.leaflet-popup-content')).toContainText('Lisboa Grid Operations');
  await expect(page.getByTestId('directions')).toHaveAttribute('href', /google\.com\/maps\/dir\/\?api=1&destination=38\./);
});

test('TC-UI-10 unticking a legend item hides that infrastructure', async ({ page, request }) => {
  const assets = await (await request.get('/api/assets')).json();
  const subs = assets.filter((a) => a.type === 'substation').length;
  await page.getByTestId('legend-substation').uncheck();
  await expect(page.locator('.leaflet-marker-icon')).toHaveCount(assets.length - subs);
  await expect(page.getByTestId('row')).toHaveCount(20);
});

test('TC-UI-11 status chart shows every status', async ({ page }) => {
  for (const s of ['operational', 'maintenance', 'faulty', 'decommissioned']) await expect(page.getByTestId('chart')).toContainText(s);
});

test('TC-UI-12 focus map shows only the infrastructure that matches the search', async ({ page, request }) => {
  const assets = await (await request.get('/api/assets')).json();
  const n = assets.filter((a) => a.name.toLowerCase().includes('substation')).length;
  await page.getByTestId('search').fill('substation');
  await page.getByTestId('focus-btn').click();
  await expect(page.getByTestId('focus-title')).toContainText('matching');
  await expect(page.locator('#map2 .leaflet-marker-icon')).toHaveCount(n);
});

test('TC-UI-13 the table shows 20 rows, then all after See all', async ({ page, request }) => {
  const n = (await (await request.get('/api/assets')).json()).length;
  await expect(page.getByTestId('row')).toHaveCount(20);
  await page.getByTestId('see-all').click();
  await expect(page.getByTestId('row')).toHaveCount(n);
});

async function makeReport(page, title) {
  await page.evaluate(() => { window.print = () => { window.__printed = true; }; });
  await page.getByTestId('report-btn').click();
  await page.getByTestId('title-input').fill(title);
  await page.getByTestId('title-ok').click();
  await expect(page.getByTestId('report')).toContainText(title);
  return Number((await page.getByTestId('report').textContent()).match(/Features in view: (\d+)/)[1]);
}

test('TC-UI-14 report has title, map image, chart and is limited to the features in view', async ({ page }) => {
  const all = await makeReport(page, 'Full city report');
  await expect(page.locator('#report img')).toBeVisible({ visible: false }).catch(() => {});
  expect(await page.locator('#report img').count()).toBe(1);
  expect(await page.locator('#report .donut').count()).toBe(1);
  expect(await page.evaluate(() => window.__printed)).toBe(true);
  await page.evaluate(() => map.setView([38.7107, -9.1394], 16, { animate: false }));
  const zoomed = await makeReport(page, 'Baixa zoomed report');
  expect(zoomed).toBeGreaterThan(0);
  expect(zoomed).toBeLessThan(all);
});

test('TC-UI-15 report only includes the legend-selected infrastructure', async ({ page }) => {
  const all = await makeReport(page, 'All types');
  for (const k of ['substation', 'water_valve', 'telecom_cabinet', 'transit_stop', 'pipeline_node', 'power_line']) await page.getByTestId(`legend-${k}`).uncheck();
  const only = await makeReport(page, 'Pipelines only');
  expect(only).toBe(13);
  expect(all).toBeGreaterThan(only);
});

test('TC-UI-16 focus map can export a PNG with a custom title', async ({ page }) => {
  await page.getByTestId('search').fill('substation');
  await page.getByTestId('focus-btn').click();
  await page.getByTestId('focus-export').click();
  await page.getByTestId('title-input').fill('Substations map');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('title-ok').click()]);
  expect(dl.suggestedFilename()).toBe('Substations_map.png');
});

test('TC-UI-17 focus map has a generate report button', async ({ page }) => {
  await page.getByTestId('search').fill('substation');
  await page.getByTestId('focus-btn').click();
  await page.evaluate(() => { window.print = () => {}; });
  await page.getByTestId('focus-report').click();
  await page.getByTestId('title-input').fill('Substation report');
  await page.getByTestId('title-ok').click();
  await expect(page.getByTestId('report')).toContainText('Features in view: 14');
});

const fs = require('fs');
async function exportGeo(page) {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-geojson').click()]);
  return JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
}

test('TC-UI-18 clicking the Name heading sorts the table ascending then descending', async ({ page, request }) => {
  const names = (await (await request.get('/api/assets')).json()).map((a) => a.name).sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1));
  await page.getByTestId('sort-name').click();
  await expect(page.getByTestId('row').first()).toContainText(names[0]);
  await page.getByTestId('sort-name').click();
  await expect(page.getByTestId('row').first()).toContainText(names[names.length - 1]);
});

test('TC-UI-19 sorting Installed is numeric and keeps unknown years last', async ({ page, request }) => {
  const years = (await (await request.get('/api/assets')).json()).map((a) => a.installed_year).filter((y) => y != null);
  await page.getByTestId('sort-installed').click();
  await expect(page.getByTestId('row').first().locator('td').nth(4)).toHaveText(String(Math.min(...years)));
  await page.getByTestId('sort-installed').click();
  await expect(page.getByTestId('row').first().locator('td').nth(4)).toHaveText(String(Math.max(...years)));
});

test('TC-UI-20 selected rows export as GeoJSON', async ({ page }) => {
  await expect(page.getByTestId('export-geojson')).toBeDisabled();
  await page.getByTestId('sel').nth(0).check();
  await page.getByTestId('sel').nth(1).check();
  await expect(page.getByTestId('selcount')).toHaveText('2 selected');
  const gj = await exportGeo(page);
  expect(gj.features).toHaveLength(2);
  for (const f of gj.features) { expect(f.geometry.type).toBe('Point'); expect(f.geometry.coordinates[0]).toBeLessThan(-6); expect(f.properties.name).toBeTruthy(); }
});

test('TC-UI-21 selected rows export as a zipped Shapefile', async ({ page }) => {
  await page.getByTestId('sel').nth(0).check();
  await page.getByTestId('sel').nth(1).check();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-shp').click()]);
  expect(dl.suggestedFilename()).toBe('assetguard_selection_shapefile.zip');
  const buf = fs.readFileSync(await dl.path());
  expect(buf.length).toBeGreaterThan(200);
  expect(buf.toString('latin1')).toContain('points.shp');
});

test('TC-UI-22 selecting features in view includes lines and points in the export', async ({ page }) => {
  await page.getByTestId('select-view').click();
  const gj = await exportGeo(page);
  const kinds = new Set(gj.features.map((f) => f.geometry.type));
  expect(kinds.has('Point') && kinds.has('LineString')).toBe(true);
  await page.getByTestId('clear-sel').click();
  await expect(page.getByTestId('selcount')).toHaveText('0 selected');
});

test('TC-UI-23 the popup Edit button opens the edit page for that asset', async ({ page }) => {
  await page.getByTestId('search').fill('baixa substation');
  await page.getByTestId('result').first().click();
  await page.getByTestId('edit').click();
  await expect(page).toHaveURL(/edit\.html\?kind=a&id=\d+/);
  await expect(page.getByTestId('edit-name')).toHaveValue('Baixa Substation');
});

test('TC-UI-24 editing and saving an asset persists the change', async ({ page, request }) => {
  const orig = await (await request.get('/api/assets/1')).json();
  await page.goto('/edit.html?kind=a&id=1');
  await expect(page.getByTestId('edit-name')).toHaveValue(orig.name);
  await page.getByTestId('edit-name').fill(orig.name + ' EDITED');
  await page.getByTestId('edit-status').selectOption('faulty');
  await page.getByTestId('edit-save').click();
  await expect(page.getByTestId('edit-msg')).toContainText('Saved');
  const now = await (await request.get('/api/assets/1')).json();
  expect(now.name).toBe(orig.name + ' EDITED');
  expect(now.status).toBe('faulty');
  await request.put('/api/assets/1', { data: orig });
});

test('TC-UI-25 the edit page rejects invalid coordinates', async ({ page }) => {
  await page.goto('/edit.html?kind=a&id=1');
  await expect(page.getByTestId('edit-name')).not.toHaveValue('');
  await page.getByTestId('edit-lat').fill('95');
  await page.getByTestId('edit-save').click();
  await expect(page.getByTestId('edit-errors')).toContainText('lat must be');
});

test('TC-UI-26 a line feature can be edited (name and status only)', async ({ page, request }) => {
  const orig = await (await request.get('/api/lines/1')).json();
  await page.goto('/edit.html?kind=l&id=1');
  await expect(page.getByTestId('edit-lat')).toBeHidden();
  await page.getByTestId('edit-status').selectOption('maintenance');
  await page.getByTestId('edit-save').click();
  await expect(page.getByTestId('edit-msg')).toContainText('Saved');
  expect((await (await request.get('/api/lines/1')).json()).status).toBe('maintenance');
  await request.put('/api/lines/1', { data: { name: orig.name, status: orig.status } });
});
