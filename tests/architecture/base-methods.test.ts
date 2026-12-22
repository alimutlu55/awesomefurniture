import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { METHODS } from '../../src/domain/construction/methods';
import { PLINTH_FRAME_MIN_CM } from '../../src/domain/construction/base-methods';
import { methodHardware, pieceMethods, withMethod } from '../../src/domain/construction/piece-methods';
import { parameter, parameterRange } from '../../src/domain/construction/parameters';
import { certifyFamily } from '../../src/domain/construction/method-certify';
import { studioContext } from '../../src/domain/catalog/studio-context';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
import { cuttingList } from '../../src/domain/drawings/cutting-list';
import { hardwareList } from '../../src/domain/drawings/hardware-list';
import { placePieces, type DrawingInput } from '../../src/domain/drawings/room-pieces';
import { inspect } from '../../src/domain/engine/inspect';
import { PIECE_PRESETS } from '../../src/domain/furniture/piece-presets';
import { createPresetDesign } from '../../src/domain/wardrobe/default-design';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { KITCHEN_UNIT_KEYS } from '../../src/domain/kitchen/kitchen-units';
import { kitchenSpans } from '../../src/domain/kitchen/kitchen-runs';
import { makePiece } from '../../src/domain/make/make-parts';
import { assemblyPlan } from '../../src/domain/make/assembly-plan';
import { plinthBoardThickness } from '../../src/domain/make/board-values';
import { LEG_ENTRY, PLINTH_CLIP_ENTRY } from '../../src/domain/hardware/legs-brackets-hardware';
import { verifyPiece } from '../../src/domain/make/make-verify';
import { createInitialDesign } from '../../src/domain/wardrobe/default-design';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { constructionCases } from './construction-cases';
import { alone, goldenWardrobes } from './rule-fixtures';
import { walkMethodFamily } from './method-walk';
import { METHOD_MODELS } from '../../src/presentation/viewport/method-models';
import { completeProfile } from '../helpers/complete-profile';

const limits = studioContext(platformCatalog()).limits;
const plinth = (design: EditorDesign, cm: number) => parameter('plinthHeight').assign!(design, cm, PLATFORM_STUDIO)!;
const blocking = (input: DrawingInput) => inspect(PLATFORM_STUDIO, input, { profiles: [] }).evaluation.findings.filter(f => f.severity === 'blocking');

test('base · the public app: wardrobes and storage pieces on a plinth frame, kitchen units on legs', () => {
  // Wardrobes and storage pieces also read the corner family's default, square (rounded-corners.md), and the top's edge,
  // square; kitchen units have neither.
  // Every kind reads the carcass, joints and back families' defaults: the top over the sides, confirmats, a nailed back.
<<<<<<< HEAD
  const everyKind = { carcass: 'top-over-sides', joints: 'confirmat', back: 'nailed' };
  assert.deepEqual(pieceMethods(createInitialDesign()), { base: 'plinth', corner: 'butt', 'top-edge': 'square', ...everyKind, skirting: 'taken-off' });
  for (const preset of PIECE_PRESETS) assert.deepEqual(pieceMethods(createPresetDesign(PLATFORM_STUDIO, preset.id)!), { base: 'plinth', corner: 'butt', 'top-edge': 'square', ...everyKind, skirting: 'taken-off' }, preset.id);
=======
  const everyKind = { carcass: 'top-over-sides', joints: 'confirmat', back: 'nailed', 'drawer-box': 'knock-down' };
  assert.deepEqual(pieceMethods(createInitialDesign()), { base: 'plinth', corner: 'butt', 'top-edge': 'square', ...everyKind });
  for (const preset of PIECE_PRESETS) assert.deepEqual(pieceMethods(createPresetDesign(PLATFORM_STUDIO, preset.id)!), { base: 'plinth', corner: 'butt', 'top-edge': 'square', ...everyKind }, preset.id);
>>>>>>> origin/feature/makers-review
  for (const unit of KITCHEN_UNIT_KEYS) assert.deepEqual(pieceMethods(createKitchenDesign(PLATFORM_STUDIO, unit)), { base: 'legs', ...everyKind }, unit);
  // After the base's own: the confirmats with the dowels Make switches to, and the back's nails (joints and back families).
  const joined = ['confirmat', 'dowel', 'nail'];
  assert.deepEqual(methodHardware(createKitchenDesign(PLATFORM_STUDIO, 'base')), ['leg', 'plinthClip', ...joined]);
  assert.deepEqual(methodHardware(plinth(createKitchenDesign(PLATFORM_STUDIO, 'base'), 0)), joined, 'a kitchen unit at 0 cm builds no base');
  assert.deepEqual(methodHardware(createKitchenDesign(PLATFORM_STUDIO, 'upper')), joined, 'a wall unit builds no base');
  assert.deepEqual(methodHardware(createInitialDesign()), joined, 'a frame fits no hardware of its own');
});

test('base · the frame\'s lowest height: 0 and 5 cm or more on a wardrobe; legs carry no limit', () => {
  const wardrobe = createInitialDesign();
  assert.equal(PLINTH_FRAME_MIN_CM, 5);
  const three = limits.refusal(PLATFORM_STUDIO, 'plinthHeight', wardrobe, 3);
  assert.equal(three?.reason, 'cannot-be-built');
  assert.equal(three?.limitedBy, 'Plinth frame');
  assert.equal(three?.message, 'Choose 5–30 cm here: anything else cannot be built with Plinth frame.');
  for (const value of [0, 5, 12]) assert.equal(limits.refusal(PLATFORM_STUDIO, 'plinthHeight', wardrobe, value), undefined, `${value} cm`);
  assert.deepEqual(parameterRange(PLATFORM_STUDIO, wardrobe, 'plinthHeight'), { min: 5, max: 30, limitedBy: { min: 'Plinth frame' } });
  assert.equal(limits.refusal(PLATFORM_STUDIO, 'plinthHeight', createKitchenDesign(PLATFORM_STUDIO, 'base'), 3), undefined, 'a kitchen base unit takes 3 cm');
  assert.equal(limits.refusal(PLATFORM_STUDIO, 'plinthHeight', withMethod(wardrobe, 'base', 'legs'), 3), undefined, 'so does a wardrobe on legs');
  const low = { ...wardrobe, plinthHeight: 3 };
  assert.equal(makePiece(PLATFORM_STUDIO, alone(low), 1) !== null, true, 'a wardrobe saved below 5 cm still opens as it is');
});

test('base · a wardrobe on 120 mm legs: legs, clips, its own plinth board, no frame', () => {
  const design = plinth(withMethod(createInitialDesign(), 'base', 'legs'), 12);
  const mp = makePiece(PLATFORM_STUDIO, alone(design), 1)!;
  const legs = mp.fittings.filter(f => f.kind === 'leg'), clips = mp.fittings.filter(f => f.kind === 'plinthClip');
  // The front row stands behind the plinth board: 6 cm setback, a 16 mm board (an unconfigured piece's), a 22 mm half foot.
  assert.deepEqual(legs.map(f => [f.at[0], f.at[2], f.size]), [[5, 5, '120'], [design.w - 5, 5, '120'], [5, 50.2, '120'], [design.w - 5, 50.2, '120']]);
  const board = mp.boards.find(b => b.name === 'Plinth board')!;
  assert.deepEqual([board.x0, board.x1, board.y0, board.y1, board.z1], [0, design.w, 0, 12, design.d - 6], 'full width, 12 cm high, 6 cm behind the front');
  assert.equal(clips.length, 2);
  assert.ok(clips.every(f => mp.boards[f.boards[0]!] === board));
  assert.equal(mp.boards.find(b => b.name === 'Side')!.y0, 12, 'the sides stand on the plinth');
  assert.equal(mp.boards.some(b => b.name === 'Plinth rail' || b.name === 'Plinth bearer'), false);
  assert.deepEqual(verifyPiece(PLATFORM_STUDIO, mp), []);
  assert.deepEqual(blocking(alone(design)), []);
  const pieces = placePieces(PLATFORM_STUDIO, alone(design));
  const hardware = hardwareList(PLATFORM_STUDIO, pieces).flatMap(table => table.rows.map(row => row.join(' | ')));
  assert.ok(hardware.some(row => /Adjustable leg/.test(row) && /\b4\b/.test(row)), hardware.join('\n'));
  assert.ok(hardware.some(row => /Plinth clip/.test(row)), hardware.join('\n'));
  assert.ok(cuttingList(PLATFORM_STUDIO, pieces).flatMap(table => table.rows).some(row => row[1] === 'Plinth board' && row[3] === String(design.w * 10)));

  for (const clip of clips) {
    const leg = legs.find(f => f.at[0] === clip.at[0] && f.at[2] > 10)!;
    assert.ok(clip.at[2] - leg.at[2] >= LEG_ENTRY.rules.footprintMm! / 20 - 1e-9, 'each clip on the board, in front of its leg');
  }
  const three = plinth(withMethod({ ...createInitialDesign(), n: 3, wt: [1, 1, 1] } as EditorDesign, 'base', 'legs'), 12);
  const wide = makePiece(PLATFORM_STUDIO, alone(three), 1)!;
  assert.equal(wide.fittings.filter(f => f.kind === 'leg').length, 8, 'two partitions: legs under each');
  assert.equal(wide.fittings.filter(f => f.kind === 'plinthClip').length, 4);
  assert.deepEqual(verifyPiece(PLATFORM_STUDIO, wide), []);
});

test('base · a kitchen run on 120 mm legs: four legs a unit, one plinth along the run', () => {
  const units = [0, 60, 120].map((x, i) => ({ id: i + 1, name: `K${i + 1}`, x, y: 0, z: 0, angle: 0, design: plinth(createKitchenDesign(PLATFORM_STUDIO, 'base'), 12) }));
  const input: DrawingInput = { pieces: units };
  for (const { id } of units) {
    const mp = makePiece(PLATFORM_STUDIO, input, id)!;
    const legs = mp.fittings.filter(f => f.kind === 'leg');
    assert.deepEqual(legs.map(f => f.size), ['120', '120', '120', '120']);
    // Behind the run's plinth board: its 6 cm setback, its thickness and the leg's half foot.
    const behind = units[0]!.design.d - 6 - plinthBoardThickness(PLATFORM_STUDIO, units[0]!.design) - LEG_ENTRY.rules.footprintMm! / 20;
    assert.deepEqual(legs.map(f => f.at[2]), [5, 5, behind, behind].map(z => Math.round(z * 1e9) / 1e9));
    assert.equal(mp.boards.some(b => b.stock === 'plinth'), false, 'no plinth board of its own');
    assert.deepEqual(verifyPiece(PLATFORM_STUDIO, mp), []);
  }
  const spans = kitchenSpans(PLATFORM_STUDIO, units.map(u => ({ id: u.id, x: u.x, y: u.y, z: u.z, angle: u.angle, state: u.design }))).filter(s => s.kind === 'plinth');
  assert.equal(spans.length, 1);
  assert.equal(spans[0]!.height, 12);
  assert.deepEqual(blocking(input), []);
});

test('base · a 360 cm three-bay wardrobe on legs: each base board on its own legs, a plinth board split to the sheet', () => {
  const design = plinth(withMethod({ ...createInitialDesign(), w: 360, n: 3, wt: [1, 1, 1] } as EditorDesign, 'base', 'legs'), 12);
  const mp = makePiece(PLATFORM_STUDIO, alone(design), 1)!;
  const bases = mp.boards.map((b, i) => [b, i] as const).filter(([b]) => b.name === 'Base');
  assert.equal(bases.length, 2, 'the base is split to fit the sheet');
  const legs = mp.fittings.filter(f => f.kind === 'leg');
  for (const leg of legs) {
    const base = mp.boards[leg.boards[0]!]!;
    assert.equal(base.name, 'Base');
    assert.ok(leg.at[0] >= base.x0 && leg.at[0] <= base.x1, `the leg at ${leg.at[0]} stands under the base it holds`);
  }
  for (const [, i] of bases) assert.ok(legs.filter(f => f.boards[0] === i).length >= 4, 'each base board on its own legs');
  const partitions = mp.boards.filter(b => b.name === 'Partition');
  assert.ok(!legs.some(f => partitions.some(p => p.y0 < 12 + .5 && f.at[0] > p.x0 && f.at[0] < p.x1)), 'no leg under a partition that runs through a split');
  const boards = mp.boards.map((b, i) => [b, i] as const).filter(([b]) => b.name === 'Plinth board');
  assert.equal(boards.length, 2, 'the plinth board is split over a partition to fit the sheet');
  for (const [, i] of boards) assert.ok(mp.fittings.filter(f => f.kind === 'plinthClip' && f.boards[0] === i).length >= 2, 'each part on two clips');
  assert.deepEqual(verifyPiece(PLATFORM_STUDIO, mp), []);
  assert.deepEqual(blocking(alone(design)), []);
  // A plinth board split over a leg where the base is not (it is 3.6 cm shorter): each part still takes two clips.
  const half = PLINTH_CLIP_ENTRY.rules.footprintMm! / 20;
  for (const [w, n] of [[281, 2], [560, 4]] as const) {
    const piece = withMethod({ ...createInitialDesign(), w, n, wt: Array(n).fill(1), plinthHeight: 12 } as EditorDesign, 'base', 'legs');
    const made = makePiece(PLATFORM_STUDIO, alone(piece), 1)!;
    const parts = made.boards.map((b, i) => [b, i] as const).filter(([b]) => b.name === 'Plinth board');
    assert.ok(parts.length >= 2, `${w} cm: the plinth board is split`);
    for (const [b, i] of parts) {
      const clips = made.fittings.filter(f => f.kind === 'plinthClip' && f.boards[0] === i);
      assert.ok(clips.length >= 2, `${w} cm: the part ${b.x0}–${b.x1} on ${clips.length} clips`);
      assert.ok(clips.every(f => f.at[0] - half >= b.x0 - 1e-9 && f.at[0] + half <= b.x1 + 1e-9), `${w} cm: each clip wholly on its own part`);
    }
    const spans = made.fittings.filter(f => f.kind === 'plinthClip').map(f => f.at[0]).sort((a, b) => a - b);
    spans.slice(1).forEach((x, k) => assert.ok(x - spans[k]! >= 2 * half - 1e-9, `${w} cm: the clips at ${spans[k]} and ${x} do not overlap`));
    const legs = made.fittings.filter(f => f.kind === 'leg').map(f => f.at[0]), foot = LEG_ENTRY.rules.footprintMm! / 20;
    assert.ok(spans.every(x => legs.some(leg => Math.abs(x - leg) < foot + half)), `${w} cm: each clip reaches its leg`);
    // At 560 cm the top's joints to two partitions cannot be made on any base (the same defects on a plinth frame): legs
    // add none.
    const onFrame = makePiece(PLATFORM_STUDIO, alone(withMethod(piece, 'base', 'plinth')), 1)!;
    assert.deepEqual(verifyPiece(PLATFORM_STUDIO, made).map(d => d.what), verifyPiece(PLATFORM_STUDIO, onFrame).map(d => d.what), `${w} cm`);
    if (w === 281) assert.deepEqual(verifyPiece(PLATFORM_STUDIO, made), [], `${w} cm`);
  }
});

test('base · the clip-on plinth board goes on after the piece stands on its legs', () => {
  const design = plinth(withMethod(createInitialDesign(), 'base', 'legs'), 12), mp = makePiece(PLATFORM_STUDIO, alone(design), 1)!;
  const steps = mp.steps;
  const legs = steps.findIndex(step => step.items.some(i => mp.fittings[i]!.kind === 'leg'));
  const board = steps.findIndex(step => step.boards.some(i => mp.boards[i]!.name === 'Plinth board'));
  assert.ok(legs >= 0 && board > legs, `the legs in step ${legs + 1}, the plinth board in step ${board + 1}`);
  assert.ok(steps[board]!.items.some(i => mp.fittings[i]!.kind === 'plinthClip'), 'with its clips');
  const plan = assemblyPlan(mp).steps.map(step => step.stage);
  assert.ok(plan.indexOf('plinth-board') > plan.indexOf('carcass'), plan.join(' > '));
});

test('base · certified on the buildability designs (the frame not tried on kitchen units)', () => {
  const designs = [...constructionCases.map(([, design]) => design), ...goldenWardrobes().map(([, design]) => design)];
  assert.deepEqual(certifyFamily(PLATFORM_STUDIO, METHODS, 'base', designs), { plinth: [], legs: [], 'open-legs': [] });
});

test('base · walked through every consumer for each method', () => {
  const designs = [...constructionCases.map(([, design]) => design), ...goldenWardrobes().map(([, design]) => design)];
  // Furniture legs are sold in set heights: a studio that starts pieces on them says at which.
  walkMethodFamily(METHODS, 'base', METHOD_MODELS, { designs, starting: { 'open-legs': { parameters: { plinthHeight: { defaults: { wardrobe: 15 } } } } } });
});

test('base · no branch on the kind or the method decides the base', () => {
  const files = ['src/domain/drawings/cabinet-boards.ts', 'src/domain/make/make-hardware.ts', 'src/domain/hardware/piece-hardware.ts',
    'src/presentation/viewport/frame-geometry.ts', 'src/presentation/viewport/cabinet-layout-renderer.js'];
  for (const file of files) {
    readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
      const at = `${file}:${i + 1}: ${line.trim()}`;
      assert.doesNotMatch(line, /\.plinth\b(?!\s*:)/, `${at}: a unit's plinth flag decides no base`);
      if (/plinth|\blegs?\b|sidesFrom/i.test(line)) assert.doesNotMatch(line, /isKitchen|kitchenUnit\(/, `${at}: the kind decides no base`);
    });
  }
  for (const file of [...files, 'src/domain/wardrobe/plinth-values.ts', 'src/domain/wardrobe/plinth-setback.ts', 'src/presentation/viewport/method-models.ts']) {
    // A board's stock may be 'plinth'; a base method is never named.
    assert.doesNotMatch(readFileSync(file, 'utf8'), /(base|method)\w*(\])?\s*[=!]==?\s*'(plinth|legs)'|'legs'/, `${file} compares with a base method`);
  }  // B85: the leg's height limits the plinth through `hardwareLimits`, never by name.
  // B32: the live check's method-limit rule and the release's blockers walk the registries, never naming the leg or the plinth.
  for (const file of ['src/domain/construction/piece-methods.ts', 'src/domain/construction/parameter-limits.ts', 'src/domain/catalog/catalog-checks.ts',
    'src/domain/drawings/manufacturing-rules/method-limits.ts', 'src/domain/engine/release-blockers.ts']) {
    assert.doesNotMatch(readFileSync(file, 'utf8'), /'(legs?|plinthHeight)'/, `${file} names the leg, the legs or the plinth height`);
  }
});

test('base · a profile default its base cannot build is refused; on legs it is taken', () => {
  const resolve = (profile: object) => resolveCatalog(completeProfile({ ...profile }), { business: 'base' });
  const frame = resolve({ parameters: { plinthHeight: { defaults: { wardrobe: 3 } } } });
  assert.ok(!frame.ok);
  assert.deepEqual(frame.problems.map(problem => [problem.path, problem.message]),
    [['parameters.plinthHeight.defaults.wardrobe', '3 cm cannot be built on Plinth frame (5 cm or more; 0 for none)']]);
  const legs = resolve({ parameters: { plinthHeight: { defaults: { wardrobe: 3 } } }, methods: { base: { defaults: { wardrobe: 'legs' } } } });
  assert.ok(legs.ok, JSON.stringify(!legs.ok && legs.problems));
  assert.ok(resolve({ parameters: { plinthHeight: { defaults: { wardrobe: 0 } } } }).ok, '0 is no plinth');
  const kitchen = resolve({ methods: { base: { defaults: { kitchen: 'plinth' } } } });
  assert.ok(!kitchen.ok);
  assert.deepEqual(kitchen.problems.map(problem => [problem.path, problem.message]),
    [['methods.base.defaults.kitchen', 'plinth does not apply to Cabinets']]);
});
