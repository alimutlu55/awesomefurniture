import '../helpers/install-platform';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDesign } from '../../src/domain/wardrobe/default-design';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import type { DrawingInput } from '../../src/domain/drawings/room-pieces';
import { cabinetBoards } from '../../src/domain/drawings/cabinet-boards';
import { validateForManufacture } from '../../src/domain/drawings/manufacturing-validation';
import { makePiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import { compileFactoryJob } from '../../src/domain/factory/compile-factory-job';
import { depthSlopeOf } from '../../src/domain/wardrobe/shape/depth-shape';
import { createStudio } from '../../src/domain/studio/studio-templates';
import { wallLine } from '../../src/domain/studio/studio';
import { addCeiling } from '../../src/domain/studio/studio-ceiling';
import { depthSlopedCeilingFit } from '../../src/domain/studio/studio-fit';
import { ceilingClearance } from '../../src/domain/studio/studio-clearance';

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

  const boards = cabinetBoards(design);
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
      const mp = makePiece(asInput(design), 1)!;
      const defects = verifyPiece(mp);
      assert.deepEqual(defects, [], `${joints}/${back}: zero Make buildability defects`);

      const validation = validateForManufacture(asInput(design));
      assert.equal(validation.ready, true, `${joints}/${back}: validateForManufacture ready (got: ${validation.findings.map(f => f.message).join('; ')})`);

      const job = compileFactoryJob(asInput(design));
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
  const v = validateForManufacture(asInput(twisted));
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
  assert.deepEqual(verifyPiece(makePiece(asInput(fittedDesign), 1)!), [], 'eaves-fitted wardrobe passes geometric verification');
  assert.equal(validateForManufacture(asInput(fittedDesign)).ready, true, 'eaves-fitted wardrobe is ready for manufacture');
});
