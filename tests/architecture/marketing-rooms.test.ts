import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSpec, specFromLink } from '../../src/assistants/app/agent-api';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { SKETCH_CATALOG } from '../../src/ideas/domain/sketch/sketch-catalog';
import { SKETCH_FRAME } from '../../src/furniture/domain/sketch/sketch-rules';
import { emptyWardrobe } from '../../src/website/presentation/wardrobe-hero';
import { WARDROBE_START, wardrobePlannerHref, wardrobeSketchSpec } from '../../src/website/presentation/wardrobe-planner-spec';
const { projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });

// Every piece the site opens in the editor (the ready pieces, the hero's start and any size typed on the page) stands in a
// room against its wall, as a new design does: never alone on an empty floor.
const [minW, maxW] = SKETCH_FRAME.w, [minH, maxH] = SKETCH_FRAME.h, [minD, maxD] = SKETCH_FRAME.d;
const pieces = [
  ...SKETCH_CATALOG.map(t => [t.name, t.sketch] as const),
  ['start', emptyWardrobe(WARDROBE_START)],
  ['smallest', emptyWardrobe({ w: minW, h: minH, d: minD })],
  ['largest', emptyWardrobe({ w: maxW, h: maxH, d: maxD })],
] as const;

// Each is opened as the editor opens it: the link read back, checked by the spec codec, then built.
test('a piece opened from the site stands in a room, against its wall', () => {
  for (const [name, sketch] of pieces) {
    const href = wardrobePlannerHref('en', wardrobeSketchSpec(sketch)), opened = checkSpec(PLATFORM_STUDIO, specFromLink(new URL(href, 'https://furnidraw.com').hash));
    assert.ok(opened.result.ok && opened.project, `${name}: ${opened.result.ok ? '' : JSON.stringify(opened.result.problems)}`);
    const scene = projectToScene(opened.project);
    assert.ok(scene, name);
    assert.ok(scene.studio && scene.studio.walls.length >= 4, `${name} has no room`);
    assert.equal(scene.wardrobes.length, 1, name);
    assert.ok(scene.studio.openings.some(o => o.kind === 'door'), `${name}'s room has no door`);
  }
});
