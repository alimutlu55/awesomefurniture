import { modelRevision } from '../../src/build/domain/model-revision';
import type { DrawingPiece } from '../../src/furniture/domain/placed-piece';
import { pieceBoards } from '../../src/furniture/domain/boards/piece-boards';
import { MIN_WALL } from '../../src/catalogue/domain/make/board-values';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { fixedPanelThroughMm, hardwareThicknessLimits } from '../../src/furniture/domain/construction/parameter-limits';
import { fromMillimetres } from '../../src/basics/domain/construction/parameter-units';
import { parameterRange } from '../../src/furniture/domain/construction/parameters';
import { FIXED_PANEL_SCREW_SIZE, fixedPanelScrew } from '../../src/catalogue/domain/hardware/fixed-panel-screw';
import { SCREW_ENTRY } from '../../src/catalogue/domain/hardware/hardware-registry';
import { drawerBoxes } from '../../src/furniture/domain/boards/drawer-box';
import { hardwareThicknessFindings } from '../../src/checks/domain/drawings/manufacturing-rules/hardware-thickness';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateForManufacture } from '../../src/checks/domain/drawings/manufacturing-validation';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { drawingFixture, drawingInput } from '../../scripts/professional-drawing-fixtures.mjs';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { worked } from '../helpers/worked';
import { chooseInside, nothingChosen } from '../../src/editing/application/projects/editor-scene';
import { drawingInputOf } from '../../src/layout/application/scene-input';
const platform = studioContext(platformCatalog());

/** Manufacturing validation: checked independently of the drawings, and failing closed. */

const room = () => ({ template: 'custom' as const, corners: [{ id: 'c1', x: 0, z: 0 }, { id: 'c2', x: 400, z: 0 }],
  walls: [{ id: 'w1', a: 'c1', b: 'c2', thickness: 10, height: 260 }], openings: [] });
const wardrobe = (id: number, x: number, design = createInitialDesign()): DrawingPiece => ({ id, name: 'Wardrobe ' + id, x, y: 0, z: 5 + design.d / 2, angle: 0, design });
const critical = (v: ReturnType<typeof validateForManufacture>) => v.findings.filter(f => f.severity === 'critical');

test('a sound design is ready for manufacture, against a stable revision', () => {
  const input = { studio: room(), pieces: [wardrobe(1, 120), wardrobe(2, 320)] };
  const v = validateForManufacture(PLATFORM_STUDIO, input);
  assert.deepEqual(critical(v), [], JSON.stringify(v.findings));
  assert.equal(v.ready, true);
  assert.match(v.revision, /^[0-9a-f]{8}$/);
  assert.equal(validateForManufacture(PLATFORM_STUDIO, input).revision, v.revision, 'the same model has the same revision');
  const moved = { ...input, pieces: [wardrobe(1, 121), input.pieces[1]!] };
  assert.notEqual(modelRevision(moved), v.revision, 'any change to the model is a new revision');
  assert.equal(modelRevision({ ...input, pieces: [...input.pieces].reverse() }), v.revision, 'the order pieces are listed in is not a change');
});

test('choosing something in a piece is no new revision: a printed set does not go stale by a tap', () => {
  const design = createInitialDesign(), scene = { wardrobes: [{ id: 1, name: 'Wardrobe 1', x: 0, y: 0, z: 30, angle: 0, state: design, chosen: nothingChosen() }], activeWardrobe: 1, nextWardrobeId: 2 };
  const before = modelRevision(drawingInputOf(scene));
  chooseInside(scene.wardrobes[0]!, { bay: 1, item: 0 });
  assert.equal(modelRevision(drawingInputOf(scene)), before);
});

test('two pieces in the same place block the export and are named', () => {
  const v = validateForManufacture(PLATFORM_STUDIO, { studio: room(), pieces: [wardrobe(1, 120), wardrobe(2, 200)] });
  assert.equal(v.ready, false);
  const clash = critical(v).find(f => f.id.startsWith('clash:'))!;
  assert.deepEqual(clash.marks, ['W1', 'W2']);
  assert.match(clash.message, /W1 and W2/);
  // Touching side by side is a joint, not a clash.
  const d = createInitialDesign();
  assert.equal(validateForManufacture(PLATFORM_STUDIO, { studio: room(), pieces: [wardrobe(1, 120), wardrobe(2, 120 + d.w)] }).ready, true);
});

test('a piece taller than its room, or with no real size, blocks the export', () => {
  const tall = { ...createInitialDesign(), h: 280 };
  assert.ok(critical(validateForManufacture(PLATFORM_STUDIO, { studio: room(), pieces: [wardrobe(1, 120, tall)] })).some(f => f.id === 'tall:W1'));
  const broken = { ...createInitialDesign(), w: Number.NaN };
  assert.ok(critical(validateForManufacture(PLATFORM_STUDIO, { pieces: [wardrobe(1, 120, broken)] })).some(f => f.id === 'size:W1'));
});

test('assembly: fittings that overlap or bays that do not add up to the width block the export', () => {
  const state = createEditorState(platform);
  createDesignCommands(PLATFORM_STUDIO, worked(() => state), {}, { fittings: undefined, items: platform, limits: platform.limits });
  state.secs[0] = [{ k: 'drawer', h: 40, y: 0 }, { k: 'drawer', h: 40, y: 20 }] as typeof state.secs[0];
  const overlap = critical(validateForManufacture(PLATFORM_STUDIO, { pieces: [wardrobe(1, 0, state)] }));
  assert.ok(overlap.some(f => f.id === 'fit:W1:0'), JSON.stringify(overlap));
  // Bays are shared out in whole millimetres that add back up exactly, at any width.
  for (const w of [80, 100.3, 199.9, 240, 317.7]) {
    const v = critical(validateForManufacture(PLATFORM_STUDIO, { pieces: [wardrobe(1, 0, { ...createInitialDesign(), w })] }));
    assert.deepEqual(v.filter(f => f.id.startsWith('bays:')), [], w + ' cm adds up exactly');
  }
});

test('no false findings on the professional drawing fixtures: L, U, island, rotated, appliance and shelf kitchens', () => {
  for (const kind of ['l', 'u', 'island', 'rotated', 'appliances', 'shelf']) {
    const v = validateForManufacture(PLATFORM_STUDIO, drawingInput(drawingFixture(kind)));
    assert.deepEqual(critical(v), [], kind + ': ' + JSON.stringify(critical(v)));
  }
});

test('every kitchen unit and wardrobe template reconciles with its cutting list', () => {
  const pieces: DrawingPiece[] = [
    wardrobe(1, 0),
    { id: 2, name: 'Base', x: 0, y: 0, z: 400, angle: 0, design: createKitchenDesign(PLATFORM_STUDIO, 'base', 'drawers') },
    { id: 3, name: 'Tall', x: 300, y: 0, z: 400, angle: 0, design: createKitchenDesign(PLATFORM_STUDIO, 'tall', 'fridge') },
    { id: 4, name: 'Upper', x: 600, y: 142, z: 400, angle: 0, design: createKitchenDesign(PLATFORM_STUDIO, 'upper', 'upper') },
  ];
  const v = validateForManufacture(PLATFORM_STUDIO, { pieces });
  assert.deepEqual(critical(v), [], JSON.stringify(critical(v)));
});

test('saved stock outside its hardware has one critical carcass finding', () => {
  const design = createInitialDesign();
  const findings = (panelThicknessMm: number) => validateForManufacture(PLATFORM_STUDIO, { pieces: [wardrobe(1, 120, {
    ...design, construction: { joints: 'confirmat', back: 'grooved', panelThicknessMm },
  })] }).findings.filter(f => f.severity === 'critical');
  assert.deepEqual(findings(18), []);
  const thick = findings(28);
  assert.equal(thick.length, 1);
  assert.equal(thick[0]!.rule, 'confirmat takes 16–25 mm board');
  assert.equal(thick[0]!.measured, 28);
  assert.equal(thick[0]!.limit, 25);
});

test('a glass front is exempt and a thick hinged leaf keeps its finding ID and wording', () => {
  const kitchen = createKitchenDesign(PLATFORM_STUDIO, 'base');
  const glass = { ...kitchen, materials: { ...kitchen.materials!, frontDecorId: 'agc-glass-planibel-grey-float' } };
  const findings = (design: typeof kitchen) => validateForManufacture(PLATFORM_STUDIO, { pieces: [wardrobe(1, 120, design)] }).findings;
  assert.ok(!findings(glass).some(f => /^(hardware|leaf)-thickness:/.test(f.id)));
  const thick = { ...createInitialDesign(), doors: 'hinged' as const,
    construction: { joints: 'confirmat' as const, back: 'grooved' as const, panelThicknessMm: 30 } };
  const leaf = findings(thick).find(f => f.id.startsWith('leaf-thickness:W1:'));
  assert.ok(leaf);
  // B13: a 30 mm door is past the thick-door hinge's minimum, so it hangs on that hinge, which the finding names.
  assert.equal(leaf.rule, 'Thick-door hinge, 95° takes up to 28 mm board');
  assert.equal(leaf.severity, 'critical');
});

test('renaming cut boards does not change their hardware limits', () => {
  const design = createKitchenDesign(PLATFORM_STUDIO, 'base', 'drawers');
  const pieces = placePieces(PLATFORM_STUDIO, { pieces: [wardrobe(1, 120, design)] });
  const piece = pieces[0]!;
  const cut = pieceBoards(PLATFORM_STUDIO, piece, pieces);
  const boards = [...cut, ...drawerBoxes(PLATFORM_STUDIO, piece, cut)].map(board => board.role === 'drawer-bottom'
    ? { ...board, cut: { ...board.cut, thickness: .9 } } : board);
  const original = hardwareThicknessFindings(PLATFORM_STUDIO, piece, pieces, boards);
  assert.ok(original.some(finding => finding.id.endsWith(':drawerLock')));
  const renamed = boards.map((board, index) => ({ ...board, name: `Part ${index}` }));
  const withoutMessage = (findings: typeof original) => findings.map(({ message: _message, ...finding }) => finding);
  assert.deepEqual(withoutMessage(hardwareThicknessFindings(PLATFORM_STUDIO, piece, pieces, renamed)), withoutMessage(original));
});

test('fixed panels check for screw breakthrough while hinged boards use the hinge range', () => {
  const thicknessFindings = (design: ReturnType<typeof createKitchenDesign>) =>
    validateForManufacture(PLATFORM_STUDIO, { pieces: [wardrobe(1, 120, design)] }).findings.filter(finding => finding.id.startsWith('hardware-thickness:'));
  const filler = createKitchenDesign(PLATFORM_STUDIO, 'filler');
  assert.match(thicknessFindings({ ...filler, frontThickness: 1.3 })[0]!.rule, /4 × 30.*at least 14 mm/);
  assert.deepEqual(thicknessFindings({ ...filler, frontThickness: 1.4 }), []);
  assert.deepEqual(thicknessFindings({ ...filler, frontThickness: 3 }), []);
  assert.deepEqual(thicknessFindings({ ...createKitchenDesign(PLATFORM_STUDIO, 'base'), frontThickness: 2.7 }), []);
});

test('the fixed-panel minimum follows the carcass board the screw passes through', () => {
  const filler = createKitchenDesign(PLATFORM_STUDIO, 'filler');
  const through = fixedPanelThroughMm(PLATFORM_STUDIO, filler);
  const screw = SCREW_ENTRY.variants!.find(variant => variant.sizeLabel === FIXED_PANEL_SCREW_SIZE)!.sizesMm![0]!;
  assert.equal(fixedPanelScrew(through).min, screw - through + MIN_WALL);
  assert.equal(fixedPanelScrew(25).min, screw - 25 + MIN_WALL, 'a thicker carcass leaves less screw in the panel');
  assert.equal(hardwareThicknessLimits([SCREW_ENTRY], [], 25).min, screw - 25 + MIN_WALL);
  assert.equal(parameterRange(PLATFORM_STUDIO, filler, 'frontThickness').min, fromMillimetres(screw - through + MIN_WALL, 'cm'));
});
