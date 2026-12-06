import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildFromSpec } from '../../src/application/spec/build-from-spec';
import { projectToScene } from '../../src/application/projects/editor-mapper';
import { SKETCH_CATALOG } from '../../src/domain/sketch/sketch-catalog';
import { SKETCH_FRAME } from '../../src/domain/sketch/sketch-rules';
import { emptyWardrobe } from '../../src/presentation/marketing/wardrobe-hero';
import { WARDROBE_START, wardrobeSketchSpec } from '../../src/presentation/marketing/wardrobe-planner-spec';

// Every piece the site opens in the editor (the ready pieces, the hero's start and any size typed on the page) stands in a
// room against its wall, as a new design does: never alone on an empty floor.
const [minW, maxW] = SKETCH_FRAME.w, [minH, maxH] = SKETCH_FRAME.h, [minD, maxD] = SKETCH_FRAME.d;
const pieces = [
  ...SKETCH_CATALOG.map(t => [t.name, t.sketch] as const),
  ['start', emptyWardrobe(WARDROBE_START)],
  ['smallest', emptyWardrobe({ w: minW, h: minH, d: minD })],
  ['largest', emptyWardrobe({ w: maxW, h: maxH, d: maxD })],
] as const;

test('a piece opened from the site stands in a room, against its wall', () => {
  for (const [name, sketch] of pieces) {
    const built = buildFromSpec(wardrobeSketchSpec(sketch), 'marketing-room');
    assert.ok(built.ok, `${name}: ${built.ok ? '' : JSON.stringify(built.problems)}`);
    const scene = projectToScene(built.project);
    assert.ok(scene, name);
    assert.ok(scene.studio && scene.studio.walls.length >= 4, `${name} has no room`);
    assert.equal(scene.wardrobes.length, 1, name);
    assert.ok(scene.studio.openings.some(o => o.kind === 'door'), `${name}'s room has no door`);
  }
});
