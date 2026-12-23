import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_OFFER } from './platform-offer';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { createDesignSpecCodec } from '../../src/spec/infrastructure/serialization/design-spec-codec';
import { platformStudio } from '../../src/catalogue/domain/studio-context';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { buildModel } from '../../src/checks/domain/build-model';
import { clearanceFindings } from '../../src/checks/domain/rules/clearance-pack';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { applyFix } from '../../src/checks/application/engine-fixes';
import { drawingInputOf } from '../../src/layout/application/scene-input';
import { tightInFront } from '../../src/checks/domain/drawings/walking-space';
import type { EngineFinding } from '../../src/checks/domain/rules/engine-rules';
import { evaluate } from '../../src/checks/domain/rules/rule-packs';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import type { StudioFurnishing } from '../../src/design/domain/studio/studio';
const { projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });

/** Room clearances: a front that opens, or shelves that are reached, need the floor in front of them kept clear. */

const scene = (spec: object): EditorScene => {
  const r = buildFromSpec(createDesignSpecCodec({ studioCtx: platformStudio() }).parseDesignSpec({ specVersion: 1, ...spec }), 'p', { offer: PLATFORM_OFFER });
  assert.ok(r.ok, JSON.stringify(!r.ok && r.problems));
  return projectToScene(r.project)!;
};
const found = (s: EditorScene): EngineFinding[] => clearanceFindings(PLATFORM_STUDIO, buildModel(PLATFORM_STUDIO, drawingInputOf(s)));
/** The fronts something stands in the way of; the ways too narrow to walk are read by `ways`. */
const titles = (s: EditorScene) => found(s).filter(f => f.severity === 'warning').map(f => f.title);
const ways = (s: EditorScene) => found(s).filter(f => f.severity === 'advice');
const moved = (s: EditorScene, kind: string, at: Partial<StudioFurnishing>): EditorScene =>
  ({ ...s, studio: { ...s.studio!, furnishings: (s.studio!.furnishings ?? []).map(f => f.kind === kind ? { ...f, ...at } : f) } }) as EditorScene;

const KITCHEN = { room: { width: 420, depth: 420, furnishings: [{ kind: 'bed', type: 'single', wall: 3, at: 130 }] },
  kitchen: [{ unit: 'drawers', against: 3, from: 100 }, { unit: 'dishwasher' }, { unit: 'base', steps: [{ do: 'doors', layout: 'bay' }] }] };

test('room clearances: a bed across the front of kitchen units is flagged for its drawers and doors', () => {
  const open = scene(KITCHEN);
  assert.deepEqual(titles(open), [], 'the bed against the far wall leaves the fronts clear');
  const [drawers, , cupboard] = open.wardrobes;
  for (const [piece, what] of [[drawers!, 'drawer'], [cupboard!, 'door']] as const) {
    const found = titles(moved(open, 'bed', { x: piece.x, z: piece.z - 160, angle: 0 }));
    assert.ok(found.some(t => new RegExp(`${what} can't open: the .*bed`, 'i').test(t)), found.join('\n'));
  }
});

test('room clearances: an armchair in front of open shelves keeps them out of reach', () => {
  const s = scene({ room: { width: 420, depth: 420, furnishings: [{ kind: 'armchair', wall: 2, at: 200 }] }, storage: [{ piece: 'bookcase', against: 1, from: 20 }] });
  assert.deepEqual(titles(s), []);
  const shelf = s.wardrobes[0]!;
  const found = titles(moved(s, 'armchair', { x: shelf.x, z: shelf.z + 80 }));
  assert.ok(found.some(t => /Shelves can't be reached: the .*armchair/i.test(t)), found.join('\n'));
});

/** Walking space: 90 cm to pass in front of a piece, 107 between two kitchen fronts, said once for each pair of runs. */

const CHEST = { piece: 'chest', against: 1, from: 100 };
/** A second chest facing the first across `gap` cm, standing free in a room `depth` cm deep. */
const facing = (gap: number, depth = 500, turn = 180) => scene({ room: { width: 500, depth }, storage: [CHEST, { piece: 'chest', place: { x: -110, z: 67.5 + gap, turn } }] });

test('walking space: two chests 60 cm apart are one note, and the one that stands free is moved back in one step', () => {
  const s = facing(60), [way, ...more] = ways(s);
  assert.equal(more.length, 0);
  assert.deepEqual([way!.title, way!.severity, way!.measured?.value, way!.limit?.value], ['60 cm between W1 and W2: 90 cm lets a person pass', 'advice', 600, 900]);
  assert.match(way!.why, /With a drawer open, \d+ cm is left/);
  assert.deepEqual(way!.fixes.map(f => f.label), ['Move W2 back 30 cm', 'Show']);
  let checkpoints = 0;
  const commands = createSceneCommands(() => s, { studioCtx: PLATFORM_STUDIO, checkpoint: () => { checkpoints++; } });
  const before = { ...s.wardrobes[1]! };
  assert.ok(applyFix(way!.fixes[0]!.action, { scene: () => s, select: () => {}, splitSelectedBay: () => assert.fail(), thickerShelves: () => false, setConstruction: () => {},
    setBayWidths: () => false, setSliding: () => false, raiseItem: () => false, movePieces: commands.movePieces }));
  assert.deepEqual([s.wardrobes[1]!.x, s.wardrobes[1]!.z - before.z, s.wardrobes[1]!.angle], [before.x, 30, before.angle]);
  assert.equal(checkpoints, 1);
  assert.deepEqual(found(s), []);
});

test('walking space: nothing to move back where both stand on walls, or no room is left behind', () => {
  const walls = scene({ room: { width: 500, depth: 150 }, storage: [CHEST, { piece: 'chest', against: 3, from: 320 }] });
  const [way] = ways(walls);
  assert.deepEqual(way?.fixes.map(f => f.label), ['Show']);
  assert.match(way!.why, /Shallower furniture/);
  assert.deepEqual(ways(facing(60, 170))[0]?.fixes.map(f => f.label), ['Show'], 'free, with 20 cm behind it');
  // Its back turned to the first, moving it back would only close the way.
  assert.deepEqual(ways(facing(60, 500, 0)).map(f => f.fixes.map(x => x.label)), [['Show']]);
  // A move back must not take the way in front of what stands behind it.
  const third = scene({ room: { width: 500, depth: 300 }, storage: [CHEST, { piece: 'chest', place: { x: -110, z: 127.5, turn: 180 } }, { piece: 'chest', against: 3, from: 320 }] });
  assert.deepEqual(ways(third).find(f => /W1 and W2/.test(f.title))?.fixes.map(f => f.label), ['Show']);
  assert.deepEqual(ways(facing(90)), [], 'at the figure it is enough');
});

test('walking space: between two kitchen fronts it is a work aisle, once for the two runs', () => {
  const [way, ...more] = ways(scene({ room: { width: 240, depth: 220 }, kitchen: [{ unit: 'drawers', against: 1, from: 0 }, { unit: 'base' },
    { unit: 'drawers', against: 3, from: 0 }, { unit: 'base' }, { unit: 'base' }, { unit: 'base' }, { unit: 'upper', against: 1, from: 0 }] }));
  assert.equal(more.length, 0);
  assert.match(way!.title, /^100 cm between K\d and K\d: 107 cm lets a person work there$/, 'worktop to worktop, not front to front; a wall unit is not in the way');
  assert.match(way!.why, /two cooks about 122 cm/);
});

test('walking space: an island of several cabinets moves back as one', () => {
  const s = scene({ room: { width: 500, depth: 500 }, kitchen: [{ unit: 'drawers', against: 1, from: 0 }, { unit: 'base' },
    { unit: 'drawers', place: { x: -220, z: 157, turn: 180 } }, { unit: 'base', place: { x: -160, z: 157, turn: 180 } }] });
  const [way] = ways(s), action = way!.fixes[0]!.action;
  assert.ok(action.kind === 'move-pieces');
  assert.deepEqual(action.to.map(p => p.piece), s.wardrobes.slice(2).map(w => w.id));
  assert.ok(createSceneCommands(() => s, { studioCtx: PLATFORM_STUDIO }).movePieces(action.to));
  assert.deepEqual(ways(s), []);
  assert.equal(s.wardrobes[2]!.z, s.wardrobes[3]!.z);
});

test('walking space: a bed in the way counts, a stool a person moves aside does not', () => {
  const s = scene({ room: { width: 420, depth: 420, furnishings: [{ kind: 'bed', type: 'double', wall: 3, at: 200 }, { kind: 'stools', wall: 3, at: 350 }] }, wardrobes: [{ against: 1, from: 130, width: 100, doors: 'hinged' }] });
  const w = s.wardrobes[0]!, bed = s.studio!.furnishings!.find(f => f.kind === 'bed')!, front = w.z + w.state.d / 2;
  const at = (kind: string, gap: number, depth: number) => moved(s, kind, { x: w.x, z: front + gap + depth / 2, angle: 180 });
  assert.deepEqual(ways(at('bed', 70, bed.depth)).map(f => f.title), ['70 cm between W1 and the bed: 90 cm lets a person pass']);
  assert.deepEqual(ways(at('bed', 90, bed.depth)), []);
  assert.deepEqual(ways(at('stools', 70, 40)), []);
});

/** What Design check says of the room in front of pieces, from every pack that speaks of it. */
const inFront = (s: EditorScene) => evaluate(PLATFORM_STUDIO, buildModel(PLATFORM_STUDIO, drawingInputOf(s))).findings.filter(f => f.pack === 'clearance' || /^practice:(access|passage)/.test(f.id));
test('room clearances: a drawer another piece stands in the way of is a warning, said once with its fix; a door\'s swing is left to the manufacturing check', () => {
  const drawers = inFront(facing(15));
  assert.deepEqual(drawers.map(f => [f.pack, f.severity, f.title, f.pieces?.length]), [['practice', 'warning', 'W1, W2: its drawers come out 40 cm and have 15', 2]], 'both chests at once, and no note on the way between them as well');
  assert.deepEqual(drawers[0]!.fixes.map(f => f.label), ['Move W2 back 75 cm', 'Show']);
  // Once the drawers open and someone can stand there, only the way past is narrow.
  assert.deepEqual(inFront(facing(60)).map(f => [f.pack, f.severity]), [['clearance', 'advice']]);
  // What stands loose is named, by one pack alone.
  const bed = scene({ room: { width: 500, depth: 500, furnishings: [{ kind: 'bed', type: 'single', wall: 3, at: 130 }] }, storage: [CHEST] }), chest = bed.wardrobes[0]!;
  const blocked = inFront(moved(bed, 'bed', { x: chest.x, z: chest.z + 142, angle: 0 }));
  assert.deepEqual(blocked.map(f => f.pack), ['clearance'], blocked.map(f => f.title).join('\n'));
  assert.match(blocked[0]!.title, /^W1 A drawer can't open: the .*bed/i);
  const doors = scene({ room: { width: 500, depth: 500 }, wardrobes: [{ against: 1, from: 100, width: 100, doors: 'hinged' }, { place: { x: -100, z: 120, turn: 180 }, width: 100, doors: 'hinged' }] });
  const all = evaluate(PLATFORM_STUDIO, buildModel(PLATFORM_STUDIO, drawingInputOf(doors))).findings;
  assert.ok(all.some(f => f.pack === 'manufacturing' && /door opens .* then meets/.test(f.title)), all.map(f => f.title).join('\n'));
  assert.deepEqual(all.filter(f => f.pack === 'clearance').map(f => f.severity), ['advice']);
});

test('walking space: beside a run that turns the corner nobody passes', () => {
  const corner = scene({ room: { width: 400, depth: 400 }, wardrobes: [{ against: 1, from: 0, width: 300 }, { against: 4, from: 60, width: 200 }] });
  assert.equal(corner.wardrobes.length, 2);
  assert.deepEqual(ways(corner), []);
});

test('the words beside the gap while a piece is moved go by the same measure', () => {
  for (const [gap, tight] of [[60, true], [89, true], [90, false], [150, false]] as const) assert.equal(tightInFront(PLATFORM_STUDIO, drawingInputOf(facing(gap)), 2), tight, gap + ' cm');
});
