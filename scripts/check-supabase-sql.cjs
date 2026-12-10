// Runs the SQL tests (supabase/tests/*.sql) on a throwaway local Postgres: a fresh cluster in a temporary directory,
// reachable only through a Unix socket, with supabase/tests/local/supabase-stub.sql standing in for what Supabase
// provides, then every migration in file order. Each test runs with ON_ERROR_STOP; one line per file. The cluster is
// stopped and removed afterwards, also on failure. Not part of `npm run check` (CI has no Postgres server).
//
// An upgrade check for a migration: supabase/tests/local/upgrade/<migration>.before.sql runs just before that
// migration is applied and <migration>.after.sql just after (rows that existed before it, and what it made of them).
//
//   npm run check:supabase-sql      exit 0 all passed, 1 a step failed, 2 no Postgres binaries found
const { execFileSync, spawnSync } = require('node:child_process');
const { existsSync, mkdtempSync, mkdirSync, readdirSync, rmSync, chmodSync, chownSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');

const ROOT = resolve(__dirname, '..');
const MIGRATIONS = join(ROOT, 'supabase/migrations'), TESTS = join(ROOT, 'supabase/tests');
const STUB = join(TESTS, 'local/supabase-stub.sql'), UPGRADE = join(TESTS, 'local/upgrade');
const HAS = dir => ['initdb', 'pg_ctl', 'postgres', 'psql'].every(bin => existsSync(join(dir, bin)));

function binaries() {
  try {
    const dir = execFileSync('pg_config', ['--bindir'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    if (HAS(dir)) return dir;
  } catch { /* no pg_config: look in the usual place */ }
  const base = '/usr/lib/postgresql';
  const versions = existsSync(base) ? readdirSync(base).filter(v => HAS(join(base, v, 'bin'))) : [];
  versions.sort((a, b) => Number(b) - Number(a));
  return versions.length ? join(base, versions[0], 'bin') : null;
}

const bin = binaries();
if (!bin) {
  console.error('No Postgres server binaries found (pg_config --bindir or /usr/lib/postgresql/*/bin). Install Postgres to run the SQL tests.');
  process.exit(2);
}
// initdb and postgres refuse to run as root: run them as nobody, in a directory nobody owns.
const asRoot = process.getuid?.() === 0;
const nobody = asRoot ? Number(execFileSync('id', ['-u', 'nobody'], { encoding: 'utf8' }).trim()) : null;
const server = (tool, args) => {
  const [cmd, argv] = asRoot ? ['runuser', ['-u', 'nobody', '--', join(bin, tool), ...args]] : [join(bin, tool), args];
  const run = spawnSync(cmd, argv, { encoding: 'utf8' });
  if (run.status !== 0) throw new Error(`${tool} failed:\n${run.stdout}${run.stderr}`);
};

const dir = mkdtempSync(join(tmpdir(), 'supabase-sql-'));
const data = join(dir, 'data');
let started = false;
function cleanUp() {
  if (started) { try { server('pg_ctl', ['-D', data, '-m', 'immediate', 'stop']); } catch { /* already down */ } started = false; }
  rmSync(dir, { recursive: true, force: true });
}
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { cleanUp(); process.exit(1); });

function psql(file) {
  const run = spawnSync(join(bin, 'psql'), ['-X', '-q', '-h', dir, '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-f', file],
    { encoding: 'utf8' });
  return { ok: run.status === 0, output: (run.stderr.trim() || run.stdout.trim()) };
}
let failed = 0;
function step(label, file) {
  const { ok, output } = psql(file);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`);
  if (!ok) { failed++; console.log(output.replace(/^/gm, '     ')); }
  return ok;
}

try {
  chmodSync(dir, 0o755);
  if (asRoot) chownSync(dir, nobody, -1);
  mkdirSync(data);
  if (asRoot) chownSync(data, nobody, -1);
  server('initdb', ['-A', 'trust', '-U', 'postgres', '-E', 'UTF8', '--no-locale', '-D', data]);
  server('pg_ctl', ['-D', data, '-l', join(dir, 'server.log'), '-w', '-o', `-c listen_addresses='' -k ${dir}`, 'start']);
  started = true;
  const applied = step('supabase stub', STUB)
    && readdirSync(MIGRATIONS).filter(f => f.endsWith('.sql')).sort().every(migration => {
      const name = migration.replace(/\.sql$/, '');
      const hook = when => join(UPGRADE, `${name}.${when}.sql`);
      return (!existsSync(hook('before')) || step(`upgrade: before ${migration}`, hook('before')))
        && step(`migration ${migration}`, join(MIGRATIONS, migration))
        && (!existsSync(hook('after')) || step(`upgrade: after ${migration}`, hook('after')));
    });
  if (applied) for (const test of readdirSync(TESTS).filter(f => f.endsWith('.sql')).sort()) step(`test ${test}`, join(TESTS, test));
} catch (error) {
  failed++;
  console.error(error.message);
} finally {
  cleanUp();
}
console.log(failed ? `${failed} step(s) failed` : 'All SQL checks passed');
process.exit(failed ? 1 : 0);
