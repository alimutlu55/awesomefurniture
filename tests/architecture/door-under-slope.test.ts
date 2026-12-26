import assert from 'node:assert/strict';
import { test } from 'node:test';
import { asAgent, tap } from '../helpers/comfort';
import { PLATFORM_STUDIO as S } from '../helpers/platform-catalog';
import { PLATFORM_OFFER } from './platform-offer';
import { frontMotions } from '../../src/build/domain/front-motions';
import { buildModel } from '../../src/build/domain/build-model';
import { solveFrontTravel, type MovingFront } from '../../src/build/domain/wardrobe/front-travel';
import { frontAsItMoves } from '../../src/checks/domain/drawings/manufacturing-rules/moving-front';
import { evaluate } from '../../src/checks/domain/rules/rule-packs';
import { manufacturingPack } from '../../src/checks/domain/rules/manufacturing-pack';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import type { StudioCeiling } from '../../src/design/domain/studio/studio';
import { pieceBoards } from '../../src/furniture/domain/boards/piece-boards';
import { frontOf } from '../../src/furniture/domain/boards/board-measures';
import { piecefronts } from '../../src/furniture/domain/drawings/fronts';
import { cabinetDoorLeaves } from '../../src/furniture/domain/wardrobe/door-layout';
import { doorTop } from '../../src/furniture/domain/wardrobe/door-leaf';
import { drawingInputOf } from '../../src/layout/application/scene-input';
import { inTheWay } from '../../src/layout/domain/drawings/obstacles';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { ceilingTop } from '../../src/layout/domain/studio/studio-fit';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { createDesignSpecCodec } from '../../src/spec/infrastructure/serialization/design-spec-codec';

/** A door is a hard board and a ceiling is another: a door that opens never goes through what is over it. The 3D view, Make
 * and Design check move it against one list of what stands in the room (obstacles.ts inTheWay), its ceiling with it. */
const { projectToScene } = createEditorMapper({ studioCtx: S }), { parseDesignSpec } = createDesignSpecCodec({ studioCtx: S });
const RISING = [{ t: 0, y: 90 }, { t: 220, y: 260 }], EVEN = [1, 1, 1, 1, 1, 1];

function sceneOf(spec: object): EditorScene {
  const built = buildFromSpec(parseDesignSpec({ specVersion: 1, ...spec }), 'p', { offer: PLATFORM_OFFER });
  assert.ok(built.ok, JSON.stringify(!built.ok && built.problems));
  return projectToScene(built.project)!;
}
const ceiling = (scene: EditorScene, over: Partial<StudioCeiling>) => {
  const studio = scene.studio!;
  scene.studio = { ...studio, ceilings: [{ id: 'k1', wall: studio.walls[0]!.id, run: 'along', depth: 200, profile: RISING, ...over } as StudioCeiling] };
};
/** A 3 m wardrobe of `n` even bays with hinged doors, cut to a ceiling that lies on it. */
function underSlope(n: number, profile: StudioCeiling['profile'] = RISING, own: object = {}): EditorScene {
  const scene = sceneOf({ room: { width: 420, depth: 350 }, wardrobes: [{ against: 1, width: 300, from: 0, doors: 'hinged' }] }), w = scene.wardrobes[0]!;
  ceiling(scene, { profile });
  Object.assign(w.state, { n, wt: EVEN, secs: EVEN.map(() => []), dividers: [] }, own);
  const fit = ceilingTop(scene.studio!, { x: w.x, z: w.z, angle: w.angle, y: 0, w: w.state.w, d: w.state.d });
  assert.ok(fit && 'shape' in fit && fit.shape);
  Object.assign(w.state, { shape: fit.shape, h: Math.max(...fit.shape.top.map(p => p.y)) });
  return scene;
}
const leavesOf = (scene: EditorScene) => cabinetDoorLeaves(S, scene.wardrobes[0]!.state).filter(l => l.of > 0);

/** How far each front of the first piece opens in its room, alone, as a share of its way: by its name on the piece. */
function opened(scene: EditorScene): Record<string, number> {
  const input = drawingInputOf(scene), pieces = placePieces(S, input), p = pieces[0]!, boards = pieceBoards(S, p, pieces), motions = frontMotions(S, p, pieces, boards), { fronts } = piecefronts(S, p.design);
  const room = inTheWay(S, 'front', input.studio, pieces);
  return Object.fromEntries(boards.flatMap((b, i) => {
    const front = motions[i] && frontOf(fronts, b);
    return front ? [[front.leaf, solveFrontTravel([frontAsItMoves(S, p, front, b, motions[i]!)], [], room, [1])(1)[0]!]] : [];
  }));
}
const overhead = (scene: EditorScene) => evaluate(S, buildModel(S, drawingInputOf(scene)), [manufacturingPack]).findings.filter(f => /then meets the (ceiling|pillar)/.test(f.title));

test('nobody chose a side: every door under a slope hangs on its high side and opens all the way', () => {
  for (const [profile, side] of [[RISING, 'right'], [[{ t: 0, y: 260 }, { t: 200, y: 260 }, { t: 420, y: 90 }], 'left']] as const) {
    const scene = underSlope(6, profile), sloped = leavesOf(scene).filter(l => { const top = doorTop(S, scene.wardrobes[0]!.state, l.x0, l.x1); return Math.abs(top[0]!.y - top.at(-1)!.y) > 1; });
    assert.ok(sloped.length > 2, `${sloped.length} doors under the slope`);
    assert.deepEqual([...new Set(sloped.map(l => l.hinge))], [side]);
    const least = Math.min(...sloped.map(l => opened(scene)[`${l.bay}.${l.row}.${l.leaf}`]!));
    assert.ok(least > .85, `the least one opens ${least} of its way`);
    assert.deepEqual(overhead(scene).map(f => f.title), []);
  }
});

test('the wall beside a door is all that may stop it: away from the walls each opens to its end', () => {
  const scene = underSlope(6), open = opened(scene);
  for (const l of leavesOf(scene).filter(q => q.bay > 0 && q.bay < 5)) assert.ok(open[`${l.bay}.${l.row}.${l.leaf}`]! > .999, `${l.bay}: ${open[`${l.bay}.${l.row}.${l.leaf}`]}`);
});

test('hung on its low side by hand a door stops at the ceiling, and never goes through it', () => {
  const scene = underSlope(6, RISING, { fronts: { leaves: { '2.0.0': { hinge: 'left' } } } });
  assert.equal(leavesOf(scene).find(l => l.bay === 2)!.hinge, 'left', 'the side somebody chose stays');
  const share = opened(scene)['2.0.0']!;
  assert.ok(share > .02 && share < .4, `it opens ${share} of its way`);
});

test('Design check says it, and one tap or an agent\'s action hangs it on the side it opens on', () => {
  const scene = underSlope(6, RISING, { fronts: { leaves: { '2.0.0': { hinge: 'left' } } } }), [found, ...more] = overhead(scene);
  assert.deepEqual(more, []);
  assert.match(found!.title, /^W1 door opens \d+° of 110°, then meets the ceiling$/);
  assert.equal(found!.severity, 'warning');
  assert.equal(found!.fixes[0]!.label, 'Hang it on the right');
  const byTap = tap(scene, found!.fixes[0]!.action), byAgent = asAgent(scene, found!.fixes[0]!.action);
  assert.deepEqual([byTap.done, byTap.undo], [true, 1]);
  assert.deepEqual(byAgent.problems, []);
  for (const after of [byTap.scene, byAgent.scene!]) {
    assert.equal(leavesOf(after).find(l => l.bay === 2)!.hinge, 'right');
    assert.deepEqual(overhead(after), []);
  }
});

test('a pair under a slope has a leaf with no side to open on: the bay is split instead', () => {
  const scene = underSlope(3), found = overhead(scene);
  assert.ok(leavesOf(scene).every(l => l.of === 2));
  assert.ok(found.length > 0);
  const fix = found[0]!.fixes[0]!;
  assert.equal(fix.label, 'Split the bay');
  const after = tap(scene, fix.action);
  assert.ok(after.done);
  assert.ok(overhead(after.scene).length < found.length);
});

test('a door meets a beam and a pillar in front of it, and a flap the ceiling over it', () => {
  const beam = sceneOf({ room: { width: 420, depth: 350 }, wardrobes: [{ against: 1, width: 200, height: 240, from: 0, doors: 'hinged' }] });
  const drop = (y: number) => ceiling(beam, { run: 'across', depth: 120, profile: [{ t: 0, y: 260 }, { t: 80, y: 260 }, { t: 80, y }, { t: 120, y }] });
  drop(200);
  assert.match(overhead(beam)[0]!.title, /door opens \d+° of \d+°, then meets the ceiling$/);
  drop(245);
  assert.deepEqual(overhead(beam), [], 'the doors go under a beam that hangs higher than they are');
  drop(0);
  assert.match(overhead(beam)[0]!.title, /then meets the pillar or boxing$/);

  const flap = sceneOf({ room: { width: 300, depth: 300 }, kitchen: [{ unit: 'lift', against: 1, from: 60 }] }), cabinet = flap.wardrobes[0]!;
  cabinet.y = 150;
  assert.deepEqual(overhead(flap), []);
  cabinet.y = 260 - cabinet.state.h - 5;
  assert.match(overhead(flap)[0]!.title, /^K1 flap opens \d+° of 105°, then meets the ceiling$/);
});

test('a slope lowers the doors under it and nothing else: a level stretch, a level top and a stepped one stay', () => {
  const top = (state: EditorScene['wardrobes'][number]['state'], x0: number, x1: number) => doorTop(S, state, x0, x1).map(p => Math.round(p.y * 100) / 100);
  const scene = underSlope(6), { state } = scene.wardrobes[0]!, level = { ...state, shape: undefined } as typeof state;
  const steps = { ...state, shape: { ...state.shape!, top: [{ x: 0, y: 200 }, { x: 150, y: 200 }, { x: 150, y: 240 }, { x: 300, y: 240 }] }, h: 240 } as typeof state;
  assert.deepEqual(top(level, 260, 290), [state.h - .2, state.h - .2], 'a level top');
  assert.deepEqual(top(steps, 10, 40), [199.8, 199.8], 'a step beside it');
  assert.deepEqual(top(state, 260, 290), [259.8, 259.8].map(y => Math.round((y - 260 + state.h) * 100) / 100), 'where the slope has levelled out');
  // At 170 over 220 a corner that comes 2.9 cm over needs 2.2 cm more.
  const [a, b] = state.shape!.top as [{ x: number; y: number }, { x: number; y: number }], gap = a.y + (50 - a.x) * (b.y - a.y) / (b.x - a.x) - top(state, 50, 90)[0]!;
  assert.ok(gap > 2 && gap < 3, `${gap} cm under the piece's own top`);
});

/** A board 60 wide and 200 high, hinged at its left or right edge, and a ceiling that rises to the right by `slope`. */
function leafUnder(hinge: 'left' | 'right', slope: number, drop: number) {
  const outline = [{ x: 0, y: 0 }, { x: 60, y: 0 }, { x: 60, y: 200 + 60 * slope }, { x: 0, y: 200 }];
  const front: MovingFront = { boxes: [{ x0: 0, x1: 60, y0: 0, y1: 200 + 60 * slope, z0: 0, z1: 1.8, outline }], owner: 1, pose: { x: 0, y: 0, z: 0, angle: 0 },
    motion: { kind: 'swing', dir: hinge === 'left' ? 1 : -1, angle: Math.PI / 2, pivot: [hinge === 'left' ? 0 : 60, 1.8] } };
  const at = (x: number) => 200 + drop + x * slope, corners = [[-100, -100], [200, -100], [200, 200], [-100, 200]] as const, bottoms = corners.map(([x]) => at(x));
  const over = { of: { family: 'ceiling', id: 'c' }, name: 'ceiling', group: 'c', owners: [], points: corners.map(([x, z]) => ({ x: x * 10, y: -z * 10 })), bottom: Math.min(...bottoms), top: Infinity, bottoms } as const;
  return solveFrontTravel([front], [], [over], [1])(1)[0]!;
}

test('the solver goes by the slope of what is over a front, not by its lowest point', () => {
  assert.equal(leafUnder('right', .5, 3), 1, 'away from the slope');
  const share = leafUnder('left', .5, 3), degrees = share * 90;
  // Its far top corner stands 230 high and the ceiling 3 cm over it; turned by a it is 60 cos a along: 203 + 30 cos a = 230.
  assert.ok(Math.abs(degrees - Math.acos(.9) * 180 / Math.PI) < 2, `${degrees}°`);
  assert.equal(leafUnder('left', 0, .3), 1, 'under a level ceiling');
});
