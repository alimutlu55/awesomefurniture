import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { BUSINESS_ID_PATTERN } from '../../src/setup/domain/business/business-host';
import { PUBLIC_BUSINESS } from '../../src/setup/domain/platform-catalog';

const MIGRATIONS = 'supabase/migrations';
const migration = readdirSync(MIGRATIONS).filter(f => f.endsWith('_businesses.sql')).sort();

test('the businesses table checks the same id pattern as the domain', () => {
  assert.equal(migration.length, 1, 'one migration creates the businesses table');
  const sql = readFileSync(`${MIGRATIONS}/${migration[0]}`, 'utf8');
  const checks = [...sql.matchAll(/id text primary key check \(id ~ '([^']+)'\)/g)].map(m => m[1]);
  assert.equal(checks.length, 1, 'the businesses id check is found in the migration');
  assert.equal(checks[0], BUSINESS_ID_PATTERN.source);
});

test('the public app\'s business is a row of the businesses table and every design\'s default', () => {
  const sql = readFileSync(`${MIGRATIONS}/${migration[0]}`, 'utf8');
  const row = sql.match(/insert into public\.businesses \(id\) values \('([^']+)'\)/)?.[1];
  const fallback = sql.match(/add column business_id text not null default '([^']+)'/)?.[1];
  assert.equal(row, PUBLIC_BUSINESS);
  assert.equal(fallback, PUBLIC_BUSINESS);
});
