# Test plan: AssetGuard GIS

**Product:** web portal for managing critical infrastructure assets (water, power, telecom, transit) on a map.
**Goal:** release-ready quality for map visualisation, geospatial data integrity, and location-based workflows.

## Scope and strategy
| Level | What is tested | Tooling |
|---|---|---|
| Functional / API | CRUD, filters, GeoJSON, validation, error codes | Playwright request API |
| Integration | UI <-> API <-> database consistency | Playwright |
| Data quality (SQL) | Coordinate ranges, duplicates, valid enums, dates | SQL checks run in tests |
| UI / regression | Map render, markers, popups, filters, forms | Playwright (Chromium) |
| Security (basic) | Output escaping of asset names | Playwright |
| Exploratory / UAT | Charters below | Manual |

## Risks (highest first)
1. Wrong coordinates (swapped lat/lon, out of region) put assets in the wrong place on the map.
2. Duplicate assets inflate asset counts and maintenance plans.
3. Map markers and list drift out of sync with the database.
4. Unescaped user input breaks the page.

## Exploratory charters (30 min each)
- Add assets by clicking the map at different zoom levels; check that coordinates and markers agree.
- Combine filters, then add and delete assets; look for stale markers or counts.
- Enter boundary values: lat 90 / -90, lon at the Portugal edge, year 1900 and this year, very long names.

## UAT acceptance criteria
- An operator can find an asset on the map, see its status, and add a new one in under a minute.
- Invalid data is rejected with a message that says what to fix.

## Defect report template
`ID | Title | Severity | Steps to reproduce | Expected | Actual | Environment | Evidence (screenshot/trace)`

## Automated test cases
`TC-API-01..12`, `TC-SQL-01` (5 checks), `TC-UI-01..26`: see `tests/`. Each test ID is a traceable requirement check; run `npm test`.
