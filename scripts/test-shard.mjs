/**
 * The tests of `npm test`, one part of several, the parts made equally long: CI runs them side by side.
 *
 *   node scripts/test-shard.mjs 3/8        the third of eight parts (CI runs twelve)
 *   node scripts/test-shard.mjs 3/8 --list the files of that part, with the seconds each is expected to take
 *   node scripts/test-shard.mjs --record   every file timed, written to tests/fixtures/test-timings.json
 *
 * `node --test --test-shard` shares the files out by their place in the list, so one part got the three longest and ran
 * four times as long as another. Here each file goes, longest first, to the part that is shortest so far, by the seconds
 * recorded for it; a file not recorded yet counts as a usual one. Every file is in exactly one part, whatever the timings
 * say: they only decide which. Record again when the parts drift apart (a part's seconds are printed when it runs).
 */
import { spawn } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';

const TIMINGS = 'tests/fixtures/test-timings.json';
const files = [
  ...readdirSync('tests').filter(f => f.endsWith('.test.cjs')).map(f => 'tests/' + f),
  ...readdirSync('tests/architecture').filter(f => f.endsWith('.test.ts')).map(f => 'tests/architecture/' + f),
].sort();

/** One file run as `npm test` runs it; resolves with whether it passed and the seconds it took. */
const run = (args, stdio) => new Promise(done => {
  const started = performance.now();
  spawn(process.execPath, ['--import', 'tsx', '--test', ...args], { stdio }).on('close', code => done({ ok: code === 0, seconds: (performance.now() - started) / 1000 }));
});

if (process.argv.includes('--record')) {
  const seconds = {}, failed = [], queue = [...files], started = performance.now();
  const worker = async () => { for (let file; (file = queue.shift());) { const r = await run([file], 'ignore'); seconds[file] = Math.round(r.seconds * 10) / 10; if (!r.ok) failed.push(file); } };
  await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 1) }, worker));
  writeFileSync(TIMINGS, JSON.stringify(Object.fromEntries(files.map(f => [f, seconds[f]])), null, 1) + '\n');
  console.log(`${files.length} files in ${Math.round((performance.now() - started) / 1000)} s, ${failed.length} failing${failed.length ? ': ' + failed.join(', ') : ''}. Written to ${TIMINGS}.`);
  process.exit(failed.length ? 1 : 0);
}

const [at, of] = (process.argv[2] ?? '').split('/').map(Number);
if (!(at >= 1 && at <= of)) { console.error('Which part? node scripts/test-shard.mjs 3/8'); process.exit(2); }
const recorded = JSON.parse(readFileSync(TIMINGS, 'utf8'));
const known = Object.values(recorded).sort((a, b) => a - b), usual = known[Math.floor(known.length / 2)] ?? 1;
const weight = file => recorded[file] ?? usual;
const parts = Array.from({ length: of }, () => ({ files: [], seconds: 0 }));
for (const file of [...files].sort((a, b) => weight(b) - weight(a) || a.localeCompare(b))) {
  const shortest = parts.reduce((least, part) => part.seconds < least.seconds ? part : least);
  shortest.files.push(file);
  shortest.seconds += weight(file);
}
if (parts.reduce((n, part) => n + part.files.length, 0) !== files.length) throw new Error('A test file is in no part.');
const mine = parts[at - 1];
if (process.argv.includes('--list')) { for (const file of mine.files) console.log(String(weight(file)).padStart(6), file); process.exit(0); }
console.log(`Part ${at} of ${of}: ${mine.files.length} of ${files.length} files, ${Math.round(mine.seconds)} s of them as recorded (the parts: ${parts.map(p => Math.round(p.seconds)).join(', ')}).`);
// Every processor works: a CI machine has nothing else to do.
const { ok } = await run(['--test-concurrency=' + availableParallelism(), ...mine.files], 'inherit');
process.exit(ok ? 0 : 1);
