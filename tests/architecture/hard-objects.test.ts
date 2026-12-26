import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PLATFORM_STUDIO as S } from '../helpers/platform-catalog';
import { PLATFORM_OFFER } from './platform-offer';
import { buildModel } from '../../src/build/domain/build-model';
import { manufacturingPack } from '../../src/checks/domain/rules/manufacturing-pack';
import { evaluate } from '../../src/checks/domain/rules/rule-packs';
import { FIXTURES } from '../../src/design/domain/studio/fixtures/fixture-kinds';
import { FURNISHINGS } from '../../src/design/domain/studio/furnishings/furnishing-kinds';
import type { Studio, StudioCeiling, StudioOpening } from '../../src/design/domain/studio/studio';
import { WALL_UTILITIES } from '../../src/design/domain/studio/wall-utilities';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import { drawingInputOf } from '../../src/layout/application/scene-input';
import { inTheWay } from '../../src/layout/domain/drawings/obstacles';
import { newFixturePiece, newFurnishingPiece } from '../../src/layout/domain/pieces/pieces';
import { studioObstacles } from '../../src/layout/domain/pieces/room-things';
import { placePieces } from '../../src/layout/domain/room-pieces';
import type { Mover } from '../../src/room/domain/collidable';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { createDesignSpecCodec } from '../../src/spec/infrastructure/serialization/design-spec-codec';

/** Every hard object answers one question for itself (room/domain/collidable.ts): what of it is in the way of a piece, a
 * front or a person. Whatever moves asks that and never what it has met, so nothing hard is passed through because somebody
 * forgot to name it. */
const { projectToScene } = createEditorMapper({ studioCtx: S }), { parseDesignSpec } = createDesignSpecCodec({ studioCtx: S });
function sceneOf(spec: object): EditorScene {
  const built = buildFromSpec(parseDesignSpec({ specVersion: 1, ...spec }), 'p', { offer: PLATFORM_OFFER });
  assert.ok(built.ok, JSON.stringify(!built.ok && built.problems));
  return projectToScene(built.project)!;
}
const furnish = (scene: EditorScene, over: Partial<Studio>) => { scene.studio = { ...scene.studio!, ...over }; return scene; };
/** What is in the way of `mover` in this room: each thing once, by what a person calls it. */
function stoppedBy(scene: EditorScene, mover: Mover): string[] {
  const input = drawingInputOf(scene);
  return [...new Set(inTheWay(S, mover, input.studio, placePieces(S, input)).map(o => o.of.family === 'cabinet' ? 'cabinet ' + o.of.id : o.name))].sort();
}
const swings = (scene: EditorScene) => evaluate(S, buildModel(S, drawingInputOf(scene)), [manufacturingPack]).findings.filter(f => /then meets/.test(f.title)).map(f => f.title);

/** A kitchen with everything in it: a base cabinet, a sink on its worktop, a splashback, a wall cabinet, a shelf. */
const kitchen = () => sceneOf({ room: { width: 500, depth: 400 }, kitchen: [{ unit: 'base', against: 1, from: 60, width: 80 }, { unit: 'sink-top' }, { unit: 'upper', against: 1, from: 200 }, { unit: 'shelf', against: 1, from: 300 }] });
const CEILINGS: StudioCeiling[] = [
  { id: 'slope', wall: 'w3', run: 'across', depth: 100, profile: [{ t: 0, y: 150 }, { t: 100, y: 260 }] },
  { id: 'pillar', wall: 'w2', run: 'along', depth: 30, profile: [{ t: 100, y: 0 }, { t: 130, y: 0 }] },
];

test('every kind of fixture, furnishing and wall fitting there is says what it is in the way of', () => {
  const scene = kitchen(), wall = scene.studio!.walls[2]!.id;
  const expected = (family: string, kind: string): readonly Mover[] => {
    const { stands } = FURNISHINGS.find(k => k.key === kind) ?? {}, utility = WALL_UTILITIES.find(k => k.kind === kind);
    if (family === 'utility') return utility!.standsOut ? ['front', 'person'] : [];
    return stands === 'flat' ? [] : stands === 'aside' ? ['piece', 'front'] : ['piece', 'front', 'person'];
  };
  const told = (studio: Studio, family: string) => (['piece', 'front', 'person'] as const).filter(mover => inTheWay(S, mover, studio, []).some(o => o.of.family === family));
  const empty = { ...scene.studio!, openings: [], fixtures: [], furnishings: [] };
  for (const { key } of FURNISHINGS) {
    const f = { ...newFurnishingPiece(S, key)!.data, id: 'x' };
    assert.deepEqual(told({ ...empty, furnishings: [f] }, 'furnishing'), expected('furnishing', key), key);
  }
  for (const kind of FIXTURES) {
    const f = { ...newFixturePiece(S, kind.key)!.data, id: 'x', wall, offset: 200 }, hangs = inTheWay(S, 'front', { ...empty, fixtures: [f] }, []).filter(o => o.of.family === 'fixture').every(o => o.bottom >= .5);
    assert.deepEqual(told({ ...empty, fixtures: [f] }, 'fixture'), hangs ? ['piece', 'front'] : ['piece', 'front', 'person'], kind.key);
  }
  for (const { kind, width, height, sill } of WALL_UTILITIES)
    assert.deepEqual(told({ ...empty, openings: [{ id: 'x', wall, kind, offset: 200, width, height, sill }] }, 'utility'), expected('utility', kind), kind);
});

test('in one furnished room a front, a person and a piece are each stopped by all that is hard to them', () => {
  const scene = kitchen(), { walls, openings } = scene.studio!;
  furnish(scene, { ceilings: CEILINGS, openings: [...openings, { id: 'r', wall: walls[1]!.id, kind: 'radiator', offset: 250, width: 80, height: 60, sill: 15 } as StudioOpening],
    furnishings: [{ ...newFurnishingPiece(S, 'stools')!.data, id: 's', x: 0, z: 60 }, { ...newFurnishingPiece(S, 'rug')!.data, id: 'g' }],
    fixtures: [{ ...newFixturePiece(S, 'toilet')!.data, id: 't', wall: walls[2]!.id, offset: 200 }] });
  const ids = scene.wardrobes.map(w => 'cabinet ' + w.id).sort();
  assert.equal(ids.length, 4);
  assert.deepEqual(stoppedBy(scene, 'front').filter(n => !/^cabinet/.test(n)), ['bar stools', 'ceiling', 'floor', 'pillar or boxing', 'radiator', 'toilet', 'wall', 'worktop']);
  assert.deepEqual(stoppedBy(scene, 'front').filter(n => ids.includes(n)), ids, 'every cabinet, a sink on the worktop and a shelf on the wall with them');
  assert.deepEqual(stoppedBy(scene, 'person').filter(n => !/^cabinet/.test(n)), ['radiator', 'wall', 'worktop'], 'the toilet hangs clear of the floor, and the rug, the stools and the ceiling stop nobody');
  assert.deepEqual([...new Set(studioObstacles(S, scene.studio).map(o => o.id.split(':')[0]))].sort(), ['fixture', 'furnishing', 'shape', 'wall']);
});

test('a doorway lets a front through as high as it is: a taller door meets the wall over it', () => {
  const scene = sceneOf({ room: { width: 300, depth: 105 }, wardrobes: [{ against: 1, width: 120, height: 240, from: 90, doors: 'hinged' }] }), facing = scene.studio!.walls[2]!.id;
  const doorway = (height: number) => swings(furnish(scene, { openings: [{ id: 'd', wall: facing, kind: 'archway', offset: 150, width: 200, height, sill: 0 }] }));
  assert.deepEqual(doorway(245), []);
  assert.deepEqual(doorway(205), Array(2).fill('W1 door opens 49° of 110°, then meets wall 3'));
});

test('a door that opens into a shelf on the next wall is told of', () => {
  const at = (from: number) => swings(sceneOf({ room: { width: 400, depth: 350 }, wardrobes: [{ against: 1, width: 100, height: 220, from: 0, doors: 'hinged' }], kitchen: [{ unit: 'shelf', against: 4, from }] }));
  assert.ok(at(180).some(line => /^W1 door opens \d+° of 90°, then meets K\d$/.test(line)), at(180).join('\n'));
  assert.ok(!at(100).some(line => /meets K/.test(line)), at(100).join('\n'));
});
