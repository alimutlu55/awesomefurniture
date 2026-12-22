// A back slid into a groove and the uprights it meets: one that runs past an upright leaves it whole, two that meet in one
// leave board standing between their grooves, and a groove that leaves none is a defect of the piece.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { startingScene } from '../../src/application/projects/editor-mapper';
import { createPieceLevels } from '../../src/application/quality/piece-levels';
import { validateForManufacture } from '../../src/domain/drawings/manufacturing-validation';
import { compileFactoryJob } from '../../src/domain/factory/compile-factory-job';
import type { GrooveOp } from '../../src/domain/factory/part-program';
import { PIECE_PRESET_IDS, presetChoice } from '../../src/domain/furniture/piece-presets';
import { KITCHEN_PRESETS } from '../../src/domain/kitchen/kitchen-design';
import { parameter } from '../../src/domain/construction/parameters';
import { assemblyPlan } from '../../src/domain/make/assembly-plan';
import type { Groove } from '../../src/domain/make/make-joints';
import { makePiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import { createInitialDesign } from '../../src/domain/wardrobe/default-design';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { backFaceOf } from '../../src/domain/wardrobe/carcass';
import { translateMessage } from '../../src/presentation/i18n/message';
import { alone } from './rule-fixtures';

const ctx = PLATFORM_STUDIO, { offered, take } = createPieceLevels({ studioCtx: ctx });
const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} ≠ ${b}`);
const grooved = (design: EditorDesign, over: object = {}): EditorDesign => ({ ...design, construction: { ...design.construction, joints: 'confirmat', back: 'grooved', ...over } });
const make = (design: EditorDesign) => makePiece(ctx, alone(design), 1)!;
const scenes = () => { const scene = startingScene(); return createSceneCommands(() => scene, { studioCtx: ctx, report: () => {}, announce: () => {} }); };
const storage = (id: string): EditorDesign => structuredClone(scenes().addCabinet(false, 'regular', undefined, presetChoice(ctx, id))!.state);
const bays = (n: number, w: number): EditorDesign => ({ ...createInitialDesign(), w, h: 220, n, secs: Array.from({ length: 6 }, () => []) });
/** The grooves a workshop cuts in the partitions, from their programs. */
const cutInPartitions = (design: EditorDesign) => {
  const job = compileFactoryJob(ctx, alone(design));
  return job.programs.filter(p => p.name === 'Partition').map(p => ({ grooves: p.operations.filter((op): op is GrooveOp => op.kind === 'groove') }));
};

test('an upright one back runs behind stops in front of it, whole', () => {
  const design = grooved(bays(3, 180)), mp = make(design), uprights = mp.boards.filter(b => b.name === 'Partition');
  assert.equal(mp.boards.filter(b => b.name === 'Back').length, 1);
  assert.equal(uprights.length, 2);
  for (const b of uprights) {
    near(b.z0, backFaceOf(ctx, design), 'it starts at the back\'s face');
    near(b.cut.width, b.z1 - b.z0, 'and is cut to that depth');
    assert.equal(b.machining, undefined);
  }
  assert.ok(cutInPartitions(design).every(p => p.grooves.length === 0));
  assert.deepEqual(verifyPiece(ctx, mp), []);
});

test('two backs that meet in an upright go 6 mm in from either side, and board stands between them', () => {
  const thick = (mm: number) => parameter('carcassThickness').assign!(bays(4, 280), mm, ctx) as EditorDesign;
  for (const [name, piece] of [['a bay open to the floor', storage('desk')], ...[18, 22, 25].map(mm => [`a back too wide for its sheet, ${mm} mm boards`, thick(mm)] as const)] as const) {
    const design = grooved(piece), mp = make(design);
    assert.ok(mp.boards.filter(b => b.name === 'Back').length > 1, name);
    const parted = cutInPartitions(design).filter(p => p.grooves.length);
    assert.ok(parted.length, name);
    for (const { grooves } of parted) {
      assert.deepEqual(grooves.map(g => [g.face, g.depthMm]).sort(), [['bottom', 6], ['top', 6]], name);
    }
    for (const b of mp.boards.filter(b => b.name === 'Partition' && b.machining)) near(b.z0, 0, 'it runs to the rear, past the grooves');
    assert.deepEqual(verifyPiece(ctx, mp).map(d => d.what), [], name);
  }
});

test('the riser of a stepped top is cut for the back only where the back is: at its foot, over the lower top', () => {
  const stepped: EditorDesign = { ...bays(3, 240), h: 240, shape: { template: 'stepped', top: [{ x: 0, y: 240 }, { x: 120, y: 240 }, { x: 120, y: 180 }, { x: 240, y: 180 }] } };
  for (const design of [stepped, grooved(stepped)]) {
    const mp = make(design), riser = mp.boards.findIndex(b => b.name === 'Top riser'), cuts = mp.grooves.filter(g => g.board === riser);
    assert.ok(riser >= 0);
    for (const g of cuts) assert.ok(g.hi[1] - g.lo[1] <= .6 + 1e-9, `${g.hi[1] - g.lo[1]} cm of its height`);
    assert.deepEqual(verifyPiece(ctx, mp), []);
  }
});

test('a groove through a board, or two facing ones with nothing left between them, is a defect', () => {
  const mp = make(grooved(storage('desk'))), at = mp.boards.findIndex(b => b.name === 'Partition' && b.machining), upright = mp.boards[at]!;
  /** The piece with the grooves of that upright cut between `x0` and `x1`, by which face they start from. */
  const cutTo = (left: readonly [number, number], right: readonly [number, number]) => ({ ...mp, grooves: mp.grooves.map((g): Groove => {
    if (g.board !== at) return g;
    const [x0, x1] = g.lo[0] <= upright.x0 + 1e-9 ? left : right;
    return { board: at, kind: 'groove', lo: [x0, g.lo[1], g.lo[2]], hi: [x1, g.hi[1], g.hi[2]] };
  }) });
  const deeper = (cm: number) => cutTo([upright.x0, upright.x0 + cm], [upright.x1 - cm, upright.x1]);
  const through = (cm: number) => verifyPiece(ctx, deeper(cm)).filter(d => d.kind === 'groove');
  assert.deepEqual(through(.6), []);
  const [met, ...more] = through(.9);
  assert.deepEqual([met!.board, met!.what, met!.measured, more.length], [at, 'Partition is cut through by the grooves in it', 0, 0]);
  assert.equal(through(.85)[0]!.measured, 1);
  const whole = [upright.x0, upright.x1] as const, one = cutTo(whole, whole);
  assert.equal(verifyPiece(ctx, one).filter(d => d.kind === 'groove').length, 1);
});

test('a level never leaves a piece that cannot be made: every storage piece, wardrobe and kitchen unit at Good and Best', () => {
  const critical = (design: EditorDesign) => validateForManufacture(ctx, alone(design)).findings.filter(f => f.severity === 'critical').map(f => f.message);
  const pieces: (readonly [string, EditorDesign])[] = [
    ...PIECE_PRESET_IDS.map(id => [id, storage(id)] as const),
    ...KITCHEN_PRESETS.map(({ key }) => [`kitchen ${key}`, structuredClone(scenes().addKitchenUnit(key)!.state) as EditorDesign] as const),
    ...[[1, 60], [2, 120], [3, 180], [4, 280], [6, 300]].map(([n, w]) => [`wardrobe of ${n}`, bays(n!, w!)] as const),
  ];
  for (const [name, piece] of pieces) {
    const was = critical(piece);
    for (const { label, level } of offered().slice(1)) {
      const { design } = take(piece, level);
      assert.deepEqual(critical(design).filter(m => !was.includes(m)), [], `${name} at ${label}`);
      const made = makePiece(ctx, alone(design), 1);
      if (made) assert.deepEqual(verifyPiece(ctx, made).map(d => d.what), [], `${name} at ${label}`);
    }
  }
});

test('a piece whose hangers need the depth keeps its back, and the level says why', () => {
  const lockers = storage('lockers');
  for (const { level } of offered().slice(1)) {
    const taken = take(lockers, level), kept = taken.kept.find(k => k.part === 'back');
    assert.equal(kept?.why, 'The back stays as it is: a groove would take 6 mm of depth that clothes on hangers need.');
    assert.equal(take(taken.design, level).design, taken.design, 'it is at the level');
    for (const code of ['pl', 'de', 'fr', 'es', 'pt', 'tr']) {
      const said = translateMessage(kept!.why, JSON.parse(readFileSync(`src/presentation/i18n/locales/${code}.json`, 'utf8')));
      assert.match(said, /^(?!.*(groove|hangers)).* 6 mm/, code);
    }
  }
  assert.ok(!take({ ...lockers, d: 56 }, offered()[1]!.level).kept.some(k => k.part === 'back'), 'a deeper one takes the groove');
});

test('the assembly plan says where each back stops: in the base, or over the feet of a bay open to the floor', () => {
  const said = assemblyPlan(make(grooved(storage('desk')))).steps.flatMap(step => step.places.map(p => p.text)).filter(text => /^Slide part \d+ Back/.test(text));
  assert.deepEqual(said.map(text => text.replace(/^.*inside, /, '')).sort(), ['until it sits in the base.', 'until it sits in the base.', 'until it stops at the foot of its grooves, 120 mm above the floor.']);
});

test('a drawer\'s left and right sides are two parts of a job, each with the holes of its own hand', () => {
  const job = compileFactoryJob(ctx, alone(storage('chest'))), mp = make(storage('chest'));
  const sides = job.tree.units.flatMap(p => p.assemblies).filter(a => a.kind === 'drawer')[0]!.parts.filter(p => p.name === 'Box side');
  assert.deepEqual(sides.map(p => p.qty), [1, 1]);
  assert.equal(new Set(sides.map(p => p.makePartNumber)).size, 2);
  assert.notDeepEqual(job.programByCode.get(sides[0]!.code)!.operations, job.programByCode.get(sides[1]!.code)!.operations);
  assert.equal(job.programs.reduce((sum, p) => sum + (p.name === 'Box side' ? p.qty : 0), 0), mp.boards.filter(b => b.name === 'Box side').length);
});
