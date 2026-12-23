import type { DrawingInput } from '../../src/furniture/domain/placed-piece';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import { PLATFORM_OFFER } from './platform-offer';
import assert from 'node:assert/strict';
import { validateForManufacture } from '../../src/checks/domain/drawings/manufacturing-validation';
import { RULES } from '../../src/checks/domain/drawings/manufacturing-rules/index';
import { swing } from '../../src/checks/domain/drawings/manufacturing-rules/swing';
import { pieceOperations } from '../../src/documents/domain/plan-operations';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { createDesignSpecCodec } from '../../src/spec/infrastructure/serialization/design-spec-codec';
import { alone, wardrobe } from './rule-fixtures';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { closedKitchen } from '../helpers/closed-kitchen';
import { PUSH_TO_OPEN } from '../../src/catalogue/domain/wardrobe/handles';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
const { projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });

/** Door swing (P1-13): each leaf swings as far as it opens where it stands, on the plan and in the check; a wall, a piece or a
 * room door in the way is a warning, with a filler, a stop or a fold-back hinge as the fix. */

const swings = (input: DrawingInput) => validateForManufacture(PLATFORM_STUDIO, input).findings.filter(f => f.id.startsWith('swing:'));
/** One wardrobe against the back wall of a room `room` cm wide, `from` its left end, with hinged doors. */
function inRoom(room: number, width: number, from?: number): DrawingInput {
  const built = buildFromSpec(createDesignSpecCodec({ studioCtx: platformStudio() }).parseDesignSpec({ specVersion: 1, room: { width: room, depth: 300 }, wardrobes: [{ against: 1, width, ...(from === undefined ? {} : { from }), doors: 'hinged' }] }), 'p', { offer: PLATFORM_OFFER });
  assert.ok(built.ok, JSON.stringify(!built.ok && built.problems));
  const scene = projectToScene(built.project)!;
  return { studio: scene.studio, pieces: scene.wardrobes.map(c => ({ id: c.id, name: c.name, x: c.x, y: c.y, z: c.z, angle: c.angle, design: c.state })) };
}

// It asked for a filler as wide as the leaf reaches past square, 20 to 54 cm, which nobody builds. A door beside a wall is
// stopped square (door-beside-wall.test.ts), so all it can need is room for its handle.
test('a door hinged against a wall meets it with its handle just before square: a warning, a filler as wide as the handle and a finger', () => {
  const found = swings(inRoom(60, 60));
  assert.equal(found.length, 1, JSON.stringify(found));
  const f = found[0]!;
  assert.equal(f.severity, 'warning');
  assert.equal(f.fix, 'Add a 40 mm filler strip');
  assert.deepEqual(f.strip, { side: 'left', width: 4 });
  assert.deepEqual([f.limit, f.measured], [40, 0], 'a 30 mm handle and 10 mm, against no room beside it');
  assert.match(f.message, /door opens 8\d° of 90°, then meets wall \d$/);
});

test('with room for its handle beside the hinge, it opens clear', () => {
  assert.deepEqual(swings(inRoom(72, 30, 12)), []);
  assert.deepEqual(swings(inRoom(65, 30, 5)), [], '5 cm holds the handle: the leaf no longer swings past square there');
  assert.equal(swings(inRoom(61, 30, 1)).length, 1, 'a gap narrower than the handle stands out does not');
});

test('a handle that stands out less asks for less, and none for nothing', () => {
  const handled = (materials: object) => { const room = inRoom(60, 60); return swings({ ...room, pieces: room.pieces.map(p => ({ ...p, design: { ...p.design, materials: { ...p.design.materials!, ...materials } } })) }); };
  assert.equal(handled({ handleKind: 'knob' })[0]!.limit, 38);
  // Its 15 mm and a finger are 25: the least strip offered is wider.
  assert.deepEqual(handled({ handleKind: 'edge' }).map(f => [f.limit, f.strip!.width]), [[25, 3]]);
  for (const flat of [{ handleKind: 'recessed' }, { handleKind: 'profile' }, { handleFinish: PUSH_TO_OPEN }]) assert.deepEqual(handled(flat), [], JSON.stringify(flat));
});

test('a kitchen unit takes no filler strip: the number is said, with nothing to tap', () => {
  const room = inRoom(60, 60), [piece] = room.pieces, unit = { ...createEditorState(PLATFORM_STUDIO), ...closedKitchen('base', PLATFORM_STUDIO) };
  const [f] = swings({ ...room, pieces: [{ ...piece!, z: piece!.z + (unit.d - piece!.design.d) / 2, design: { ...unit, w: 60, n: 1, fronts: { ...unit.fronts, leaves: { '0.0': { hinge: 'left' } } } } as never }] });
  assert.ok(f);
  assert.deepEqual([f.fix, f.limit, f.strip], ['Add a 40 mm filler', 40, undefined]);
});

test('what a door meets past square beside another piece is a stop\'s to keep it off, not half a metre of filler', () => {
  const deep = { x: 0, y: 0, z: 0, angle: 0, id: 1, name: 'Deep', design: wardrobe({ w: 60, d: 80, n: 1, doors: 'none' }) };
  const found = swings({ pieces: [deep, { ...deep, id: 2, name: 'Beside it', x: 60, z: -10, design: wardrobe({ w: 60, d: 60, n: 1, doors: 'hinged' }) }] });
  assert.deepEqual(found.map(f => [f.fix, f.limit]), [['Fit a 90° opening stop', undefined]]);
  assert.match(found[0]!.message, /opens 9\d° of 155°, then meets W1/);
});

test('a wardrobe in open floor opens clear', () => {
  assert.deepEqual(swings(alone(wardrobe({ w: 200, n: 2, wt: [1, 1, 1, 1, 1, 1], doors: 'hinged' }))), []);
});

test('the plan draws each leaf\'s arc to its hinge\'s angle', () => {
  const pieces = placePieces(PLATFORM_STUDIO, alone(wardrobe({ w: 60, n: 1, doors: 'hinged' })));
  const [door] = pieceOperations(PLATFORM_STUDIO, pieces[0]!), pivot = door!.points[0]!, first = door!.points[1]!, last = door!.points.at(-1)!;
  const angle = (q: { x: number; y: number }) => Math.atan2(q.y - pivot.y, q.x - pivot.x);
  const swept = Math.abs(angle(last) - angle(first)) * 180 / Math.PI;
  assert.ok(Math.abs(Math.min(swept, 360 - swept) - 110) < .5, `a 110° hinge sweeps 110°, not ${swept}`);
});

test('the rule is in the list the manufacturing check runs', () => assert.ok(RULES.includes(swing)));
