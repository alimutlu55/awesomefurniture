/**
 * A fixture that takes long to build (the designs Auto design makes) is built once and shared: by every call in a test
 * file, by every test file of a run, and by the next run while nothing it is built from has changed.
 *
 *   export const goldenWardrobes = () => builtOnce('golden-wardrobes', build);
 *
 * Before, each test file planned the same six wardrobes again for itself: 784 Auto design runs in one `npm test`, 267 of
 * them different. The tests whose subject is Auto design (golden.test.ts, the planner's own) do not come here: they run
 * the search itself, every time, on the same wardrobes, so what is shared is still proved by a test that plans it.
 *
 * What is kept is told apart by everything it could be built from: every source file under `src`, the tests' helpers and
 * fixtures, the businesses, the packages, Node, and the catalog it is built with (the platform's unless one is named). One changed character and it is
 * built again. Every call gets its own copy, so a test that changes a design changes nobody else's.
 *
 * `FRESH_FIXTURES=1 npm test` keeps nothing and builds everything in each file, as before.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, rmdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { deserialize, serialize } from 'node:v8';
import type { CatalogSource } from '../../src/domain/catalog/catalog-source';
import { PLATFORM_SOURCE } from './platform-catalog';

const ROOT = resolve(import.meta.dirname, '../..');
const STORE = join(ROOT, 'node_modules/.cache/furnidraw-test-fixtures');
/** What a fixture can be built from. Pictures and other files no test imports are left out by their ending. */
const BUILT_FROM = ['src', 'tests/helpers', 'tests/architecture', 'tests/fixtures', 'businesses', 'package-lock.json'];
const READ = /\.(ts|js|cjs|mjs|json)$/, NOT_READ = /\.test\.(ts|cjs)$/;
/** How long a file waits for the one building a fixture before it builds its own, and when a builder is taken for dead. */
const WAIT_MS = 180_000, DEAD_MS = 300_000;

function filesOf(path: string): string[] {
  const at = join(ROOT, path);
  if (!statSync(at).isDirectory()) return [path];
  return readdirSync(at, { recursive: true, withFileTypes: true })
    .filter(e => e.isFile() && READ.test(e.name) && !NOT_READ.test(e.name))
    .map(e => join(e.parentPath, e.name).slice(ROOT.length + 1));
}

let stamp: string | undefined;
/** One hash of every file a fixture can be built from, worked out once per test file. */
function sourceStamp(): string {
  if (stamp) return stamp;
  const hash = createHash('sha1').update(process.version);
  for (const file of BUILT_FROM.flatMap(filesOf).sort()) hash.update('\0' + file + '\0').update(readFileSync(join(ROOT, file)));
  return stamp = hash.digest('hex').slice(0, 20);
}

/** Older sources' fixtures are thrown away when a new source's folder is made: the five newest stay. */
function forgetOld() {
  const folders = readdirSync(STORE).map(name => ({ name, at: statSync(join(STORE, name)).mtimeMs })).sort((a, b) => b.at - a.at);
  for (const old of folders.slice(5)) rmSync(join(STORE, old.name), { recursive: true, force: true });
}

const sleep = (ms: number) => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); };
const held = new Map<string, Buffer>();

/**
 * `build()`'s result, built once for this name, these sources and the catalog source `from` it is built with. The result must be plain data
 * (what a design is): it is copied for every caller.
 */
export function builtOnce<T>(name: string, build: () => T, from: CatalogSource = PLATFORM_SOURCE): T {
  if (process.env.FRESH_FIXTURES) return build();
  const key = name + '-' + createHash('sha1').update(JSON.stringify(from)).digest('hex').slice(0, 12);
  const mine = held.get(key);
  if (mine) return deserialize(mine) as T;
  const folder = join(STORE, sourceStamp()), file = join(folder, key + '.bin'), lock = file + '.building';
  const read = () => { try { return readFileSync(file); } catch { return undefined; } };
  const keep = (bytes: Buffer) => { held.set(key, bytes); return deserialize(bytes) as T; };
  try { mkdirSync(folder, { recursive: false }); forgetOld(); } catch { mkdirSync(folder, { recursive: true }); }
  let bytes = read();
  if (bytes) return keep(bytes);
  // One file builds; the others of the run wait for it rather than plan the same wardrobes beside it.
  const building = () => { try { mkdirSync(lock); return true; } catch { return false; } };
  let builder = building();
  for (const until = Date.now() + WAIT_MS; !builder && !(bytes = read()) && Date.now() < until; sleep(50)) {
    try { if (Date.now() - statSync(lock).mtimeMs > DEAD_MS) rmdirSync(lock); } catch { /* finished, or taken over by another */ }
    builder = building();
  }
  if (bytes) { if (builder) rmdirSync(lock); return keep(bytes); }
  try {
    bytes = serialize(build());
    writeFileSync(file + '.' + process.pid, bytes);
    renameSync(file + '.' + process.pid, file);
    return keep(bytes);
  } finally {
    if (builder) try { rmdirSync(lock); } catch { /* already gone */ }
  }
}
