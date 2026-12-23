import type { DrawingInput } from '../../src/furniture/domain/placed-piece';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import { PLATFORM_OFFER } from './platform-offer';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { createDesignSpecCodec } from '../../src/spec/infrastructure/serialization/design-spec-codec';
import { hardwareList } from '../../src/build/domain/drawings/hardware-list';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { makePiece } from '../../src/build/domain/make-parts';
import { STOP_90 } from '../../src/furniture/domain/wardrobe/hinges';
import { hinge, TIGHT_SIDE } from '../../src/furniture/domain/wardrobe/hinge-rules';
import type { EditorState } from '../../src/editing/application/projects/editor-scene';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const { projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const platformPort = studioContext(platformCatalog());

/** The hinge chosen for each leaf by where it is (P1-07): zero-protrusion over pull-outs, 155° beside another piece,
 * else 110°, stopped square beside a wall (door-beside-wall.test.ts); a leaf's own setting wins. */

const alone = (design: EditorState): DrawingInput => ({ pieces: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, design }] });
const hinges = (input: DrawingInput) => hardwareList(PLATFORM_STUDIO, placePieces(PLATFORM_STUDIO, input)).flatMap(t => t.rows).filter(r => /hinge/i.test(r[0]!)).map(r => [r[0], Number(r[2])]);
const bought = (input: DrawingInput) => makePiece(PLATFORM_STUDIO, input, input.pieces[0]!.id)!.buy.filter(b => b.kind === 'hinge').map(b => [b.size, b.qty]);
function wardrobe(change: Partial<EditorState> = {}) {
  const s = createEditorState(platformPort);
  Object.assign(s, { w: 60, n: 1, wt: [1, 1, 1, 1, 1, 1], doors: 'hinged', secs: [[], [], [], [], [], []] }, change);
  return s;
}

test('a bay with a basket hangs its door on zero-protrusion hinges', () => {
  const input = alone(wardrobe({ secs: [[{ k: 'basket', h: 32 }], [], [], [], [], []] as never }));
  assert.deepEqual(hinges(input), [[hinge(PLATFORM_STUDIO, 'zero').name, 5]]);
  assert.deepEqual(bought(input), [[hinge(PLATFORM_STUDIO, 'zero').size, 5]], 'Make buys the same');
  assert.deepEqual(hinges(alone(wardrobe())), [[hinge(PLATFORM_STUDIO, 'standard').name, 5]], 'an empty bay keeps 110°');
});

test('a door hinged against a wall keeps its 110° hinges, stopped at 90°: 155° would only swing it into the wall', () => {
  const built = buildFromSpec(createDesignSpecCodec({ studioCtx: platformStudio() }).parseDesignSpec({ specVersion: 1, room: { width: 60, depth: 300 }, wardrobes: [{ against: 1, fill: true }] }), 'p', { offer: PLATFORM_OFFER });
  assert.ok(built.ok, JSON.stringify(!built.ok && built.problems));
  const scene = projectToScene(built.project)!, c = scene.wardrobes[0]!;
  c.state.doors = 'hinged';
  const input: DrawingInput = { studio: scene.studio, pieces: [{ id: c.id, name: c.name, x: c.x, y: c.y, z: c.z, angle: c.angle, design: c.state }] };
  const placed = placePieces(PLATFORM_STUDIO, input)[0]!;
  assert.ok(placed.sides.left.wall < TIGHT_SIDE && placed.sides.right.wall < TIGHT_SIDE, JSON.stringify(placed.sides));
  assert.deepEqual(hinges(input), [[hinge(PLATFORM_STUDIO, 'standard').name, 5]]);
  assert.deepEqual(bought(input), [[hinge(PLATFORM_STUDIO, 'standard').size + ' + ' + STOP_90, 5]]);
});

test('beside another wardrobe the hinge side opens wide; a pair\'s middle edges are not at an end', () => {
  const a = wardrobe({ w: 100 }), b = wardrobe({ w: 100 });
  const input: DrawingInput = { pieces: [{ id: 1, name: 'A', x: 0, y: 0, z: 0, angle: 0, design: a }, { id: 2, name: 'B', x: 100, y: 0, z: 0, angle: 0, design: b }] };
  // A's pair: left leaf hinges on A's free left end (110°), right leaf on its right end against B (155°).
  assert.deepEqual(bought(input).sort(), [['110°', 5], ['155°', 5]]);
});

test('a leaf\'s own hinge setting wins over the choice', () => {
  const input = alone(wardrobe({ secs: [[{ k: 'basket', h: 32 }], [], [], [], [], []] as never, fronts: { leaves: { '0.0': { hingeKind: 'widest' } } } }));
  assert.deepEqual(hinges(input), [[hinge(PLATFORM_STUDIO, 'widest').name, 5]]);
});
