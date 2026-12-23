/**
 * The fit proof over every kind of piece, fitting and door the app builds (scripts/lib/fit-cases.ts). CI runs it on every
 * push beside the build (the `fit` job) and `npm run check` runs it: one piece that cannot stand shut, open or close again
 * fails the check. It is not in `npm run build`, and it does not walk every millimetre: that was 53,153 cases and nine
 * minutes of every deploy's build.
 *
 *   npm run check:fit                        each piece at the ends of its sizes and where it starts
 *   npm run check:fit -- --only=rooms,sets   some groups
 *   npm run check:fit -- --step=.1           every size between too, the widths every millimetre (by hand: it takes minutes)
 *   npm run check:fit -- --all               every defect, not the first of each kind
 */
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';

interface Found { readonly group: string; readonly name: string; readonly mark: string; readonly rule: string; readonly what: string }
interface Shard { readonly cases: number; readonly pieces: number; readonly refused: number; readonly blocked: number; readonly found: readonly Found[]; readonly slow: readonly [string, number][] }
const option = (name: string) => process.argv.find(a => a.startsWith('--' + name + '='))?.split('=')[1];
const step = option('step') === undefined ? undefined : Number(option('step')), only = option('only')?.split(','), shard = option('shard');

if (shard) {
  const { fitCases } = await import('./lib/fit-cases');
  const { fitDefects } = await import('../src/build/domain/fit/fit-proof');
  const { makePlacedPiece } = await import('../src/build/domain/make-parts');
  const { placePieces } = await import('../src/layout/domain/room-pieces');
  const { leafSize } = await import('../src/checks/domain/drawings/manufacturing-rules/leaf-size');
  const { platformStudio } = await import('../src/catalogue/domain/studio-context');
  const studioCtx = platformStudio();
  const [at, of] = shard.split('/').map(Number) as [number, number];
  const cases = fitCases(step).filter(c => !only || only.includes(c.group)).filter((_, i) => i % of === at);
  const found: Found[] = [], slow: [string, number][] = [];
  let pieces = 0, refused = 0, blocked = 0;
  for (const c of cases) {
    const started = performance.now();
    let input: ReturnType<typeof c.input>;
    // A ready-made set or room the app itself would refuse to build is as wrong as a piece that does not fit.
    try { input = c.input(); } catch (e) { found.push({ group: c.group, name: c.name, mark: '', rule: 'built', what: (e as Error).message }); continue; }
    if (!input) { refused++; continue; }
    const placed = placePieces(studioCtx, input);
    for (const p of placed) {
      const made = makePlacedPiece(studioCtx, p, placed);
      if (!made) continue;
      pieces++;
      const defects = fitDefects(studioCtx, made);
      if (!defects.length) continue;
      // A door past the leaf limits, or too short for its hinges, is told so already (leaf-size.ts) and the editor keeps no
      // edit that makes one (misfit.ts): what is wrong with that door is not counted again. Anything else in the piece is.
      const outOfSize = new Set(leafSize(studioCtx, input, placed).filter(f => f.marks.includes(p.mark)).map(f => f.at?.board));
      const own = defects.filter(d => ![d.board, ...d.between ?? []].some(b => b !== undefined && outOfSize.has(b)));
      if (own.length < defects.length) blocked++;
      for (const d of own) found.push({ group: c.group, name: c.name, mark: p.mark, rule: d.rule, what: d.what });
    }
    slow.push([c.name, performance.now() - started]);
  }
  process.stdout.write(JSON.stringify({ cases: cases.length, pieces, refused, blocked, found, slow: slow.sort((a, b) => b[1] - a[1]).slice(0, 3) } satisfies Shard));
} else {
  // A build machine's few processors all work; a larger one keeps two for what else runs on it.
  const started = performance.now(), cpus = availableParallelism(), workers = cpus <= 4 ? cpus : Math.min(8, cpus - 2);
  const run = (i: number) => new Promise<Shard>((done, fail) => {
    const child = spawn(process.execPath, ['--import', 'tsx', fileURLToPath(import.meta.url), `--shard=${i}/${workers}`, ...(step === undefined ? [] : [`--step=${step}`]), ...(only ? ['--only=' + only.join(',')] : [])], { stdio: ['ignore', 'pipe', 'inherit'] });
    let out = '';
    child.stdout.on('data', (d: Buffer) => { out += d.toString(); });
    child.on('error', fail);
    child.on('close', code => { if (code !== 0) fail(new Error('The fit check stopped early (shard ' + i + ').')); else done(JSON.parse(out) as Shard); });
  });
  const shards = await Promise.all(Array.from({ length: workers }, (_, i) => run(i)));
  const found = shards.flatMap(s => s.found), sum = (k: 'cases' | 'pieces' | 'refused' | 'blocked') => shards.reduce((n, s) => n + s[k], 0);
  const shown = new Map<string, { first: Found; count: number; where: Set<string> }>();
  for (const f of found) {
    const key = process.argv.includes('--all') ? JSON.stringify(f) : f.group + '|' + f.rule + '|' + f.what.replace(/[\d.]+/g, '#'), was = shown.get(key);
    if (was) { was.count++; was.where.add(f.name); } else shown.set(key, { first: f, count: 1, where: new Set([f.name]) });
  }
  for (const { first, count, where } of [...shown.values()].sort((a, b) => b.count - a.count))
    console.error(`${first.group}: ${first.name} ${first.mark}: ${first.what}${count > 1 ? `  (${count} times, in ${where.size} of them)` : ''}`);
  console.log(`Fit: ${sum('pieces')} pieces in ${sum('cases')} cases (${sum('refused')} sizes the editor refuses, ${sum('blocked')} pieces with a door out of size), ${found.length} defects, ${Math.round((performance.now() - started) / 1000)} s.`);
  if (process.argv.includes('--slow')) console.log(shards.flatMap(s => s.slow).sort((a, b) => b[1] - a[1]).slice(0, 8));
  if (found.length) process.exitCode = 1;
}
