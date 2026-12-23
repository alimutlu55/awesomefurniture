// The hole a worktop has for a sink or a hob (kitchen/worktop-cutouts.ts) is one rule: its size and place are the same in
// the cutting list, on the set-out sheet, in the factory's files and in the 3D view.
import type { DrawingPiece } from '../../src/furniture/domain/placed-piece';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cuttingList } from '../../src/build/domain/drawings/cutting-list';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { technicalDrawings } from '../../src/documents/domain/technical-drawings';
import { compileFactoryJob, exportJobDxf } from '../../src/documents/domain/factory/compile-factory-job';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import type { KitchenUnitKey } from '../../src/design/domain/kitchen/kitchen-units';
import { worktopsOf } from '../../src/layout/domain/kitchen/on-worktop';
import { bowlUnder, cutoutCorners, sinkBowl, worktopCutouts } from '../../src/layout/domain/kitchen/worktop-cutouts';
import type { WorktopUnit } from '../../src/layout/domain/kitchen/worktop-places';

const unit = (id: number, key: KitchenUnitKey, x: number, z: number, size: { w?: number; d?: number } = {}, angle = 0): WorktopUnit => {
  const state = { ...createKitchenDesign(PLATFORM_STUDIO, key), ...size };
  return { id, x, y: key === 'base' ? 0 : 90, z, angle, state };
};
/** Two 80 cm base units, x from -80 to 80; the worktop's middle is 1 cm in front of theirs (its overhang). */
const bases = () => [unit(1, 'base', -40, 0, { w: 80 }), unit(2, 'base', 40, 0, { w: 80 })];
const cuts = (...fixtures: WorktopUnit[]) => { const units = [...bases(), ...fixtures]; return worktopCutouts(PLATFORM_STUDIO, worktopsOf(PLATFORM_STUDIO, units), units); };
const cm = (n: number) => Math.round(n * 1000) / 1000;
const pieces = (units: readonly WorktopUnit[]): DrawingPiece[] => units.map(u => ({ id: Number(u.id), name: 'K' + u.id, x: u.x, y: u.y ?? 0, z: u.z, angle: u.angle, design: u.state }));

test('a hole lies a little inside the rim: a 60 cm hob 56 × 49, a sink its size less 1 cm all round', () => {
  const [hob] = cuts(unit(3, 'hob-top', 0, 1)), [sink] = cuts(unit(3, 'sink-top', -30, 1));
  assert.deepEqual([hob!.length, hob!.width, hob!.radius], [56, 49, .5]);
  assert.deepEqual([sink!.length, sink!.width, sink!.radius], [78, 48, 1.5]);
  assert.deepEqual([sink!.along, sink!.across].map(cm), [50, 30]);
  const { left, right, back, front } = sink!.board;
  assert.deepEqual([left, right, back, front].map(cm), [11, 71, 6, 6]);
});

test('a hole never comes nearer to an edge than the least board; one off its worktop has none', () => {
  const [near] = cuts(unit(3, 'sink-top', -40, 8));
  assert.equal(cm(near!.board.front), 3);
  assert.equal(cm(near!.board.left), 3);
  assert.ok(near!.width < 48);
  assert.deepEqual(cuts(unit(3, 'sink-top', 300, 1)), []);
  assert.deepEqual(cuts({ ...unit(3, 'sink-top', 0, 1), y: 120 }), []);
});

test('a quarter turn swaps its size, any other turn keeps it and turns its corners', () => {
  const [quarter] = cuts(unit(3, 'sink-top', 0, 1, { w: 50, d: 35 }, 90)), [turned] = cuts(unit(3, 'sink-top', 0, 1, { w: 40, d: 35 }, 30));
  assert.deepEqual([quarter!.length, quarter!.width, quarter!.turn].map(cm), [33, 48, 0]);
  assert.deepEqual([turned!.length, turned!.width, turned!.turn].map(cm), [38, 33, 30]);
  const [a, b] = cutoutCorners(turned!);
  assert.equal(cm(Math.hypot(b!.x - a!.x, b!.z - a!.z)), 38);
  // Turned a quarter turn less from a worktop that is itself turned: the same hole.
  assert.equal(cm(Math.atan2(-(b!.z - a!.z), b!.x - a!.x) * 180 / Math.PI), 30);
});

test('a sink built into a cabinet has its hole too, in its own section', () => {
  const holder = unit(1, 'base', 0, 0, { w: 60 }); holder.state.secs[0] = [{ k: 'sink', h: 72 }];
  const [cut] = worktopCutouts(PLATFORM_STUDIO, worktopsOf(PLATFORM_STUDIO, [holder]), [holder]);
  assert.deepEqual(cut!.of.item, { i: 0, j: 0 });
  assert.deepEqual([cut!.length, cut!.width, cut!.along, cut!.across].map(cm), [54, 48, 30, 30]);
});

test("the bowl stays inside its cabinet's sides, back and front, wherever the sink stands", () => {
  for (const [w, x, z] of [[80, -40, 1], [80, -25, 1], [40, -20, 1], [60, 10, 4], [120, -15, -1]] as const) {
    const units = [...bases(), unit(3, 'sink-top', x, z, { w })], tops = worktopsOf(PLATFORM_STUDIO, units), [cut] = worktopCutouts(PLATFORM_STUDIO, tops, units);
    const under = bowlUnder(PLATFORM_STUDIO, tops, units, cut!)!, left = x + under.bowl.x0 - under.cabinet.x, right = x + under.bowl.x1 - under.cabinet.x;
    assert.ok(left >= -40 + 1.8 && right <= 40 - 1.8, `${w} cm sink at ${x}: ${left} to ${right}`);
    assert.ok(z + under.bowl.z0 >= -29 + .3 && z + under.bowl.z1 <= 29);
    assert.ok(under.bowl.x1 > under.bowl.x0 && under.bowl.z1 > under.bowl.z0);
  }
  const free = sinkBowl({ w: 80, d: 50 }), units = [...bases(), unit(3, 'sink-top', -40, 1)], tops = worktopsOf(PLATFORM_STUDIO, units);
  assert.deepEqual(bowlUnder(PLATFORM_STUDIO, tops, units, worktopCutouts(PLATFORM_STUDIO, tops, units)[0]!)!.bowl, free, 'over the middle of its cabinet it is whole');
});

test('the cutting list, the schedule, the set-out sheet and the factory job give the same hole', () => {
  const input = { pieces: pieces([...bases(), unit(3, 'sink-top', -34, 1, { w: 70 }), unit(4, 'hob-top', 40, 1)]) }, placed = placePieces(PLATFORM_STUDIO, input);
  const top = cuttingList(PLATFORM_STUDIO, placed).flatMap(t => t.rows).find(row => row[1] === 'Worktop')!;
  assert.equal(top[8], "cut-out K3 680 × 480, 120 from the left end, 60 from the front edge, R15; cut-out K4 560 × 490, 920 from the left end, 55 from the front edge, R5; check against the maker's template");
  const sheets = technicalDrawings(PLATFORM_STUDIO, input), schedule = sheets.find(s => s.title === 'Appliance schedule')!.table!;
  assert.match(schedule.rows.find(row => row[0]!.startsWith('K3'))![4]!, /cut-out K3 680 × 480, 120 from the left end, 60 from the front edge, R15/);
  const sheet = sheets.find(s => s.title === 'K3 Sink setting out')!.views[1]!.items;
  assert.ok(sheet.some(i => i.kind === 'dims' && i.stops.join() === '0,120,800,1600'));
  assert.ok(sheet.some(i => i.kind === 'dims' && i.stops.join() === '0,60,540,600'));
  assert.ok(sheet.some(i => i.kind === 'line' && i.stroke === 'hidden' && i.closed && Math.min(...i.points.map(p => p.x)) === 120 && Math.max(...i.points.map(p => p.x)) === 800));
  const job = compileFactoryJob(PLATFORM_STUDIO, input), slab = job.tree.runs.find(r => r.kind === 'worktop')!.parts[0]!;
  assert.deepEqual(slab.cutouts!.map(c => [c.fixtureMark, c.lengthMm, c.widthMm, c.centerAlongMm, c.centerAcrossMm, c.cornerRadiusMm]), [['K3', 680, 480, 460, 300, 15], ['K4', 560, 490, 1200, 300, 5]]);
  assert.equal(slab.note, top[8]);
  const dxf = exportJobDxf(job).flatMap(d => d.entities).find(e => e.layer === 'CUTOUT_ZTHRU');
  assert.ok(dxf?.kind === 'polyline' && dxf.points.length === 8 && dxf.points.some(p => p.bulge), 'its corners are rounded in the drawing for the router');
});

test("the top board of the cabinet a bowl hangs in is listed as cut open; two rails under the worktop are open already", () => {
  const tops = (method?: string) => {
    const units = [...bases(), unit(3, 'sink-top', -40, 1)], sinkCabinet = units[0]!;
    if (method) Object.assign(sinkCabinet.state, { construction: { ...(sinkCabinet.state as { construction?: object }).construction, methods: { carcass: method } } });
    return cuttingList(PLATFORM_STUDIO, placePieces(PLATFORM_STUDIO, { pieces: pieces(units) })).flatMap(t => t.rows).filter(row => /^Top/.test(row[1]!)).map(row => [row[0], row[1], /cut open for the bowl of K3/.test(row[8]!)]);
  };
  assert.deepEqual(tops(), [['K1', 'Top', true], ['K2', 'Top', false]]);
  assert.deepEqual(tops('rail-top').filter(row => row[0] === 'K1'), [['K1', 'Top rail', false], ['K1', 'Top rail', false]]);
});

test("the factory's holes stay sensible from a 40 cm sink to a 90 cm hob, and a turned one is cut by hand", () => {
  const hole = (fixture: WorktopUnit) => compileFactoryJob(PLATFORM_STUDIO, { pieces: pieces([...bases(), fixture]) }).tree.runs.find(r => r.kind === 'worktop')!.parts[0]!;
  assert.deepEqual(hole(unit(3, 'sink-top', 0, 1, { w: 40 })).cutouts!.map(c => [c.lengthMm, c.widthMm]), [[380, 480]]);
  assert.deepEqual(hole(unit(3, 'hob-top', 0, 1, { w: 90 })).cutouts!.map(c => [c.lengthMm, c.widthMm]), [[860, 490]]);
  const input = { pieces: pieces([...bases(), unit(3, 'sink-top', 0, 1, { w: 40, d: 35 }, 30)]) }, job = compileFactoryJob(PLATFORM_STUDIO, input);
  const slab = job.tree.runs.find(r => r.kind === 'worktop')!.parts[0]!;
  assert.match(slab.note!, /turned 30°, R15, cut by hand/);
  assert.equal(job.programByCode.get(slab.code)!.operations.length, 0);
});
