import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDesign } from '../../src/domain/wardrobe/default-design';
import { defaultMaterials } from '../../src/domain/materials/configured-materials';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import type { DrawingInput } from '../../src/domain/drawings/room-pieces';
import { cabinetBoards } from '../../src/domain/drawings/cabinet-boards';
import { compileFactoryJob } from '../../src/domain/factory/compile-factory-job';
import { makePiece } from '../../src/domain/make/make-parts';
import { assemblyPlan } from '../../src/domain/make/assembly-plan';
import { getDecor } from '../../src/domain/materials/decor-catalog';
import { stockSheetForDecor, stockSheetOf } from '../../src/domain/make/stock-sheet';
import type { BoardDecorSKU } from '../../src/domain/materials/decor-types';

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
  const job = compileFactoryJob(PLATFORM_STUDIO, asInput(oakDrawerUnit, 'Drawer Base'), { matchFacadeGrain: true });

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
  const job = compileFactoryJob(PLATFORM_STUDIO, asInput(oakWardrobe), { matchFacadeGrain: true });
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
