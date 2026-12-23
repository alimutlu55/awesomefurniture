import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { parseBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { GATE_SOURCES } from '../helpers/resolved-catalog-record';

/**
 * The equality gate (B91): what every source resolves to and creates is recorded in
 * `tests/fixtures/resolved-catalogs/<source>.json`, each in its own process with that source installed, and must not
 * move while profiles are written out complete. `closed` shares minimal's profile. Re-record only with `UPDATE_GOLDEN=1`,
 * for an intended change, and say why in the commit.
 */

const run = promisify(execFile);
const RECORDER = resolve(import.meta.dirname, '../helpers/resolved-catalog-record.ts');
const FIXTURES = resolve(import.meta.dirname, '../fixtures/resolved-catalogs');
const fixture = (source: string) => resolve(FIXTURES, `${source}.json`);

for (const source of GATE_SOURCES) {
  test(`${source} resolves and creates exactly as recorded`, async () => {
    const { stdout } = await run(process.execPath, ['--import', 'tsx', RECORDER, source], { maxBuffer: 64 * 1024 * 1024 });
    const recorded = JSON.parse(stdout);
    if (process.env.UPDATE_GOLDEN) {
      mkdirSync(FIXTURES, { recursive: true });
      writeFileSync(fixture(source), JSON.stringify(recorded, null, 2) + '\n');
      return;
    }
    assert.ok(existsSync(fixture(source)), `${source}: no fixture; record it with UPDATE_GOLDEN=1`);
    const expected = JSON.parse(readFileSync(fixture(source), 'utf8'));
    for (const part of Object.keys(expected)) {
      if (part === 'pieces') continue;
      assert.deepEqual(recorded[part], expected[part], `${source}: ${part}`);
    }
    assert.deepEqual(Object.keys(recorded.pieces), Object.keys(expected.pieces), `${source}: creation paths`);
    for (const path of Object.keys(expected.pieces)) assert.deepEqual(recorded.pieces[path], expected.pieces[path], `${source}: ${path}`);
  });
}

/** At most 40 ms on a person's computer. A shared CI machine measures 41 to 81 ms for the same work from one run to the
 * next, so there the limit only catches a real slowdown. */
const LIMIT_MS = process.env.CI ? 120 : 40;

test(`parse plus resolve of furnidraw's complete profile takes at most ${LIMIT_MS} ms (best of 20, after a warm-up)`, () => {
  const text = readFileSync(resolve(import.meta.dirname, '../../businesses/furnidraw/profile.json'), 'utf8');
  // Warmed up first, then the best of 20, so a busy CI shard measures the work and not the wait.
  for (let i = 0; i < 3; i++) resolveCatalog(parseBusinessProfile(JSON.parse(text)), { business: 'furnidraw' });
  const times = Array.from({ length: 20 }, () => {
    const start = performance.now();
    const result = resolveCatalog(parseBusinessProfile(JSON.parse(text)), { business: 'furnidraw' });
    const took = performance.now() - start;
    assert.ok(result.ok, JSON.stringify(!result.ok && result.problems));
    return took;
  });
  const best = Math.min(...times);
  console.log(`best of 20: ${best.toFixed(1)} ms`);
  assert.ok(best <= LIMIT_MS, `best of 20: ${best.toFixed(1)} ms`);
});
