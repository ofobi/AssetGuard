const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const { createDb } = require('../db');

const checks = fs.readFileSync(path.join(__dirname, '../sql/data_quality_checks.sql'), 'utf8')
  .split('-- check: ').slice(1)
  .map((block) => { const [name, ...rest] = block.split('\n'); return { name: name.trim(), sql: rest.filter((l) => !l.startsWith('--')).join('\n').trim() }; });

const db = createDb(':memory:');
for (const c of checks) {
  test(`TC-SQL-01 data quality: ${c.name} returns no rows`, () => {
    expect(db.prepare(c.sql).all()).toEqual([]);
  });
}
