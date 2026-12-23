import { readyMadeOffer } from '../../src/ideas/domain/ready-made-offer';
import type { ProjectDocument } from '../../src/design/domain/project/project';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_OFFER } from './platform-offer';
import { addFurnitureSet, roomPlan, setCandidates, setPlacements, setPlan } from '../../src/ideas/application/commands/ready-made-commands';
import { buildStarterDesign } from '../../src/ideas/application/projects/build-starter-design';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { buildRoom } from '../../src/spec/application/build-spec-plan';
import { DESIGN_SPEC_VERSION } from '../../src/spec/domain/design-spec';
import { coveredOpenings } from '../../src/layout/domain/opening-cover';
const { projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });

/** Ready-made furniture and rooms in Add furniture: a set goes along the first wall it fits, each card has a plan. */

const EMPTY: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
const roomScene = (room: string) => {
  const project = buildStarterDesign({ kind: 'room', room }, 'r', PLATFORM_OFFER);
  assert.ok(project, room);
  const scene = projectToScene(project);
  assert.ok(scene, room);
  return scene;
};
const sceneOf = (project: ProjectDocument) => {
  const scene = projectToScene(project);
  assert.ok(scene);
  return scene;
};

test('a set is tried against each wall of the room in turn, or on the open floor when there is no room', () => {
  assert.deepEqual(setPlacements(EMPTY, 'kitchen-l'), [{ set: 'kitchen-l' }]);
  const scene = roomScene('bedroom-wardrobes');
  const walls = scene.studio!.walls.length;
  assert.deepEqual(setPlacements(scene, 'wardrobe-wall').map(p => p.against), Array.from({ length: walls }, (_, k) => k + 1));
});

test('a set added to a design keeps what was there and adds its pieces', async () => {
  const before = roomScene('entrance-hall');
  const result = await addFurnitureSet(before, 'office-desk-wall', PLATFORM_OFFER);
  assert.ok(result.ok, !result.ok ? result.message : '');
  const after = sceneOf(result.project);
  assert.ok(after.wardrobes.length > before.wardrobes.length);
  for (const piece of before.wardrobes) assert.ok(after.wardrobes.some(w => w.id === piece.id), piece.id + ' kept');
  assert.equal(after.studio?.walls.length, before.studio?.walls.length, 'the room is the same');
});

test('a set that is not offered is refused with a reason', async () => {
  const result = await addFurnitureSet(EMPTY, 'no-such-set', PLATFORM_OFFER);
  assert.ok(!result.ok);
  assert.match(result.message, /not offered/);
});

test('only the walls a set\'s layout fits on are built, and a room with none is told so without building', async () => {
  const scene = roomScene('kitchen-corner');
  const bare = { ...scene, wardrobes: [], activeWardrobe: 0 };
  const fits = setCandidates(bare, 'kitchen-l', PLATFORM_OFFER);
  assert.ok(fits.length > 0 && fits.length <= setPlacements(bare, 'kitchen-l').length);
  const tried: number[] = [];
  const added = await addFurnitureSet(bare, 'kitchen-l', PLATFORM_OFFER, (spec, onto) => {
    tried.push(spec.sets![0]!.against!);
    return buildFromSpec(spec, 'ready-made', { offer: PLATFORM_OFFER, onto });
  });
  assert.ok(added.ok);
  for (const wall of tried) assert.ok(fits.some(p => p.against === wall), `wall ${wall} was built though the layout does not fit it`);
  // A room too small for an L kitchen on any wall: nothing is built.
  const small = buildRoom(PLATFORM_OFFER, { specVersion: DESIGN_SPEC_VERSION, room: { width: 120, depth: 100 } }, []);
  assert.ok(small);
  const cramped: EditorScene = { ...EMPTY, studio: small };
  assert.deepEqual(setCandidates(cramped, 'kitchen-l', PLATFORM_OFFER), []);
  let built = 0;
  const none = await addFurnitureSet(cramped, 'kitchen-l', PLATFORM_OFFER, (spec, onto) => { built++; return buildFromSpec(spec, 'ready-made', { offer: PLATFORM_OFFER, onto }); });
  assert.equal(built, 0);
  assert.ok(!none.ok && /no wall is long enough/.test(none.message), !none.ok ? none.message : '');
});

test('every set and room card has a plan with pieces, a room with its outline', () => {
  for (const { id } of PLATFORM_OFFER.furnitureSets) {
    const plan = setPlan(id, PLATFORM_OFFER);
    assert.ok(plan && plan.pieces.length, id);
    assert.equal(plan.outline, null);
  }
  for (const { id } of readyMadeOffer(PLATFORM_OFFER.studioCtx).roomTemplates) {
    const plan = roomPlan(id, PLATFORM_OFFER);
    assert.ok(plan && plan.pieces.length && plan.outline && plan.outline.length >= 3, id);
  }
});

test('a set goes along the first wall where it leaves the doors and windows clear', async () => {
  const kitchen = roomScene('kitchen-corner');
  const bare = { ...kitchen, wardrobes: [], activeWardrobe: 0 };
  const result = await addFurnitureSet(bare, 'kitchen-l', PLATFORM_OFFER);
  assert.ok(result.ok, !result.ok ? result.message : '');
  const after = sceneOf(result.project);
  const added = after.wardrobes.map(({ x, y, z, angle, state }) => ({ x, y, z, angle, w: state.w, h: state.h, d: state.d }));
  if (!result.covers) assert.deepEqual(coveredOpenings(after.studio!, added), []);
});

test('a wall unit across a window covers it, a base unit under its sill does not', () => {
  const scene = roomScene('kitchen-corner');
  const studio = scene.studio!;
  const window = studio.openings.find(o => o.kind === 'window')!;
  const wall = studio.walls.find(w => w.id === window.wall)!;
  const a = studio.corners.find(c => c.id === wall.a)!, b = studio.corners.find(c => c.id === wall.b)!;
  const len = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / len, uz = (b.z - a.z) / len, nx = -uz, nz = ux;
  const angle = Math.atan2(-(b.z - a.z), b.x - a.x) * 180 / Math.PI;
  const at = (d: number) => ({ x: a.x + ux * window.offset + nx * (wall.thickness / 2 + d / 2), z: a.z + uz * window.offset + nz * (wall.thickness / 2 + d / 2) });
  const base = { ...at(60), y: 0, angle, w: 60, h: Math.min(85, window.sill - 5), d: 60 };
  const high = { ...at(35), y: window.sill + 10, angle, w: 60, h: 70, d: 35 };
  assert.deepEqual(coveredOpenings(studio, [base]), []);
  assert.deepEqual(coveredOpenings(studio, [high]).map(o => o.id), [window.id]);
});
