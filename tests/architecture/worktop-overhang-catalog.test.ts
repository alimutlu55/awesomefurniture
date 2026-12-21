import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import { studioContext } from '../../src/domain/catalog/studio-context';
import assert from 'node:assert/strict';
import test from 'node:test';
import { stampNewPiece } from '../../src/domain/catalog/stamp';
import { param } from '../../src/domain/construction/parameters';
import { constructionDetails } from '../../src/domain/drawings/construction-details';
import { planDimensions } from '../../src/domain/drawings/plan-dimensions';
import { placePieces } from '../../src/domain/drawings/room-pieces';
import { unitDetailViews } from '../../src/domain/drawings/unit-detail';
import { createKitchenDesign, kitchenPreset } from '../../src/domain/kitchen/kitchen-design';
import { kitchenSpans } from '../../src/domain/kitchen/kitchen-runs';
import { worktopOverhangOf } from '../../src/domain/kitchen/worktop-values';
import type { Studio } from '../../src/domain/studio/studio';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { completeProfile } from '../helpers/complete-profile';
const installedPort = () => catalogPort(testCatalog);

/** B52 with a business overhang of 30 mm installed: new units are stamped with it, and the run's worktop, the unit section,
 * D3, the plan and the 3D sink read it (own file: it installs a catalog for the whole process). */
const testCatalog = catalogFromSource({ business: 'stone-studio', profile: completeProfile({ parameters: { worktopOverhang: { defaults: { kitchen: 30 } } } }) });
const testKnown = studioContext(testCatalog);

const unit = (preset: string): EditorDesign => {
  const { design, skipped } = stampNewPiece(createKitchenDesign(testKnown, kitchenPreset(preset)!.unit, preset), installedPort().stamp, testKnown);
  assert.deepEqual(skipped, [], preset);
  return design;
};
/** Units side by side against the back wall, from x 0: each centred on its own width, its back on the wall's face. */
const run = (...designs: EditorDesign[]) => {
  let x = 0;
  return designs.map((design, i) => {
    const at = x + design.w / 2; x += design.w;
    return { id: i + 1, name: 'K' + (i + 1), x: at, y: 0, z: design.d / 2, angle: 0, state: design };
  });
};
/** One back wall, its face on z 0, long enough for a short run. */
const studio = {
  template: 'custom',
  corners: [{ id: 'a', x: -6, z: 300 }, { id: 'b', x: -6, z: -6 }, { id: 'c', x: 400, z: -6 }],
  walls: [{ id: 'back', a: 'b', b: 'c', thickness: 12, height: 260 }, { id: 'left', a: 'a', b: 'b', thickness: 12, height: 260 }],
  openings: [],
} as unknown as Studio;
const placed = (units: ReturnType<typeof run>) => placePieces(testKnown, { studio, pieces: units.map(({ state, ...u }) => ({ ...u, design: state })) });

test('worktop overhang catalog · a new unit with a worktop is stamped with 30 mm; a sink or hob has none', () => {
  const drawers = unit('drawers');
  assert.equal(drawers.construction?.worktopOverhangMm, 30);
  assert.equal(param(testKnown, drawers, 'worktopOverhang'), 30);
  assert.equal(worktopOverhangOf(drawers), 3);
  for (const fixture of ['sink-top', 'hob-top']) assert.equal(unit(fixture).construction?.worktopOverhangMm, undefined, fixture);
  assert.equal(unit('upper').construction?.worktopOverhangMm, undefined, 'a wall unit carries no worktop');
});

test('worktop overhang catalog · a drawer and a base unit give one worktop 120 long and 61 deep', () => {
  const spans = kitchenSpans(testKnown, run(unit('drawers'), unit('base')));
  const worktop = spans.filter(s => s.kind === 'worktop');
  assert.deepEqual(worktop.map(s => [s.units, s.length, s.depth, s.y, s.height]), [[[1, 2], 120, 61, 86, 4]]);
});

test('worktop overhang catalog · the unit section, D3 and the plan stop at the 30 mm overhang', () => {
  const pieces = placed(run(unit('drawers'), unit('base')));
  const section = unitDetailViews(testKnown, pieces[0]!, pieces).find(v => v.title === 'Section A–A')!.items;
  const depthStops = section.flatMap(i => i.kind === 'dims' ? [i.stops] : []).find(s => s.includes(580))!;
  assert.equal(depthStops.at(-1), 610, 'the worktop depth stop is at 58 + 3 cm');
  const d3 = constructionDetails(testKnown, pieces).flat().filter(v => v.title.startsWith('D3'));
  assert.equal(d3.length, 1);
  assert.equal(d3[0]!.title, 'D3 Worktop 40 · front 18', 'one overhang in the kitchen: the title does not name it');
  assert.ok(d3[0]!.items.some(i => i.kind === 'dims' && i.stops.join() === '0,18,30'), 'D3 draws a 30 mm overhang');
  const dims = planDimensions(testKnown, studio, pieces, pieces, false, false).flatMap(i => i.kind === 'dims' ? [i] : []);
  const front = dims.find(i => i.side === -1 && i.row === 0 && i.dir.x === 1)!;
  assert.equal(front.origin.y, -610, 'the front chain stands at the deepest front plus 3 cm');
  assert.ok(dims.some(i => i.stops.join() === '0,580,610'), 'the end depth stops at the front plus 3 cm');
});

test('worktop overhang catalog · D3 names each overhang when the worktops use more than one', () => {
  const plain = { ...unit('base'), construction: { joints: 'confirmat', back: 'nailed' } as const };
  const pieces = placed(run(unit('drawers'), unit('base'), plain));
  assert.deepEqual(constructionDetails(testKnown, pieces).flat().map(v => v.title).filter(t => t.startsWith('D3')),
    ['D3 Worktop 40 · front 18 · 30 mm overhang', 'D3 Worktop 40 · front 18 · 20 mm overhang']);
});

test('worktop overhang catalog · a sink fitting in a unit is set half the overhang forward in 3D', () => {
  const sinkUnit = { ...unit('base'), secs: [[{ k: 'sink', h: 20 }]] } as EditorDesign;
  // The value kitchen-run-renderer.ts sets the sink and hob fittings forward by.
  assert.equal(worktopOverhangOf(sinkUnit) / 2, 1.5);
});
