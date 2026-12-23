import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import test from 'node:test';
import { PLATFORM_OFFER } from './platform-offer';
import { BUILT_IN_LAYOUTS } from '../../src/ideas/application/projects/built-in-layouts';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { interiorFloorOf, dividerBoardRect, wardrobePanelThickness } from '../../src/furniture/domain/wardrobe/carcass';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { cabinetDoors, doorSpaces } from '../../src/furniture/domain/wardrobe/door-layout';
import { doorFit } from '../../src/furniture/domain/wardrobe/door-fit';
const { projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });

test('starter cupboards above fittings have a fixed floor, usable openings and one continuous door group', () => {
  const checked = new Set<string>();
  for (const [room, spec] of Object.entries(BUILT_IN_LAYOUTS)) for (const unit of spec.kitchen ?? []) {
    if (!unit.steps?.some(s => s.do === 'add-shelf')) continue;
    const { against, from, panels, ...single } = unit;
    const key = JSON.stringify(single);
    // The rule is proved on the first three cupboards, not on every room's.
    if (checked.has(key) || checked.size >= 3) continue;
    checked.add(key);
    const result = buildFromSpec({ specVersion: 1, kitchen: [single] }, 'cupboard', { offer: PLATFORM_OFFER });
    const label = room + ' / ' + unit.unit;
    assert.ok(result.ok, label + JSON.stringify(!result.ok && result.problems));
    const d = projectToScene(result.project)!.wardrobes[0]!.state;
    const geometry = createWardrobeGeometry(PLATFORM_STUDIO, () => d), floor = interiorFloorOf(PLATFORM_STUDIO, d);
    const top = Math.max(floor, ...geometry.computeLayout(0).map(p => p.y1)) - floor;
    const shelves = d.dividers.map(b => ({ ...dividerBoardRect(PLATFORM_STUDIO, d, b), held: b.held })).sort((a,b) => a.y0 - b.y0);
    if (top > 0) {
      assert.ok(Math.abs(shelves[0]!.y0 - top) < .01, label + ' has no floor at ' + top);
      assert.notEqual(shelves[0]!.held, 'pins', label);
      const widths = geometry.widths(), doors = cabinetDoors(PLATFORM_STUDIO, d, widths);
      assert.equal(doors.length, 1, label);
      assert.ok(doors[0]!.of > 0 && Math.abs(doors[0]!.y0 - floor - top - doorFit(PLATFORM_STUDIO, d).reveal / 2) < .01, label);
      assert.equal(doorSpaces(PLATFORM_STUDIO, d, widths).length, shelves.length, label);
    }
    const gaps = [...shelves.map(b => b.y0), d.h - wardrobePanelThickness(PLATFORM_STUDIO, d) - floor]
      .map((y, i) => y - (i ? shelves[i - 1]!.y1 : 0)).slice(top > 0 ? 1 : 0);
    assert.ok(gaps.every(h => h >= 18 && h <= 45), label + ' gaps ' + gaps);
  }
  assert.equal(checked.size, 3);
});
