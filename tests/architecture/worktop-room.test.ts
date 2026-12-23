import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyFix, type FixPorts } from '../../src/checks/application/engine-fixes';
import { drawingInputOf as input } from '../../src/layout/application/scene-input';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import { createWorktopSettling } from '../../src/layout/application/projects/worktop-settling';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { createSpecOffer } from '../../src/spec/application/spec-offer';
import { fixAsActions } from '../../src/spec/application/fix-actions';
import { createDesignSpecCodec } from '../../src/spec/infrastructure/serialization/design-spec-codec';
import { changeSpec, type AgentAction } from '../../src/assistants/app/agent-apply';
import { buildModel } from '../../src/checks/domain/build-model';
import { evaluate } from '../../src/checks/domain/rules/rule-packs';
import { holdsHood } from '../../src/design/domain/kitchen/hob-kinds';
import { hobUnder, hobsOf } from '../../src/layout/domain/kitchen/hood-over-hob';
import { worktopsOf } from '../../src/layout/domain/kitchen/on-worktop';
import { BESIDE_HOB, worktopBeside } from '../../src/layout/domain/kitchen/worktop-room';
import { PLATFORM_STUDIO as studioCtx } from '../helpers/platform-catalog';

/**
 * The room to work in round a hob, an oven and an open dishwasher: Design check says where there is too little, and moves
 * the hob along its worktop where that helps.
 */
const offer = createSpecOffer(studioCtx), { projectToScene } = createEditorMapper({ studioCtx }), { parseDesignSpec } = createDesignSpecCodec({ studioCtx });
const ROOM = { width: 500, depth: 400, height: 260 };
type Unit = Readonly<Record<string, unknown>>;
/** A row on one wall, each unit after the one before it from `from` on. */
const row = (units: readonly (readonly [string, number])[], from = 0, against = 1): Unit[] => { let at = from; return units.map(([unit, width]) => { const one = { unit, against, from: at, width }; at += width; return one; }); };
function kitchen(units: readonly Unit[], room: object = ROOM): EditorScene {
  const built = buildFromSpec(parseDesignSpec({ specVersion: 1, room, kitchen: units }), 'test', { offer });
  if (built.ok === false) assert.fail(JSON.stringify(built.problems));
  return projectToScene(built.project)!;
}
const said = (scene: EditorScene, rule: string) => evaluate(studioCtx, buildModel(studioCtx, input(scene))).findings.filter(f => f.id.startsWith('practice:' + rule + ':'));
const fixOf = (finding: ReturnType<typeof said>[number]) => finding.fixes.find(fix => fix.action.kind !== 'select-piece');
const hobOf = (scene: EditorScene) => scene.wardrobes.find(p => p.state.unit === 'hob-top')!;
const sides = (scene: EditorScene) => { const at = worktopBeside(worktopsOf(studioCtx, scene.wardrobes), scene.wardrobes, hobOf(scene))!; return [at.left, at.right].map(side => Math.round(side.has * 10) / 10); };
/** The fix as the panel's button takes it, then settled as every edit is; and how many undo steps it was. */
function tap(source: EditorScene, finding: ReturnType<typeof said>[number]) {
  const scene = structuredClone(source), before = structuredClone(source), select = (id: number) => { scene.activeWardrobe = id; };
  let steps = 0;
  const commands = createSceneCommands(() => scene, { studioCtx, checkpoint: () => { steps++; }, report: message => assert.fail(message) });
  assert.equal(applyFix(fixOf(finding)!.action, { scene: () => scene, select, movePieces: commands.movePieces } as unknown as FixPorts), true);
  createWorktopSettling({ studioCtx }).settleOnWorktops(before, scene);
  return { scene, steps };
}
const hoodIsOver = (scene: EditorScene) => {
  const over = hobUnder(hobsOf(studioCtx, scene.wardrobes, worktopsOf(studioCtx, scene.wardrobes)), scene.wardrobes.find(p => holdsHood(p.state))!);
  assert.ok(over && Math.abs(over.off) < .1, 'the hood hangs over the middle of the hob');
};
const beforeTall = [...row([['base', 60], ['base', 80], ['base', 60], ['tall', 60]]), { unit: 'hob-top', against: 1, from: 137 }, { unit: 'hood', against: 1, from: 137 }];

test('a hob right beside a tall cabinet is a warning, and one tap moves it to where it has 30 cm on both sides, its hood with it', () => {
  const scene = kitchen(beforeTall), [finding, ...more] = said(scene, 'beside-hob');
  assert.deepEqual([more.length, finding!.severity, finding!.measured, finding!.limit], [0, 'warning', { value: 30, unit: 'mm' }, { value: BESIDE_HOB * 10, unit: 'mm' }]);
  assert.match(finding!.title, /to its right, then a tall cabinet: heat and grease/);
  assert.equal(fixOf(finding!)!.label, 'Move the hob along');
  const { scene: moved, steps } = tap(scene, finding!);
  assert.equal(steps, 1);
  assert.deepEqual([said(moved, 'beside-hob'), sides(moved)], [[], [70, 70]], 'over the middle of the 80 cm cabinet');
  hoodIsOver(moved);
});

test('an agent moves it with the actions the finding gives, and its hood goes along', () => {
  const scene = kitchen(beforeTall), [finding] = said(scene, 'beside-hob'), { action } = fixOf(finding!)!, numberOf = (id: number) => scene.wardrobes.findIndex(p => p.id === id) + 1;
  const change = changeSpec(fixAsActions(action, numberOf(action.piece), numberOf) as readonly AgentAction[]);
  if ('problems' in change) return assert.fail(JSON.stringify(change.problems));
  const built = buildFromSpec(parseDesignSpec(change.spec), 'agent', { offer, onto: scene });
  if (built.ok === false) return assert.fail(JSON.stringify(built.problems));
  const moved = projectToScene(built.project)!;
  assert.deepEqual([said(moved, 'beside-hob'), sides(moved)], [[], [70, 70]]);
  hoodIsOver(moved);
});

test('at the open end of the worktop it is advice, and the hob moves over the next cabinet', () => {
  const scene = kitchen([...row([['base', 60], ['base', 60], ['base', 60]]), { unit: 'hob-top', against: 1, from: 117 }]), [finding] = said(scene, 'beside-hob');
  assert.deepEqual([finding!.severity, finding!.measured!.value], ['advice', 30]);
  assert.deepEqual(sides(tap(scene, finding!).scene), [60, 60]);
});

test('a worktop too short for it: no button, and what would help is said', () => {
  const [finding] = said(kitchen([...row([['base', 60], ['base', 50]]), { unit: 'hob-top', against: 1, from: 10 }]), 'beside-hob');
  assert.equal(fixOf(finding!), undefined);
  assert.match(finding!.why, /10 cm wider/);
});

test('it is not moved over a dishwasher, under a wall cabinet or nearer to the sink than it should be: no button then', () => {
  const none = (units: readonly Unit[]) => { const [finding] = said(kitchen(units), 'beside-hob'); assert.ok(finding); assert.equal(fixOf(finding), undefined); };
  none([...row([['base', 60], ['dishwasher', 60], ['base', 60]]), { unit: 'hob-top', against: 1, from: 117 }].map(u => u.from === 0 ? { ...u, unit: 'dishwasher' } : u));
  none([...row([['base', 60], ['base', 60], ['base', 60]]), { unit: 'hob-top', against: 1, from: 117 }, { unit: 'hood', against: 1, from: 120 }, { unit: 'upper', against: 1, from: 60, width: 60 }, { unit: 'upper', against: 1, from: 0, width: 60 }]);
  none([...row([['base', 80], ['base', 60], ['base', 60]]), { unit: 'sink-top', against: 1, from: 5, width: 60 }, { unit: 'hob-top', against: 1, from: 137 }]);
});

test('a sink close to the hob is said once, by the rule for the two of them', () => {
  const scene = kitchen([...row([['base', 80], ['base', 60], ['base', 60]]), { unit: 'sink-top', against: 1, from: 5, width: 60 }, { unit: 'hob-top', against: 1, from: 80 }]);
  assert.deepEqual([said(scene, 'worktop').length, said(scene, 'beside-hob').length], [1, 0]);
});

test('the worktop that goes on round the corner is worktop beside the hob; a tall cabinet round the corner is not', () => {
  // The row on wall 1 runs into the corner at its left end; the one on wall 4 stands in front of it there, or ends it.
  const side = (last: string) => kitchen([...row([['base', 60], ['base', 60], ['base', 60]], 63), { unit: 'hob-top', against: 1, from: 66 }, { unit: last, against: 4, from: 340, width: 60 }]);
  assert.ok(sides(side('base'))[0]! >= 30, JSON.stringify(sides(side('base'))));
  assert.deepEqual(said(side('base'), 'beside-hob'), []);
  assert.equal(said(side('tall'), 'beside-hob')[0]?.severity, 'warning');
});

test('an oven has free worktop beside it, over it or across from it to put a hot tray on; one with none is told', () => {
  const told = (units: readonly Unit[]) => said(kitchen(units), 'landing').map(f => f.measured!.value);
  assert.deepEqual(told([{ unit: 'oven-tower', against: 1, from: 440 }]), [0], 'alone at the end of a wall');
  assert.deepEqual(told([...row([['base', 40], ['oven-tower', 60]])]), [], 'a cabinet beside it');
  assert.deepEqual(told([...row([['base', 30], ['oven-tower', 60]])]), [300]);
  assert.deepEqual(told([{ unit: 'oven-tower', against: 1, from: 100 }, { unit: 'base', place: { x: -120, z: 190, turn: 180 }, width: 60 }]), [], 'one right across from it');
  assert.deepEqual(told([{ unit: 'oven-under', against: 1, from: 0 }]), [], 'the worktop over it');
  assert.deepEqual(told([...row([['oven-under', 60], ['base', 60]]), { unit: 'hob-top', against: 1, from: 3 }]), [], 'over it a hob, beside that the worktop');
  assert.deepEqual(told([...row([['tall', 60], ['oven-under', 60], ['base', 30], ['tall', 60]]), { unit: 'hob-top', against: 1, from: 63 }]).length, 1, 'a hob over it and nothing beside');
  assert.deepEqual(told([{ unit: 'microwave', against: 1, from: 0 }, { unit: 'base', against: 1, from: 0 }]), [], 'the worktop under a microwave on the wall');
});

test('beside an open dishwasher on the sink\'s side there is room to stand: a corner or a wall too near is told', () => {
  const told = (units: readonly Unit[], room: object = ROOM) => said(kitchen(units, room), 'dishwasher-open').map(f => f.measured!.value);
  // Wall 4's row fills the corner; wall 1's starts beside it.
  const side = row([['base', 80], ['base', 120]], 200, 4);
  const roundCorner = { unit: 'sink-top', against: 4, from: 283, width: 60 };
  const near = told([...row([['dishwasher', 60], ['base', 60]], 63), ...side, roundCorner]);
  assert.equal(near.length, 1); assert.ok(near[0]! < 100, String(near));
  assert.deepEqual(told([...row([['base', 60], ['dishwasher', 60]], 63), ...side, roundCorner]), [], 'a cabinet between');
  assert.deepEqual(told([...row([['dishwasher', 60], ['base', 80]], 63), ...side, { unit: 'sink-top', against: 1, from: 130, width: 60 }]), [], 'the sink on its other side');
  assert.deepEqual(told([...row([['dishwasher', 60], ['base', 46]], 394), { unit: 'sink-top', against: 1, from: 457, width: 40 }]).length, 1, 'a wall at the sink\'s other side');
});

test('a hob right against a tall cabinet is said once, with what the thin strip of board does, and its one tap clears it', () => {
  const scene = kitchen([...row([['base', 60], ['base', 80], ['base', 60], ['tall', 60]]), { unit: 'hob-top', against: 1, from: 137 }]);
  hobOf(scene).x += 3;
  const all = () => evaluate(studioCtx, buildModel(studioCtx, input(scene))).findings.filter(f => f.piece === hobOf(scene).id && f.pack !== 'clearance' && !f.title.includes('hood'));
  const [finding, ...more] = all();
  assert.deepEqual([more.map(f => f.id), finding!.id.split(':').slice(0, 2), finding!.severity], [[], ['practice', 'beside-hob'], 'warning']);
  assert.match(finding!.why, /thin strip of board that breaks/);
  assert.deepEqual(sides(tap(scene, finding!).scene).map(has => has >= BESIDE_HOB), [true, true]);
});
