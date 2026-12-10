-- Each check must return zero rows. Used by tests/data-quality.spec.js and runnable by hand.
-- check: coordinates_out_of_range
SELECT id FROM assets WHERE lat NOT BETWEEN -90 AND 90 OR lon NOT BETWEEN -180 AND 180;
-- check: coordinates_outside_portugal
SELECT id FROM assets WHERE lat NOT BETWEEN 36.9 AND 42.2 OR lon NOT BETWEEN -9.6 AND -6.1;
-- check: duplicate_locations
SELECT lat, lon, COUNT(*) FROM assets GROUP BY lat, lon HAVING COUNT(*) > 1;
-- check: invalid_type_or_status
SELECT id FROM assets WHERE type NOT IN ('water_valve','substation','telecom_cabinet','transit_stop','pipeline_node')
   OR status NOT IN ('operational','maintenance','faulty','decommissioned');
-- check: install_year_in_future
SELECT id FROM assets WHERE installed_year > CAST(strftime('%Y','now') AS INTEGER);
