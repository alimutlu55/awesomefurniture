import type { DrawingInput } from '../../src/furniture/domain/placed-piece';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { cabinetBoards } from '../../src/furniture/domain/boards/cabinet-boards';
import { validateForManufacture } from '../../src/checks/domain/drawings/manufacturing-validation';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { compileFactoryJob } from '../../src/documents/domain/factory/compile-factory-job';
import { depthSlopeOf } from '../../src/furniture/domain/wardrobe/shape/depth-shape';
import { createStudio } from '../../src/design/domain/studio/studio-templates';
import { wallLine } from '../../src/design/domain/studio/studio';
import { addCeiling } from '../../src/room/domain/studio-ceiling';
import { depthSlopedCeilingFit } from '../../src/layout/domain/studio/studio-fit';
import { ceilingClearance } from '../../src/layout/domain/studio/studio-clearance';
import { getDecor } from '../../src/catalogue/domain/materials/decor-catalog';
import { defaultMaterials } from '../../src/catalogue/domain/materials/configured-materials';
import type { BoardDecorSKU } from '../../src/catalogue/domain/materials/decor-types';

const asInput = (design: EditorDesign, name = 'Attic Wardrobe'): DrawingInput => ({
  pieces: [{ id: 1, name, x: 0, y: 0, z: 0, angle: 0, design }],
});

const approx = (actual: number, expected: number, eps = 1e-4, msg?: string) => {
  assert.ok(Math.abs(actual - expected) <= eps, `${msg ?? 'mismatch'}: got ${actual}, expected ${expected}`);
};

function atticDesign(overrides: Partial<EditorDesign> = {}): EditorDesign {
  return {
    ...createInitialDesign(),
    w: 120, h: 220, d: 60, n: 2, wt: [1, 1], doors: 'hinged',
    shape: {
      template: 'attic',
      top: [{ x: 0, y: 220 }, { x: 120, y: 220 }],
      back: [160, 160],
    },
    secs: [[{ k: 'shelf', h: 35 }, { k: 'drawer', h: 20 }], [{ k: 'short', h: 106 }]],
    ...overrides,
  };
}

test('attic depth slope · cabinetBoards computes exact hypotenuse top width, trapezoidal sides/partitions, and knee-wall back height', () => {
  const design = atticDesign();
  const slope = depthSlopeOf(design.shape!, design.d, 1.8);
  assert.equal(slope.kind, 'planar');
  if (slope.kind !== 'planar') return;

  // 45° slope: front 220 cm, rear 160 cm over depth 60 cm -> run = 60√2 ≈ 84.8528 cm, t_v = 1.8√2 ≈ 2.5456 cm.
  const expectedRun = Math.hypot(60, 60);
  const expectedTv = 1.8 * Math.SQRT2;
  approx(slope.runCm, expectedRun, 1e-4, 'developed roof hypotenuse');
  approx(slope.thicknessDropCm, expectedTv, 1e-4, 'vertical board thickness drop');
  approx(slope.bevelDeg, 45, 1e-3, '45° bevel angle');

  const boards = cabinetBoards(PLATFORM_STUDIO, design);
  const top = boards.find(b => b.name === 'Top')!;
  const side = boards.find(b => b.name === 'Side')!;
  const partition = boards.find(b => b.name === 'Partition')!;
  const back = boards.find(b => b.name === 'Back')!;
  assert.ok(top && side && partition && back);

  // Top board cut length = 120 cm, cut width = hypotenuse 84.8528 cm (NOT flat 60 cm!).
  approx(top.cut.length, 120, 1e-4, 'top cut length = cabinet width');
  approx(top.cut.width, expectedRun, 1e-3, 'top cut width = sloped hypotenuse');
  assert.ok(top.sideOutline && top.sideOutline.length === 4, 'top carries (z, y) sideOutline parallelogram');

  // Side panel carries exact (z, y) trapezoid: rear top = 160 - t_v, front top = 220 - t_v.
  assert.ok(side.sideOutline && side.sideOutline.length === 4, 'side carries (z, y) trapezoid sideOutline');
  const rearTop = side.sideOutline.find(p => Math.abs(p.x - 0) < 1e-4 && p.y > 50)!;
  const frontTop = side.sideOutline.find(p => Math.abs(p.x - 60) < 1e-4 && p.y > 50)!;
  approx(rearTop.y, 160 - expectedTv, 1e-3, 'side rear top meets sloped top underside');
  approx(frontTop.y, 220 - expectedTv, 1e-3, 'side front top meets sloped top underside');

  // Partition carries exact (z, y) trapezoid interpolated at its actual z0 and z1.
  assert.ok(partition.sideOutline && partition.sideOutline.length === 4, 'partition carries (z, y) trapezoid sideOutline');
  const partRearTop = partition.sideOutline.find(p => Math.abs(p.x - partition.z0) < 1e-4 && p.y > 50)!;
  const partFrontTop = partition.sideOutline.find(p => Math.abs(p.x - partition.z1) < 1e-4 && p.y > 50)!;
  const underAt = (z: number) => 160 + (z / 60) * 60 - expectedTv;
  approx(partRearTop.y, underAt(partition.z0), 1e-3, 'partition rear top height');
  approx(partFrontTop.y, underAt(partition.z1), 1e-3, 'partition front top height');

  // Back panel stops at the knee-wall rear height (around 158 cm), NOT the 220 cm front height!
  assert.ok(back.y1 < 162, `back top (${back.y1} cm) stays at rear knee-wall height, not 220 cm`);
  assert.ok(back.y1 >= 160 - expectedTv, 'back engages the rear underside of the sloped top');
});

test('attic depth slope · planar eaves wardrobe passes verifyPiece, validateForManufacture, and FactoryJob across all joint & back systems', () => {
  for (const joints of ['confirmat', 'cam', 'dowel'] as const) {
    for (const back of ['nailed', 'grooved'] as const) {
      const design = atticDesign({ construction: { joints, back } });
      const mp = makePiece(PLATFORM_STUDIO, asInput(design), 1)!;
      const defects = verifyPiece(PLATFORM_STUDIO, mp);
      assert.deepEqual(defects, [], `${joints}/${back}: zero Make buildability defects`);

      const validation = validateForManufacture(PLATFORM_STUDIO, asInput(design));
      assert.equal(validation.ready, true, `${joints}/${back}: validateForManufacture ready (got: ${validation.findings.map(f => f.message).join('; ')})`);

      const job = compileFactoryJob(PLATFORM_STUDIO, asInput(design));
      assert.equal(job.ready, true, `${joints}/${back}: FactoryJob compiles ready for manufacture`);
    }
  }
});

test('compound roof guard · a twisted two-axis roof (varying in both X and Z) remains blocked from manufacture', () => {
  const twisted: EditorDesign = {
    ...createInitialDesign(), w: 100, h: 220, d: 60, n: 1, wt: [1],
    shape: {
      template: 'custom',
      top: [{ x: 0, y: 220 }, { x: 100, y: 180 }],
      back: [150, 210],
    },
  };
  assert.equal(depthSlopeOf(twisted.shape!, twisted.d, 1.8).kind, 'compound');
  const v = validateForManufacture(PLATFORM_STUDIO, asInput(twisted));
  assert.equal(v.ready, false);
  assert.ok(v.findings.some(f => f.id.startsWith('compound-roof:') && f.severity === 'critical'),
    'twisted non-planar roof stays critically blocked');
});

test('room eaves fit · depthSlopedCeilingFit populates shape.back under an attic ceiling and compiles cleanly', () => {
  const baseRoom = createStudio('bedroom');
  // Add a standard sloped eaves ceiling on back wall w1 (40° roof rising away from the wall into the room).
  const atticRoom = addCeiling(baseRoom, 'w1', 'slope')!;
  const wall = atticRoom.walls.find(w => w.id === 'w1')!;
  const line = wallLine(atticRoom, wall)!;
  const placed = { x: (line.a.x + line.b.x) / 2, z: line.a.z + line.nz * (wall.thickness / 2 + 30), angle: 0, w: 180, d: 60 };
  const fit = depthSlopedCeilingFit(atticRoom, placed);
  assert.ok(fit && 'shape' in fit, 'eaves room produces a fitted depth-sloped shape');
  if (!fit || !('shape' in fit)) return;

  assert.ok(fit.shape.back && fit.shape.back.length === fit.shape.top.length, 'attic eaves fit populates shape.back');
  assert.ok(fit.shape.top[0]!.y > fit.shape.back[0]! + 40,
    `front height (${fit.shape.top[0]!.y}) rises well above rear eaves height (${fit.shape.back[0]})`);
  const blocked = ceilingClearance(atticRoom, placed);
  assert.equal(blocked(fit.shape), false, 'fitted depth-sloped shape clears the room ceiling planes');

  const fittedDesign: EditorDesign = {
    ...createInitialDesign(), w: placed.w, h: fit.shape.top[0]!.y, d: placed.d, n: 2, wt: [1, 1], doors: 'none',
    shape: fit.shape,
  };
  assert.deepEqual(verifyPiece(PLATFORM_STUDIO, makePiece(PLATFORM_STUDIO, asInput(fittedDesign), 1)!), [], 'eaves-fitted wardrobe passes geometric verification');
  assert.equal(validateForManufacture(PLATFORM_STUDIO, asInput(fittedDesign)).ready, true, 'eaves-fitted wardrobe is ready for manufacture');
});

/** The outline's highest point straight up from depth `z` (the outline in (z, y)). */
function topAt(outline: readonly { x: number; y: number }[], z: number): number {
  const ys: number[] = [];
  outline.forEach((p, i) => {
    const q = outline[(i + 1) % outline.length]!;
    if ((p.x - z) * (q.x - z) > 0 || Math.abs(q.x - p.x) < 1e-9) return;
    ys.push(p.y + (q.y - p.y) * (z - p.x) / (q.x - p.x));
  });
  return Math.max(...ys);
}

for (const [frontY, rearY] of [[220, 160], [160, 220]] as const) {
  test(`attic depth slope · wide wardrobe (front ${frontY}, rear ${rearY}): the partition a split top meets stays under the roof and holds both halves`, () => {
    const design = atticDesign({
      w: 320, n: 4, wt: [1, 1, 1, 1], h: Math.max(frontY, rearY),
      shape: { template: 'attic', top: [{ x: 0, y: frontY }, { x: 320, y: frontY }], back: [rearY, rearY] },
      secs: [[{ k: 'shelf', h: 35 }], [{ k: 'shelf', h: 35 }], [{ k: 'shelf', h: 35 }], [{ k: 'shelf', h: 35 }]],
    });
    const slope = depthSlopeOf(design.shape!, design.d, 1.8);
    assert.equal(slope.kind, 'planar');
    if (slope.kind !== 'planar') return;
    const mp = makePiece(PLATFORM_STUDIO, asInput(design), 1)!;
    const tops = mp.boards.map((b, i) => [b, i] as const).filter(([b]) => b.name === 'Top');
    assert.equal(tops.length, 2, 'the top is split over a partition');
    const seam = (tops[0]![0].x1 + tops[1]![0].x0) / 2;
    const throughIdx = mp.boards.findIndex(b => b.name === 'Partition' && b.x0 < seam && b.x1 > seam);
    const through = mp.boards[throughIdx]!;
    assert.ok(through.sideOutline, 'the partition the top stops at is cut to the slope');
    for (const z of [through.z0, (through.z0 + through.z1) / 2, through.z1])
      approx(topAt(through.sideOutline!, z), slope.overAt(z), 1e-6, `it reaches the roof's outer face at z ${z}, no higher`);
    for (const b of mp.boards.filter(q => q.sideOutline && q.name !== 'Top'))
      for (const z of [b.z0, b.z1]) assert.ok(topAt(b.sideOutline!, z) <= slope.overAt(z) + 1e-6, `${b.name} stays under the roof`);
    for (const [, t] of tops)
      assert.ok(mp.fittings.some(f => f.boards.includes(t) && f.boards.includes(throughIdx)), 'each half of the top is screwed to it');
    assert.deepEqual(verifyPiece(PLATFORM_STUDIO, mp), [], 'Make finds nothing');
  });
}

test('attic depth slope · the CNC program, Make and Section A–A cut the sides and top to the slope', async () => {
  const { unitDetailViews } = await import('../../src/documents/domain/unit-detail');
  const { partOperations } = await import('../../src/build/domain/part-operations');
  const design = atticDesign();
  const input = asInput(design);
  const job = compileFactoryJob(PLATFORM_STUDIO, input);
  const side = job.programs.find(p => p.name === 'Side')!;
  assert.ok(side, 'has a side program');
  const vs = side.outlineFinishedMm.map(p => p.u).sort((a, b) => a - b);
  assert.equal(side.outlineFinishedMm.length, 4);
  assert.ok(vs.some(u => Math.abs(u - (160 - 1.8 * Math.SQRT2) * 10) < 0.2), `the side's rear edge stops at the roof (${JSON.stringify(side.outlineFinishedMm)})`);
  // The banded front edge comes back by its tape; the sloped edge carries straight on to meet it (45°: as far again).
  assert.equal(Math.max(...side.outlineCutMm.map(p => p.v)), side.cutMm.width, 'the cut outline is as wide as the cut part');
  const tape = side.finishedMm.width - side.cutMm.width;
  approx(Math.max(...side.outlineCutMm.map(p => p.u)), side.cutMm.length - tape, 0.11, 'the slope meets the banded edge on its line');
  assert.equal(side.route, 'cnc', 'a side cut to the slope goes to the CNC');
  const top = job.programs.find(p => p.name === 'Top')!;
  approx(Math.max(...top.outlineFinishedMm.map(p => p.v)), Math.hypot(60, 60) * 10, 0.1, 'the top is set out at its developed width');

  const mp = makePiece(PLATFORM_STUDIO, input, 1)!;
  const sidePart = mp.parts.find(p => p.name === 'Side')!;
  const ops = partOperations(mp, sidePart);
  assert.ok(ops.sideOutline && ops.sideOutline.length === 4, 'the operation record carries the side profile');

  const section = unitDetailViews(PLATFORM_STUDIO, input.pieces[0]! as never).find(v => v.title === 'Section A–A')!;
  const near = (p: { x: number; y: number }, x: number, y: number) => Math.abs(p.x - x) < 1 && Math.abs(p.y - y) < 1;
  const shapes = section.items.flatMap(i => (i.kind === 'line' && 'points' in i ? [i.points] : []));
  const under = (160 - 1.8 * Math.SQRT2) * 10;
  assert.ok(shapes.some(ps => ps.some(p => near(p, 0, under)) && ps.some(p => near(p, 600, under + 600))),
    'Section A–A draws the side beyond with its edge along the slope');
  assert.ok(shapes.some(ps => ps.some(p => near(p, 0, 1600)) && ps.some(p => near(p, 600, 2200)) && ps.some(p => near(p, 0, under))),
    'Section A–A cuts the top through along the slope');
});

test('attic depth slope · a grooved back with horizontal grain keeps each sloped upright\'s cut height', () => {
  const horizontal: BoardDecorSKU = { ...getDecor(PLATFORM_STUDIO, 'egger-h3309-st28'), id: 'b:test:horizontal-oak', grainDirection: 'horizontal' };
  const base = PLATFORM_STUDIO, entry = { item: horizontal, retired: false, origin: 'own' as const };
  const items = {
    business: base.business,
    has: (col: string, id: string) => (col === 'materials' && id === horizontal.id) || base.has(col, id),
    get: (col: string, id: string) => (col === 'materials' && id === horizontal.id ? entry : base.get(col, id)),
    all: (col: string) => (col === 'materials' ? [...base.all('materials'), entry] : base.all(col)),
    offered: (col: string) => (col === 'materials' ? [...base.offered('materials'), entry] : base.offered(col)),
  };
  const known = items as unknown as typeof base;
  {
    const design = atticDesign({
      shape: { template: 'attic', top: [{ x: 0, y: 160 }, { x: 120, y: 160 }], back: [220, 220] }, h: 220,
      construction: { joints: 'confirmat', back: 'grooved' },
      materials: { ...defaultMaterials('White'), carcassDecorId: horizontal.id },
    });
    const mp = makePiece(known, asInput(design), 1)!;
    const sloped = mp.boards.filter(q => q.sideOutline && q.name !== 'Top');
    assert.ok(sloped.some(b => b.name === 'Partition' && b.edges === 'W1'), 'a horizontal-grain partition is cut along the depth');
    for (const b of sloped) {
      const sizes = [b.cut.length, b.cut.width].sort((p, q) => p - q), box = [b.z1 - b.z0, b.y1 - b.y0].sort((p, q) => p - q);
      approx(sizes[0]!, box[0]!, 1e-6, `${b.name} cut depth`);
      approx(sizes[1]!, box[1]!, 1e-6, `${b.name} cut height`);
    }
  }
});

test('attic depth slope · the WoodWOP and CIX programs route a sloped side and a rounded front out of the blank; a square part is left to the saw', async () => {
  const { partProgramToMpr } = await import('../../src/documents/domain/factory/cam/mpr-post');
  const { partProgramToCix } = await import('../../src/documents/domain/factory/cam/cix-post');
  const job = compileFactoryJob(PLATFORM_STUDIO, asInput(atticDesign()));
  const side = job.programs.find(p => p.name === 'Side')!, shelf = job.programs.find(p => p.name === 'Shelf')!;
  const slopeU = Math.max(...side.outlineCutMm.filter(p => p.v === 0).map(p => p.u));
  const mpr = partProgramToMpr(side).content, cix = partProgramToCix(side).content;
  assert.match(mpr, /<105 \\Konturfraesen\\/, 'WoodWOP routes the outline');
  assert.match(mpr, /\]1\r\n\$E0\r\nKP\r\n/, 'from a contour section');
  assert.equal((mpr.match(/^KL$/gm) ?? []).length, 4, 'four straight spans');
  assert.ok(mpr.includes(`X=${slopeU}`), 'one of them ends where the slope meets the floor edge');
  assert.ok(mpr.indexOf(']1') < mpr.indexOf('<100 \\WerkStck\\'), 'the contour is declared before the workpiece');
  assert.match(cix, /NAME=ROUT[\s\S]*NAME=GID,VALUE="G1"/, 'CIX routes the same path');
  assert.equal((cix.match(/NAME=LINE_EP/g) ?? []).length, 4);
  assert.ok(cix.includes(`NAME=XE,VALUE=${slopeU}`));
  assert.doesNotMatch(partProgramToMpr(shelf).content, /Konturfraesen/, 'a square shelf is not routed');
  assert.doesNotMatch(partProgramToCix(shelf).content, /NAME=ROUT/);

  const rounded: EditorDesign = { ...createInitialDesign(), w: 100, h: 200, d: 60, n: 2, wt: [1, 1], doors: 'hinged', fronts: { style: 'rounded' },
    secs: [[{ k: 'shelf', h: 35 }], [{ k: 'long', h: 160 }]] };
  const door = compileFactoryJob(PLATFORM_STUDIO, asInput(rounded)).programs.find(p => p.contourCornersMm.length > 0)!;
  assert.ok(door, 'a front with rounded corners');
  const doorMpr = partProgramToMpr(door).content, doorCix = partProgramToCix(door).content;
  assert.ok((doorMpr.match(/^KA$/gm) ?? []).length + (doorMpr.match(/^KL$/gm) ?? []).length > 4, 'its corners are routed round');
  // The rounded style's corners are circular arcs: each is one anticlockwise arc about its centre, r in from both edges.
  const r = door.contourCornersMm[0]!.r;
  assert.ok(doorMpr.includes(`$E1\r\nKA\r\nX=${r}\r\nY=0\r\nZ=0\r\nDS=1\r\nI=${r}\r\nJ=${r}`), 'a round corner is one anticlockwise arc with its centre');
  assert.match(doorCix, /NAME=ARC_EPCE[\s\S]*NAME=DIR,VALUE=dirCCW/);
});
