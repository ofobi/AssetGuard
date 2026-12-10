# AssetGuard GIS

A GIS web app for managing critical infrastructure assets (water valves, substations, telecom cabinets, transit stops, pipeline nodes) on an interactive map, **with a full automated QA suite**. Built as a portfolio project for GIS-focused QA engineering.

**Stack:** Node.js, Express, SQLite, Leaflet | **QA:** Playwright (UI + API), SQL data-quality checks, GitHub Actions CI

## Features
- Interactive map with 70 point assets (water valves, substations, telecom cabinets, transit stops, pipeline junctions) shown with distinct symbols, plus 26 line features (water mains and power lines)
- Search by name: pick a result and the map zooms to it and opens its popup; a **Focus map** shows only the matching (or ticked) infrastructure on a second map
- Legend with tick boxes to show or hide each infrastructure type
- Status chart (donut and stacked bars), filters, add-asset form with validation, data-quality report
- Rich popups with status, install year or length, and the managing organisation's contact details
- **Generate report** and **Export map** (PNG with title, north arrow and scale bar): ask for a title, then use only the features visible at the current zoom and legend selection; the report adds a map image, status chart, feature table and managers
- **Directions** button in every popup opens Google Maps directions in a new tab
- Table shows the first 20 assets with a **See all** button
- Sortable table headings (click to sort ascending or descending), row checkboxes, and **Select features in view**; export the selection as **GeoJSON** or a zipped **Shapefile** (points and lines in separate layers, WGS84)
- **Edit** button in every popup opens an edit page to change and save an asset (name, type, status, location, install year) or a line (name, status)
- GeoJSON export at `/api/assets.geojson`; REST API for assets, lines, and managers

## Run
```bash
npm install
npm start            # http://localhost:3000
```

## Test
```bash
npx playwright install chromium
npm test             # UI + API + SQL checks
npm run report       # open the HTML report
```

## What the QA suite covers
Functional, integration, regression, exploratory (charters), and UAT criteria: see [docs/TEST_PLAN.md](docs/TEST_PLAN.md). API testing, SQL checks (`sql/`), Git, and CI/CD (`.github/workflows/ci.yml`) run on every push.

## Deploy
Push to GitHub, then create a Web Service on Render or Railway: build `npm install`, start `npm start`. Data resets on restart unless you attach a persistent disk and set `DB_PATH`.
