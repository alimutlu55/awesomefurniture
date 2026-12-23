import type { DrawingInput } from '../../src/furniture/domain/placed-piece';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDesign, createPresetDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { defaultMaterials } from '../../src/catalogue/domain/materials/configured-materials';
import { platformPreset } from '../../src/furniture/domain/piece-presets';
import { buildPreset } from '../../src/furniture/domain/preset-builder';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { cabinetBoards } from '../../src/furniture/domain/boards/cabinet-boards';
import { compileFactoryJob, exportJobCutListCsv } from '../../src/documents/domain/factory/compile-factory-job';
import { pieceCutLayout, runningPanels } from '../../src/build/domain/make-cut-layout';
import { makePiece } from '../../src/build/domain/make-parts';
import { pieceGrain, runningGrain, type GrainFace } from '../../src/build/domain/running-grain';
import { assemblyPlan } from '../../src/build/domain/assembly-plan';
import { getDecor } from '../../src/catalogue/domain/materials/decor-catalog';
import { PLATFORM_SHEET, stockSheetForDecor, stockSheetOf } from '../../src/furniture/domain/make/stock-sheet';
import type { BoardDecorSKU } from '../../src/catalogue/domain/materials/decor-types';

const asInput = (design: EditorDesign, name = 'Wardrobe'): DrawingInput => ({
  pieces: [{ id: 1, name, x: 0, y: 0, z: 0, angle: 0, design }],
});

const approx = (actual: number, expected: number, eps = 1e-6, msg?: string) => {
  assert.ok(Math.abs(actual - expected) <= eps, `${msg ?? 'mismatch'}: got ${actual}, expected ${expected}`);
};

function withExtraDecor<T>(extra: BoardDecorSKU, run: (known: typeof PLATFORM_STUDIO) => T): T {
  const base = PLATFORM_STUDIO;
  const entry = { item: extra, retired: false, origin: 'own' as const };
  const extended = {
    business: base.business,
    has: (col: string, id: string) =>
      (col === 'materials' && id === extra.id) || base.has(col, id),
    get: (col: string, id: string) =>
      col === 'materials' && id === extra.id ? entry : base.get(col, id),
    all: (col: string) =>
      col === 'materials' ? [...base.all('materials'), entry] : base.all(col),
    offered: (col: string) =>
      col === 'materials' ? [...base.offered('materials'), entry] : base.offered(col),
  };
  return run(extended as unknown as typeof base);
}

test('grain orientation · horizontal-grain decor orients door, drawer front, and side cut lengths horizontally while keeping front-edge banding', () => {
  const baseOak = getDecor(PLATFORM_STUDIO, 'egger-h3309-st28');
  const horizOak: BoardDecorSKU = {
    ...baseOak,
    id: 'b:test:horiz-oak',
    name: 'Horizontal Oak',
    grainDirection: 'horizontal',
  };

  withExtraDecor(horizOak, known => {
    const design: EditorDesign = {
      ...createInitialDesign(), w: 100, h: 200, d: 60, n: 2, wt: [1, 1], doors: 'hinged',
      materials: {
        ...defaultMaterials('White'),
        carcassDecorId: horizOak.id,
        frontDecorId: horizOak.id,
      },
      secs: [[{ k: 'drawer', h: 20 }, { k: 'shelf', h: 35 }], [{ k: 'long', h: 160 }]],
    };
    const boards = cabinetBoards(known, design);

    // Door is ~49.7 cm wide × ~191.8 cm tall: horizontal grain means cut.length ≈ 49.7 (x), cut.width ≈ 191.8 (y).
    const door = boards.find(b => b.stock === 'door')!;
    assert.ok(door, 'has door board');
    approx(door.cut.length, door.x1 - door.x0, 1e-6, 'horizontal-grain door cut.length follows horizontal width (x)');
    approx(door.cut.width, door.y1 - door.y0, 1e-6, 'horizontal-grain door cut.width follows vertical height (y)');

    // Drawer front: horizontal grain means cut.length follows width (x).
    const drawerFront = boards.find(b => b.name === 'Drawer front')!;
    assert.ok(drawerFront, 'has drawer front');
    approx(drawerFront.cut.length, drawerFront.x1 - drawerFront.x0, 1e-6, 'horizontal-grain drawer front cut.length follows width (x)');

    // Side panel is 60 cm deep (z) × 198.2 cm tall (y): horizontal grain means cut.length = 60 (z), cut.width = 198.2 (y),
    // AND its visible front edge (z = z1) maps to u1 (not v1 which is top y1).
    const side = boards.find(b => b.name === 'Side')!;
    assert.ok(side, 'has side panel');
    approx(side.cut.length, side.z1 - side.z0, 1e-6, 'horizontal-grain side cut.length follows depth (z)');
    approx(side.cut.width, side.y1 - side.y0, 1e-6, 'horizontal-grain side cut.width follows height (y)');
    assert.ok(side.banding?.u1 && !side.banding.v1 && !side.banding.v0 && !side.banding.u0,
      'horizontal-grain side bands physical front edge u1 (z1), not top edge v1 (y1)');
    assert.equal(side.edges, 'W1', 'the cutting list names its banded edge as a short one');
    const carcass = assemblyPlan(makePiece(known, asInput(design), 1)!).steps.find(st => st.stage === 'carcass')!;
    assert.match(carcass.places[0]!.text, /Side: .*banded edge to the front\.$/, 'the plan still turns its banded edge to the front');
  });
});

test('facade grain continuity · stacked vertical-grain drawer fronts pack contiguously bottom-to-top on the same sheet and strip', () => {
  const oakDrawerUnit: EditorDesign = {
    ...createKitchenDesign(PLATFORM_STUDIO, 'base', 'drawers'),
    w: 80,
    materials: {
      ...defaultMaterials('White'),
      carcassDecorId: 'egger-w1000-st9',
      frontDecorId: 'egger-h3309-st28',
    },
  };
  const job = compileFactoryJob(PLATFORM_STUDIO, asInput(oakDrawerUnit, 'Drawer Base'));

  const drawerFrontParts = job.tree.allParts.filter(p => p.name.startsWith('Drawer front'));
  assert.ok(drawerFrontParts.length >= 2, `expected stacked drawer fronts, got ${drawerFrontParts.length}`);
  assert.ok(drawerFrontParts.every(p => p.grainGroup !== undefined), 'stacked grained drawer fronts share a grainGroup');
  const groupIds = new Set(drawerFrontParts.map(p => p.grainGroup!.id));
  assert.equal(groupIds.size, 1, 'all stacked drawers in one column belong to one grainGroup');

  const placed = drawerFrontParts
    .sort((a, b) => a.grainGroup!.order - b.grainGroup!.order)
    .map(p => {
      for (const s of job.nesting.sheets) {
        const hit = s.parts.find(np => np.partCode === p.code);
        if (hit) return { sheet: s, part: hit };
      }
      throw new Error(`Missing nested placement for ${p.code}`);
    });

  const firstSheet = placed[0]!.sheet;
  const kerf = firstSheet.stock.kerf;
  for (let i = 1; i < placed.length; i++) {
    assert.equal(placed[i]!.sheet.index, firstSheet.index, 'matched drawers land on the same sheet');
    approx(placed[i]!.part.yMm, placed[0]!.part.yMm, 0.2, 'matched drawers align in the same strip (same yMm)');
    approx(placed[i]!.part.xMm, placed[i - 1]!.part.xMm + placed[i - 1]!.part.lengthMm + kerf, 0.2,
      'drawer fronts sit end-to-end in exact elevation order separated by saw kerf');
  }
});

test('nesting · per-SKU stock sheets, non-overlap invariants, right-hand strip offcuts, and shop offcut reuse', () => {
  const design: EditorDesign = {
    ...createInitialDesign(), w: 120, h: 200, d: 60, n: 2, wt: [1, 1], doors: 'hinged',
    materials: {
      ...defaultMaterials('White'),
      carcassDecorId: 'egger-w1000-st9',
      frontDecorId: 'fenix-0724-ntm',
    },
    secs: [[{ k: 'shelf', h: 35 }, { k: 'shelf', h: 35 }], [{ k: 'long', h: 160 }]],
  };

  const sheetByDecor = { 'fenix-0724-ntm': { length: 3050, width: 1300 } };
  const resolvedFenix = stockSheetForDecor(design, 'fenix-0724-ntm', sheetByDecor);
  assert.equal(resolvedFenix.length, 3050);
  assert.equal(resolvedFenix.width, 1300);
  assert.deepEqual(stockSheetForDecor(design, 'fenix-0724-ntm'), stockSheetOf(design), 'with no size for the job, the sheet the business sets');

  const job = compileFactoryJob(PLATFORM_STUDIO, asInput(design), { sheetByDecor });
  const fenixSheets = job.nesting.sheets.filter(s => s.decorId === 'fenix-0724-ntm');
  assert.ok(fenixSheets.length > 0, 'Fenix parts nested onto Fenix sheets');
  for (const s of fenixSheets) {
    assert.equal(s.stock.length, 3050, 'Fenix sheet uses 3050 mm length');
    assert.equal(s.stock.width, 1300, 'Fenix sheet uses 1300 mm width');
  }

  // Exact sheet-bounds and non-overlap invariant across ALL sheets in the job.
  for (const sheet of job.nesting.sheets) {
    const { length: SL, width: SW, trim, kerf } = sheet.stock;
    for (let i = 0; i < sheet.parts.length; i++) {
      const a = sheet.parts[i]!;
      assert.ok(a.xMm >= trim - 0.05 && a.yMm >= trim - 0.05, `${a.partCode} stays inside trim`);
      assert.ok(a.xMm + a.lengthMm <= SL - trim + 0.05, `${a.partCode} stays within sheet length`);
      assert.ok(a.yMm + a.widthMm <= SW - trim + 0.05, `${a.partCode} stays within sheet width`);
      for (let j = i + 1; j < sheet.parts.length; j++) {
        const b = sheet.parts[j]!;
        const sepX = Math.max(b.xMm - (a.xMm + a.lengthMm), a.xMm - (b.xMm + b.lengthMm));
        const sepY = Math.max(b.yMm - (a.yMm + a.widthMm), a.yMm - (b.yMm + b.widthMm));
        assert.ok(Math.max(sepX, sepY) >= kerf - 0.15,
          `parts ${a.partCode} and ${b.partCode} do not overlap and preserve saw kerf (${kerf} mm)`);
      }
    }
  }

  // Right-hand strip offcuts (>= 300 x 300 mm) are tracked alongside bottom offcuts.
  const fenixOffcuts = job.nesting.offcuts.filter(o => o.decorId === 'fenix-0724-ntm');
  assert.ok(fenixOffcuts.some(o => o.lengthMm < 3030 && o.widthMm >= 300),
    'right-hand strip remainder on Fenix sheet is captured as a reusable offcut');

  // Shop offcut reuse: supply two Fenix offcuts large enough for the two doors -> 0 full sheets opened.
  const doorParts = job.tree.allParts.filter(p => p.decorId === 'fenix-0724-ntm');
  const maxDoorL = Math.max(...doorParts.map(p => p.cutMm.length));
  const maxDoorW = Math.max(...doorParts.map(p => p.cutMm.width));
  const jobWithOffcuts = compileFactoryJob(PLATFORM_STUDIO, asInput(design), {
    sheetByDecor,
    availableOffcuts: [
      { id: 'OFF-1', decorId: 'fenix-0724-ntm', thicknessMm: doorParts[0]!.cutMm.thickness, lengthMm: Math.ceil(maxDoorL + 50), widthMm: Math.ceil(maxDoorW + 50) },
      { id: 'OFF-2', decorId: 'fenix-0724-ntm', thicknessMm: doorParts[0]!.cutMm.thickness, lengthMm: Math.ceil(maxDoorL + 50), widthMm: Math.ceil(maxDoorW + 50) },
    ],
  });
  const reusedSheets = jobWithOffcuts.nesting.sheets.filter(s => s.decorId === 'fenix-0724-ntm');
  assert.ok(reusedSheets.length > 0 && reusedSheets.every(s => s.offcutId !== undefined),
    'both Fenix doors consumed from shop offcuts without opening a new full sheet');
});

test('facade grain continuity · vertical-grain paired doors pack side-by-side across the sheet at identical xMm', () => {
  const oakWardrobe: EditorDesign = {
    ...createInitialDesign(), w: 120, h: 200, d: 60, n: 2, wt: [1, 1], doors: 'hinged',
    materials: {
      ...defaultMaterials('White'),
      carcassDecorId: 'egger-w1000-st9',
      frontDecorId: 'egger-h3309-st28',
    },
    secs: [[{ k: 'shelf', h: 35 }], [{ k: 'long', h: 160 }]],
  };
  const job = compileFactoryJob(PLATFORM_STUDIO, asInput(oakWardrobe));
  const doors = job.tree.allParts.filter(p => p.assemblyKind === 'front' && p.name === 'Door');
  assert.equal(doors.length, 2, 'two doors');
  assert.ok(doors.every(d => d.grainGroup?.axis === 'across'), 'vertical-grain paired doors match across the sheet');
  assert.equal(doors[0]!.grainGroup!.id, doors[1]!.grainGroup!.id, 'paired doors share one grainGroup');

  const ordered = doors
    .sort((a, b) => a.grainGroup!.order - b.grainGroup!.order)
    .map(p => {
      for (const s of job.nesting.sheets) {
        const hit = s.parts.find(np => np.partCode === p.code);
        if (hit) return { sheet: s, part: hit };
      }
      throw new Error(`Missing nested placement for ${p.code}`);
    });
  assert.equal(ordered[0]!.sheet.index, ordered[1]!.sheet.index, 'paired doors land on the same sheet');
  approx(ordered[0]!.part.xMm, ordered[1]!.part.xMm, 0.2, 'paired vertical-grain doors align at identical xMm');
  approx(ordered[1]!.part.yMm, ordered[0]!.part.yMm + ordered[0]!.part.widthMm + ordered[0]!.sheet.stock.kerf, 0.2,
    'paired doors sit adjacent across the sheet separated by saw kerf');
});

const OAK = 'egger-h3309-st28', HORIZONTAL = 'egger-h1318-st10-worktop-38';
/** A front as the rule reads it, cut to its size (no tape), from its box on the face. */
const face = (x0: number, x1: number, y0: number, y1: number, decorId = OAK): GrainFace => {
  const across = Math.round((x1 - x0) * 10), up = Math.round((y1 - y0) * 10), level = getDecor(PLATFORM_STUDIO, decorId).grainDirection === 'horizontal';
  return { x0, x1, y0, y1, decorId, thickness: 18, cut: level ? { length: across, width: up } : { length: up, width: across } };
};
const panels = (faces: readonly GrainFace[]) => runningGrain(PLATFORM_STUDIO, faces, () => PLATFORM_SHEET);
/** A storage piece as Add furniture creates it. */
const preset = (id: string) => buildPreset(PLATFORM_STUDIO, platformPreset(id)!, createPresetDesign(PLATFORM_STUDIO, id)!).design;
const inOak = (design: EditorDesign): EditorDesign => ({ ...design, materials: { ...defaultMaterials('White'), carcassDecorId: 'egger-w1000-st9', frontDecorId: OAK } });

test('running grain · a drawer column beside doors of its height is one panel with them, each front where the face has it', () => {
  // Three drawers, then two doors: the column is as high as a door, so a workshop cuts the whole face from one panel.
  const found = panels([face(0, 60, 0, 21.8), face(0, 60, 22, 43.8), face(0, 60, 44, 65.8), face(60.2, 90, 0, 65.8), face(90.2, 120, 0, 65.8)]);
  assert.equal(found.length, 1);
  assert.deepEqual(found[0]!.fronts.map(f => f.face), [0, 1, 2, 3, 4], 'the column from the bottom up, then the doors from the left');
  assert.deepEqual(found[0]!.fronts.map(f => [f.along, f.across]), [[0, 0], [222, 0], [444, 0], [0, 604], [0, 906]], 'on the sheet, a saw cut apart');
  found[0]!.fronts.forEach((f, i) => { const at = [[0, 0], [0, 22], [0, 44], [60.2, 0], [90.2, 0]][i]!; approx(f.x, at[0]!); approx(f.y, at[1]!); });
});

test('running grain · two small drawers over wide ones, and doors over drawers, are one panel', () => {
  const chest = panels([face(0, 79.8, 0, 20), face(0, 79.8, 20.2, 40), face(0, 39.8, 40.2, 55), face(40, 79.8, 40.2, 55)]);
  assert.deepEqual(chest.map(p => p.fronts.map(f => f.face)), [[0, 1, 2, 3]]);
  // A cabinet board shows between the drawers and the doors over them: only the saw cut is lost of the figure there.
  const over = panels([face(0, 49.8, 0, 20), face(50, 99.8, 0, 20), face(0, 49.8, 21.1, 90), face(50, 99.8, 21.1, 90)]);
  assert.equal(over.length, 1);
  approx(over[0]!.fronts.find(f => f.face === 2)!.y, 20 + PLATFORM_SHEET.kerf / 10);
});

test('running grain · fronts of another height, decor or thickness, and a front alone, run on to none', () => {
  assert.deepEqual(panels([face(0, 40, 0, 60)]), []);
  assert.deepEqual(panels([face(0, 40, 0, 60), face(40.2, 80, 0, 55)]), []);
  assert.deepEqual(panels([face(0, 40, 0, 60), face(40.2, 80, 0, 60, 'egger-h1180-st37')]), []);
  assert.deepEqual(panels([face(0, 40, 0, 60), { ...face(40.2, 80, 0, 60), thickness: 22 }]), []);
});

test('running grain · fronts of one width over an opening follow each other, after the neighbours beside them', () => {
  // A drawer under an oven and a door over it.
  const oven = panels([face(0, 59.8, 0, 30), face(0, 59.8, 90, 150)]);
  assert.deepEqual(oven.map(p => p.fronts.map(f => [f.face, f.along])), [[[0, 0], [1, 304]]]);
  approx(oven[0]!.fronts[1]!.y, 30.4, 1e-6, 'the figure goes on where the saw left off, not 60 cm further on');
});

test('running grain · a face longer than the sheet is cut in two where the sheet ends', () => {
  // Six doors of 50 cm: four across a sheet 205 cm wide, then two from the next.
  const doors = Array.from({ length: 6 }, (_, i) => face(i * 50, i * 50 + 49.8, 0, 220)), found = panels(doors);
  assert.deepEqual(found.map(p => p.fronts.map(f => f.face)), [[0, 1, 2, 3], [4, 5]]);
  // Doors with a row over them, too high for one sheet together: each row is a panel, never door over door on its own.
  const tall = panels([0, 1, 2].flatMap(i => [face(i * 50, i * 50 + 49.8, 0, 230), face(i * 50, i * 50 + 49.8, 230.2, 290)]));
  assert.deepEqual(tall.map(p => p.fronts.map(f => f.face)).sort(), [[0, 2, 4], [1, 3, 5]]);
});

test('running grain · a level grain runs along a row and across a column', () => {
  const row = panels([face(0, 39.8, 0, 60, HORIZONTAL), face(40, 79.8, 0, 60, HORIZONTAL)]);
  assert.deepEqual(row.map(p => [p.axis, p.fronts.map(f => [f.along, f.across])]), [['along', [[0, 0], [402, 0]]]]);
  const column = panels([face(0, 79.8, 0, 20, HORIZONTAL), face(0, 79.8, 20.2, 40, HORIZONTAL)]);
  assert.deepEqual(column.map(p => [p.axis, p.fronts.map(f => [f.along, f.across])]), [['across', [[0, 0], [0, 204]]]]);
});

test('running grain · the factory cuts a sideboard\'s drawers and doors as one panel, laid out as they stand', () => {
  const design = inOak(preset('sideboard'));
  const job = compileFactoryJob(PLATFORM_STUDIO, asInput(design, 'Sideboard'));
  const fronts = job.tree.allParts.filter(p => p.grainGroup), at = new Map(job.nesting.sheets.flatMap(s => s.parts.map(p => [p.partCode, { ...p, sheet: s.index }] as const)));
  assert.equal(fronts.length, 7, 'three drawers and four doors');
  assert.equal(new Set(fronts.map(p => p.grainGroup!.id)).size, 1);
  const first = at.get(fronts.find(p => p.grainGroup!.order === 0)!.code)!;
  for (const p of fronts) {
    const placed = at.get(p.code)!;
    assert.equal(placed.sheet, first.sheet, `${p.code} is on the panel's sheet`);
    approx(placed.xMm - first.xMm, p.grainGroup!.alongMm, .1);
    approx(placed.yMm - first.yMm, p.grainGroup!.acrossMm, .1);
  }
  // The picture reads the same rule on the same boards.
  const seen = pieceGrain(PLATFORM_STUDIO, design, cabinetBoards(PLATFORM_STUDIO, design));
  assert.deepEqual(seen.map(p => p.fronts.map(f => [f.along, f.across])), [[...fronts].sort((a, b) => a.grainGroup!.order - b.grainGroup!.order).map(p => [p.grainGroup!.alongMm, p.grainGroup!.acrossMm])]);
});

test('running grain · a front put together from parts, and a drawer behind a door, are in no panel', () => {
  const chest = inOak(preset('chest')), boards = (d: EditorDesign) => cabinetBoards(PLATFORM_STUDIO, d);
  assert.equal(pieceGrain(PLATFORM_STUDIO, chest, boards(chest)).length, 1);
  const styled = (style: string): EditorDesign => ({ ...chest, fronts: { style } as never });
  assert.equal(pieceGrain(PLATFORM_STUDIO, styled('shaker'), boards(styled('shaker'))).length, 1, 'a Shaker front milled from one board runs on as it is cut');
  assert.deepEqual(pieceGrain(PLATFORM_STUDIO, styled('slatted'), boards(styled('slatted'))), [], 'slats are cut one by one');
  assert.deepEqual(pieceGrain(PLATFORM_STUDIO, chest, boards(chest).map(b => b.stock === 'front' ? { ...b, behindDoor: true } : b)), []);
});

test('running grain · Make\'s cut layout keeps the panel together, and the job\'s cut list says which fronts are one', () => {
  const design = inOak(preset('sideboard')), piece = makePiece(PLATFORM_STUDIO, asInput(design, 'Sideboard'), 1)!;
  for (const band of [0, 1, 'catalog'] as const) {
    const [panel] = runningPanels(PLATFORM_STUDIO, piece, band), layout = pieceCutLayout(PLATFORM_STUDIO, piece, band);
    assert.equal(panel!.length, 7);
    const numbers = panel!.map(f => piece.parts.find(p => p.boards.includes(f.board))!.n), sheet = layout.sheets.find(s => s.parts.some(p => p.n === numbers[0]))!;
    const fronts = sheet.parts.filter(p => numbers.includes(p.n)), x = Math.min(...fronts.map(p => p.x)), y = Math.min(...fronts.map(p => p.y));
    assert.deepEqual(fronts.map(p => [p.n, p.x - x, p.y - y].join()).sort(), panel!.map((f, i) => [numbers[i], f.along, f.across].join()).sort());
    assert.equal(layout.sheets.flatMap(s => s.parts).length, piece.boards.length, 'every board is laid once');
    for (const s of layout.sheets) for (const [i, a] of s.parts.entries()) for (const b of s.parts.slice(i + 1))
      assert.ok(Math.max(b.x - a.x - a.l, a.x - b.x - b.l, b.y - a.y - a.w, a.y - b.y - b.w) >= 4 - 1e-6, `parts ${a.n} and ${b.n} are a saw cut apart`);
  }
  const rows = exportJobCutListCsv(PLATFORM_STUDIO, compileFactoryJob(PLATFORM_STUDIO, asInput(design, 'Sideboard')), id => id).split('\r\n').filter(r => /cut as one panel/.test(r));
  assert.deepEqual(rows.map(r => /: (\S+ \d+)\/7/.exec(r)![1]).sort(), Array.from({ length: 7 }, (_, i) => `W1-G1 ${i + 1}`));
});
