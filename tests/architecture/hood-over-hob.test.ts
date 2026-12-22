import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import type { EditorCabinet, EditorScene } from '../../src/application/projects/editor-scene';
import { startingScene } from '../../src/application/projects/editor-mapper';
import { applyFix, type FixPorts } from '../../src/application/engine/engine-fixes';
import { drawingInputOf as input } from '../../src/application/engine/scene-input';
import { fixAsActions } from '../../src/application/spec/fix-actions';
import { buildFromSpec, createSpecOffer } from '../../src/application/spec/build-from-spec';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { studioContext } from '../../src/domain/catalog/studio-context';
import { buildModel } from '../../src/domain/engine/build-model';
import { evaluate } from '../../src/domain/engine/rules/rule-packs';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';
import { createDesignSpecCodec } from '../../src/infrastructure/serialization/design-spec-codec';
import { createEditorMapper } from '../../src/application/projects/editor-mapper';
import { createEditorModel } from '../../src/application/projects/editor-model.js';
import { hobKindOf, withHobKind, type HobKind } from '../../src/domain/kitchen/hob-kinds';
import { hobUnder, hobsOf, leastHoodGap } from '../../src/domain/kitchen/hood-over-hob';
import { worktopsOf } from '../../src/domain/kitchen/on-worktop';
import { rectangleStudio } from '../../src/domain/studio/studio-templates';
import { createWorktopSettling } from '../../src/application/projects/worktop-settling';
import { createHoodOffer } from '../../src/presentation/editor/hood-offer';
import { createNextSteps } from '../../src/presentation/editor/next-steps';
import { createReportingHistory } from '../../src/presentation/editor/reporting-history';
import { setSizes } from '../../src/application/spec/build-spec-sets';
import { practiceFindings } from '../../src/domain/practice/practice-rules';
import { outlineRoom } from '../../src/domain/practice/read-room';
import { FURNITURE_SETS } from '../../src/domain/sets/furniture-sets';
import type { FurnitureSet, SetPiece } from '../../src/domain/sets/furniture-set';
import { layoutSet } from '../../src/domain/sets/set-layout';
import { completeProfile } from '../helpers/complete-profile';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';

/**
 * A cooker hood belongs over a hob: a new one is hung there, at the least distance for the kind of hob or higher, it goes
 * along with the hob, and Design check names one that hangs anywhere else.
 */
const studioCtx = PLATFORM_STUDIO;

function kitchen(keys: readonly string[] = [], { room = false, tall }: { readonly room?: boolean; readonly tall?: number } = {}) {
  const scene: EditorScene = { ...startingScene(), wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 }, said: string[] = [];
  if (room) scene.studio = rectangleStudio(500, 400); else delete scene.studio;
  if (tall !== undefined) scene.personHeight = tall;
  let steps = 0;
  const commands = createSceneCommands(() => scene, { studioCtx, checkpoint: () => { steps++; }, report: message => { said.push(message); } });
  const add = (key: string, beside = true) => commands.addKitchenUnit(key, { beside })!;
  const units = keys.map((key, k) => add(key, k > 0));
  return { scene, commands, said, add, units, steps: () => steps };
}
type Kitchen = Pick<ReturnType<typeof kitchen>, 'scene'>;
const hobs = ({ scene }: Kitchen) => hobsOf(studioCtx, scene.wardrobes, worktopsOf(studioCtx, scene.wardrobes));
const over = (k: Kitchen, hood: EditorCabinet) => hobUnder(hobs(k), hood);
const near = (a: number, b: number, message?: string) => assert.ok(Math.abs(a - b) < .02, `${message ?? ''} ${a} is not ${b}`);
const setKind = (hob: EditorCabinet, kind: HobKind) => { hob.state = withHobKind(hob.state, kind); };

test('a hob is induction until it is set: the kind it starts as leaves nothing saved', () => {
  const k = kitchen(['base', 'hob-top']), hob = k.units[1]!;
  assert.equal(hobKindOf(hob.state).key, 'induction');
  assert.ok(!Object.hasOwn(hob.state, 'hobKind'));
  assert.equal(withHobKind(hob.state, 'gas').hobKind, 'gas');
  assert.ok(!Object.hasOwn(withHobKind(withHobKind(hob.state, 'gas'), 'induction'), 'hobKind'));
  assert.ok(!Object.hasOwn(withHobKind(k.units[0]!.state, 'gas'), 'hobKind'), 'only what has a hob has a kind of one');
  assert.deepEqual((['induction', 'ceramic', 'gas'] as const).map(kind => leastHoodGap(studioCtx, kind)), [50, 55, 65]);
});

test('a business that starts with gas: a new hob is gas, and nothing without a hob has a kind of one', () => {
  const result = resolveCatalog(completeProfile({ collections: { 'hob-kinds': { defaults: { starting: { kitchen: 'gas' } } } } }), { business: 'test-shop' });
  assert.ok(result.ok, JSON.stringify(result));
  const scene: EditorScene = { ...startingScene(), wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  delete scene.studio;
  const commands = createSceneCommands(() => scene, { studioCtx: studioContext(result.catalog), checkpoint: () => {} });
  const [base, , hob] = ['base', 'base', 'hob-top'].map((key, k) => commands.addKitchenUnit(key, { beside: k > 0 })!) as [EditorCabinet, EditorCabinet, EditorCabinet];
  assert.equal(hobKindOf(hob.state).key, 'gas');
  assert.ok(!Object.hasOwn(base.state, 'hobKind'));
});

for (const beside of [true, false]) test(`a new hood goes over the hob, centred, as high as wall cabinets hang (${beside ? 'a cabinet\'s own Add' : 'Add furniture'})`, () => {
  const k = kitchen(['base', 'base', 'hob-top', 'base'], { room: true }), before = k.steps();
  const hood = k.add('hood', beside), at = over(k, hood)!;
  near(at.off, 0); near(at.gap, 52);
  assert.equal(hood.state.w, k.units[2]!.state.w);
  assert.equal(k.steps(), before + 1, 'one undo step');
  assert.deepEqual(k.said, []);
});

test('it is as wide as the hob, or the next size up a hood is made in', () => {
  for (const [hob, hood] of [[60, 60], [80, 80], [58, 60], [30, 50], [120, 90]] as const) {
    const k = kitchen(['base', 'base', 'base']);
    k.scene.activeWardrobe = k.units[1]!.id;
    const top = k.add('hob-top');
    Object.assign(top.state, { w: hob });
    assert.equal(k.add('hood').state.w, hood, `over a hob of ${hob} cm`);
  }
});

test('over gas it is higher, and over a worktop of 74 or 104 cm as far over it as over any', () => {
  const k = kitchen(['base', 'base', 'hob-top']);
  setKind(k.units[2]!, 'gas');
  near(over(k, k.add('hood'))!.gap, 65);
  for (const tall of [140, 195]) {
    const other = kitchen(['base', 'base', 'hob-top'], { tall }), hob = other.units[2]!, hood = other.add('hood');
    near(hood.y - hob.y, 52, `worktop at ${hob.y}`);
  }
});

test('it lines up with the wall cabinets beside it where they hang higher, and not where they hang too low for the hob', () => {
  const k = kitchen(['base', 'base', 'base', 'hob-top']), hob = k.units[3]!, wall = k.add('upper');
  Object.assign(wall, { x: hob.x + 60, y: 150 });
  near(k.add('hood').y, 150);
  const gas = kitchen(['base', 'base', 'base', 'hob-top']), low = gas.add('upper');
  Object.assign(low, { x: gas.units[3]!.x + 60 });
  setKind(gas.units[3]!, 'gas');
  near(gas.add('hood').y, 90 + 65);
});

test('a wall cabinet over the hob: the hood hangs beside it while it still covers the hob, and is refused where it cannot', () => {
  const k = kitchen(['base', 'base', 'base', 'hob-top']), hob = k.units[3]!, wall = k.add('upper');
  Object.assign(wall, { x: hob.x - wall.state.w / 2 - 20 });
  const hood = k.add('hood'), at = over(k, hood)!;
  near(at.off, 10);
  assert.match(k.said.at(-1)!, new RegExp(wall.name));
  const full = kitchen(['base', 'base', 'base', 'hob-top']), above = full.add('upper'), count = full.scene.wardrobes.length;
  Object.assign(above, { x: full.units[3]!.x });
  assert.equal(full.add('hood'), null);
  assert.match(full.said.at(-1)!, new RegExp(above.name));
  assert.equal(full.scene.wardrobes.length, count);
});

test('a hob that has its hood, or none at all: a new hood hangs where any wall cabinet would', () => {
  const none = kitchen(['base', 'base']), alone = none.add('hood');
  near(alone.y, 142);
  const k = kitchen(['base', 'base', 'base', 'hob-top', 'hood']), second = k.add('hood');
  assert.equal(over(k, second), null);
  assert.ok(second);
});

/** The kitchen with the editor's own history over it: what every edit passes is there. */
function editor(keys: readonly string[], options: Parameters<typeof kitchen>[1] = {}) {
  const model = createEditorModel(studioCtx, kitchen(keys, options).scene), said: string[] = [];
  const { history } = createReportingHistory(studioCtx, model, undefined, undefined, words => { said.push(...words); });
  const commands = createSceneCommands(() => model.scene, { studioCtx, checkpoint: () => history.checkpoint(model.snapshot()), discardCheckpoint: history.discardCheckpoint });
  const units = () => model.scene.wardrobes as EditorCabinet[], piece = (unit: string) => [...units()].reverse().find(one => one.state.unit === unit)!;
  const hood = () => units().find(one => one.state.secs.flat().some(item => item.k === 'hood'))!;
  return { scene: model.scene, model, history, commands, said, units, piece, hood, off: () => hobUnder(hobsOf(studioCtx, units(), worktopsOf(studioCtx, units())), hood()),
    settled: () => new Promise<void>(done => { setImmediate(done); }) };
}
const RUN = ['base', 'base', 'base', 'hob-top', 'hood'];

test('the hood goes along when the hob is moved along the worktop, in the same undo step', async () => {
  const e = editor(RUN, { room: true }), at = e.hood().x, hob = e.piece('hob-top');
  e.commands.commitCabinetMove(hob, { x: hob.x - 40, z: hob.z, angle: hob.angle });
  await e.settled();
  near(e.hood().x, at - 40); near(e.off()!.off, 0); near(e.off()!.gap, 52);
  assert.deepEqual(e.said, []);
  e.history.undo();
  near(e.hood().x, at); near(e.off()!.off, 0);
});

test('it is carried with the cabinet under the hob, and raised with its worktop', async () => {
  const e = editor(['base', 'hob-top', 'hood']), base = e.piece('base');
  e.commands.commitCabinetMove(base, { x: base.x + 120, z: base.z + 30, angle: 0 });
  await e.settled();
  near(e.off()!.off, 0); near(e.hood().x, e.piece('hob-top').x);
  const y = e.hood().y;
  e.commands.setCabinetSize('h', e.piece('base').state.h + 6, true, e.piece('base'));
  await e.settled();
  near(e.hood().y, y + 6); near(e.off()!.gap, 52);
  e.history.undo();
  near(e.hood().y, y);
});

test('off its middle, it keeps its distance; moved by hand it is left there, and follows again once it is over the hob', async () => {
  const e = editor(RUN), hood = e.hood(), hob = () => e.piece('hob-top');
  e.commands.commitCabinetMove(hood, { x: hood.x + 12, z: hood.z, angle: 0 });
  await e.settled();
  near(e.off()!.off, 12);
  e.commands.commitCabinetMove(hob(), { x: hob().x - 20, z: hob().z, angle: 0 });
  await e.settled();
  near(e.off()!.off, 12);
  e.commands.commitCabinetMove(e.hood(), { x: hob().x + 150, z: e.hood().z, angle: 0 });
  await e.settled();
  const away = e.hood().x;
  e.commands.commitCabinetMove(hob(), { x: hob().x + 10, z: hob().z, angle: 0 });
  await e.settled();
  near(e.hood().x, away, 'over no hob, it stays');
  e.commands.commitCabinetMove(e.hood(), { x: hob().x, z: e.hood().z, angle: 0 });
  await e.settled();
  e.commands.commitCabinetMove(hob(), { x: hob().x - 15, z: hob().z, angle: 0 });
  await e.settled();
  near(e.off()!.off, 0);
});

test('with a wall cabinet in its way it stays where it was', async () => {
  const e = editor(RUN), hood = e.hood(), hob = e.piece('hob-top'), stood = hood.x;
  const wall = e.commands.addKitchenUnit('upper', { beside: true })!;
  Object.assign(wall, { x: hood.x - (hood.state.w + wall.state.w) / 2, z: hood.z - (hood.state.d - wall.state.d) / 2 });
  await e.settled();
  e.commands.commitCabinetMove(hob, { x: hob.x - 40, z: hob.z, angle: hob.angle });
  await e.settled();
  near(e.hood().x, stood);
  assert.ok(Math.abs(e.piece('hob-top').x - (hob.x)) < .01);
});

test('while the hob or its cabinet is dragged the hood is where it will be left', () => {
  const k = kitchen(['base', 'base', 'hob-top', 'hood'], { room: true }), [, , hob, hood] = k.units as [EditorCabinet, EditorCabinet, EditorCabinet, EditorCabinet];
  const { riding } = createWorktopSettling({ studioCtx }), find = (id: number, to: EditorCabinet) => riding(k.scene, id)(to).find(one => one.id === hood.id)!.pose;
  near(find(hob.id, { ...hob, x: hob.x - 25 }).x, hood.x - 25);
  const under = k.units.find(unit => unit.state.unit === 'base' && Math.abs(unit.x - hob.x) < 10)!;
  near(find(under.id, { ...under, x: under.x + 70 }).x, hood.x + 70);
  near(find(under.id, { ...under, z: under.z + 60 }).z, hood.z + 60, 'in the middle of the room, as an island');
  const back = Math.min(...k.units.map(unit => unit.z - unit.state.d / 2));
  for (const unit of k.units) unit.z -= back;
  near(find(under.id, { ...under, x: under.x + 70 }).x, hood.x + 70);
  near(find(under.id, { ...under, z: under.z + 150 }).z, hood.z, 'off the wall it hangs on it does not go');
});

/** What Design check says of the hoods, and one of its fixes applied as the panel applies it. */
const found = (k: Kitchen) => evaluate(studioCtx, buildModel(studioCtx, input(k.scene))).findings.filter(f => f.id.startsWith('clearance:hood'));
const said = (k: Kitchen) => found(k).map(f => [f.severity, f.title, f.fixes[0]!.label]);
function fix(k: ReturnType<typeof kitchen>, n = 0) {
  return applyFix(found(k)[n]!.fixes[0]!.action, { scene: () => k.scene, select: id => { k.scene.activeWardrobe = id; }, centreOverHob: id => k.commands.centreOverHob(id),
    resize: (axis, value) => !!k.commands.setCabinetSize(axis, value, true), comfort: { hangAt: (y: number) => k.commands.setCabinetPose('y', y) } } as FixPorts);
}

test('Design check: a hood over no hob, or off its middle, is advice, and one tap centres it', () => {
  const k = kitchen(['base', 'base', 'base', 'hob-top', 'hood']), hood = k.units[4]!, x = hood.x;
  assert.deepEqual(found(k), []);
  hood.x = x + 5;
  assert.deepEqual(found(k), [], 'up to 5 cm is centred');
  hood.x = x + 8;
  assert.deepEqual(said(k), [['advice', 'K5: the hood is 8 cm off the middle of the hob', 'Centre it over the hob']]);
  const steps = k.steps();
  assert.ok(fix(k));
  near(hood.x, x);
  assert.equal(k.steps(), steps + 1);
  hood.x = x + 200;
  assert.deepEqual(said(k), [['advice', 'K5: the hood hangs over no hob', 'Centre it over the hob']], 'an old project\'s, 2 m away');
  assert.deepEqual(fixAsActions(found(k)[0]!.fixes[0]!.action, 5), [{ do: 'move', piece: 5, place: { x: Math.round(x * 10) / 10, z: hood.z, turn: 0 } }]);
  hood.y = 120;
  assert.deepEqual(fixAsActions(found(k)[0]!.fixes[0]!.action, 5), [{ do: 'move', piece: 5, place: { x: Math.round(x * 10) / 10, z: hood.z, turn: 0 }, bottom: 140 }], 'and higher in the same action, where it hangs too low');
  hood.y = 142;
  assert.ok(fix(k));
  near(hood.x, x); near(over(k, hood)!.gap, 52);
  k.commands.removeCabinet(k.units[3]!.id);
  assert.deepEqual(said(k), [['advice', 'K5: the hood hangs over no hob', 'Show']]);
});

test('one tap hangs the hood against the cabinet beside it where that is as good as the middle: no strip is left between them', () => {
  const placed = (gap: number) => {
    const k = kitchen(['tall', 'base', 'base'], { room: true }), tall = k.units[0]!, side = tall.x + tall.state.w / 2, hob = k.add('hob-top'), hood = k.add('hood');
    hob.x = side + gap + hob.state.w / 2;
    hood.x = hob.x + 27;
    const strips = () => practiceFindings(outlineRoom(studioCtx, input(k.scene))).filter(f => f.rule === 'left-over').map(f => f.says);
    return { k, hood, hob, side, strips };
  };
  const { k, hood, side, strips } = placed(3);
  assert.deepEqual(said(k).map(f => f[2]), ['Centre it over the hob']);
  const wide = hood.state.w;
  assert.ok(fix(k));
  near(hood.x - wide / 2, side, 'its side on the tall cabinet\'s');
  assert.deepEqual([found(k), strips()], [[], []]);
  const far = placed(8);
  assert.ok(fix(far.k));
  near(far.hood.x, far.hob.x, 'too far to be as good: in the middle');
});

test('Design check: too low is a warning over gas and advice over the others, and one tap raises it', () => {
  const k = kitchen(['base', 'base', 'hob-top', 'hood']), hob = k.units[2]!, hood = k.units[3]!;
  hood.y = 135;
  assert.deepEqual(found(k).map(f => [f.severity, f.measured!.value, f.limit!.value]), [['advice', 450, 500]]);
  setKind(hob, 'gas');
  assert.deepEqual(found(k).map(f => [f.severity, f.measured!.value, f.limit!.value]), [['warning', 450, 650]]);
  assert.deepEqual(fixAsActions(found(k)[0]!.fixes[0]!.action, 4), [{ do: 'hang-height', piece: 4, height: 155 }]);
  assert.ok(fix(k));
  near(hood.y, 155);
  assert.deepEqual(found(k), []);
});

test('Design check: a hood narrower than its hob is made as wide where there is room', () => {
  const k = kitchen(['base', 'base', 'base', 'hob-top', 'hood']), [, , , hob, hood] = k.units as [EditorCabinet, EditorCabinet, EditorCabinet, EditorCabinet, EditorCabinet];
  hob.state.w = 80;
  assert.deepEqual(said(k), [['advice', 'K5: the hood is 20 cm narrower than the hob', 'Make it 80 cm wide']]);
  assert.ok(fix(k));
  assert.equal(hood.state.w, 80);
  assert.deepEqual(found(k), []);
});

test('no fix is offered where the place over the hob is taken', () => {
  const k = kitchen(['base', 'base', 'base', 'hob-top', 'hood']), hob = k.units[3]!, hood = k.units[4]!;
  hood.x += 200;
  const wall = k.add('upper');
  Object.assign(wall, { x: hob.x });
  assert.deepEqual(said(k), [['advice', 'K5: the hood hangs over no hob', 'Show']]);
});

test('a hob set to gas: the hood it leaves too low is offered its new height, one tap, one step', () => {
  const k = kitchen(['base', 'base', 'hob-top', 'hood']), hob = k.units[2]!, hood = k.units[3]!, steps = k.steps();
  k.scene.activeWardrobe = hob.id;
  assert.equal(k.commands.hoodToRaise(), null);
  assert.ok(k.commands.setHobKind('gas'));
  assert.equal(k.commands.setHobKind('gas'), false, 'set already');
  assert.equal(k.steps(), steps + 1);
  near(hood.y, 142);
  assert.equal(k.commands.hoodToRaise()!.to, 155);
  k.scene.activeWardrobe = k.units.find(unit => unit !== hob && unit !== hood)!.id;
  assert.equal(k.commands.hoodToRaise(), null, 'nothing is offered on another cabinet');
  k.scene.activeWardrobe = hob.id;
  assert.ok(k.commands.raiseHood());
  near(hood.y, 155);
  assert.equal(k.steps(), steps + 2);
});

test('the offer to raise it stands over the toolbar of the hob, and goes once it is taken', () => {
  const k = kitchen(['base', 'base', 'hob-top', 'hood'], { room: true }), hob = k.units[2]!;
  const hood = createHoodOffer({ sceneCommands: k.commands, refresh: () => {} }), steps = createNextSteps({ model: k, studioCtx, hood: hood.offers });
  k.scene.activeWardrobe = hob.id;
  assert.deepEqual(steps('fixture'), []);
  k.commands.setHobKind('gas');
  const [offer, ...more] = steps('fixture');
  assert.deepEqual([offer!.step, offer!.action, more.length], ['hood-height', 'Raise the hood to 155 cm', 0]);
  offer!.run!();
  near(k.units[3]!.y, 155);
  assert.deepEqual(steps('fixture'), []);
});

test('what stands over the hood is not run into: nothing is offered where there is no room to raise it', () => {
  const k = kitchen(['base', 'base', 'hob-top', 'hood']), hood = k.units[3]!, wall = k.add('upper');
  Object.assign(wall, { x: hood.x, y: hood.y + hood.state.h });
  k.scene.activeWardrobe = k.units[2]!.id;
  k.commands.setHobKind('gas');
  assert.equal(k.commands.hoodToRaise(), null);
  assert.deepEqual(said(k), [['warning', 'K4: the hood is 52 cm over the hob', 'Show']]);
});

test('a hob\'s kind is saved and read back; a project saved before has none and opens as it was', () => {
  const k = kitchen(['base', 'hob-top']), { sceneToProject, projectToScene } = createEditorMapper({ studioCtx }), { parseProject } = createProjectCodec({ studioCtx });
  const saved = () => JSON.stringify(sceneToProject({ schemaVersion: 1, id: 'p', name: 'Kitchen', units: 'cm', wardrobes: [] }, k.scene));
  assert.ok(!saved().includes('hobKind'));
  setKind(k.units[1]!, 'gas');
  const back = projectToScene(parseProject(JSON.parse(saved())))!;
  assert.equal(hobKindOf(back.wardrobes.find(unit => unit.state.unit === 'hob-top')!.state).key, 'gas');
  assert.throws(() => parseProject(JSON.parse(saved().replace('"gas"', '"coal"'))));
});

const { parseDesignSpec } = createDesignSpecCodec({ studioCtx });
/** A spec read and built as an agent's is. */
function built(spec: object, onto?: EditorScene) {
  const result = buildFromSpec(parseDesignSpec({ specVersion: 1, ...(onto ? {} : { room: { width: 500, depth: 400 } }), ...spec }), 't', { offer: createSpecOffer(studioCtx), ...(onto ? { onto } : {}) });
  assert.ok(result.ok, JSON.stringify(result));
  const scene = createEditorMapper({ studioCtx }).projectToScene(result.project)!, hood = () => scene.wardrobes.find(one => one.state.secs.flat().some(item => item.k === 'hood'))!;
  return { scene, hood: hood(), report: result.report, at: over({ scene }, hood()) };
}
const RUN_SPEC = [{ unit: 'base', against: 1, from: 60 }, { unit: 'drawers' }, { unit: 'drawers' }, { unit: 'sink-top' }, { unit: 'hob-top' }, { unit: 'hood' }];

test('a spec\'s hood with no place goes over its hob, as high as the kind of hob needs, and the report says the kind', () => {
  const plain = built({ kitchen: RUN_SPEC });
  near(plain.at!.off, 0); near(plain.at!.gap, 52);
  assert.equal(plain.report.wardrobes[4]!.hob, 'induction');
  assert.equal(plain.report.wardrobes[0]!.hob, undefined);
  const gas = built({ kitchen: RUN_SPEC.map(u => u.unit === 'hob-top' ? { ...u, hob: 'gas' } : u) });
  near(gas.at!.gap, 65);
  assert.equal(gas.report.wardrobes[4]!.hob, 'gas');
  const wide = built({ kitchen: RUN_SPEC.map(u => u.unit === 'hood' ? { ...u, width: 80 } : u) });
  assert.equal(wide.hood.state.w, 80); near(wide.at!.off, 0);
  const own = built({ kitchen: RUN_SPEC.map(u => u.unit === 'hood' ? { ...u, against: 1, from: 300 } : u) });
  assert.equal(own.at, null, 'a place it is given is its place');
  const high = built({ kitchen: RUN_SPEC.map(u => u.unit === 'hood' ? { ...u, bottom: 160 } : u) });
  near(high.hood.y, 160); near(high.at!.off, 0);
  const refused = buildFromSpec(parseDesignSpec({ specVersion: 1, room: { width: 500, depth: 400 }, kitchen: RUN_SPEC.map(u => u.unit === 'hood' ? { ...u, width: 200 } : u) }), 't', { offer: createSpecOffer(studioCtx) });
  assert.deepEqual(!refused.ok && refused.problems.map(p => p.path), ['kitchen[5].width'], 'a width no hood has is refused, not built');
});

test('wall units listed with no place are hung round the hood, not over the hob', () => {
  const k = built({ kitchen: [{ unit: 'base', against: 1, from: 60 }, { unit: 'upper' }, { unit: 'base' }, { unit: 'upper' }, { unit: 'drawers' }, { unit: 'upper' }, { unit: 'hob-top' }, { unit: 'hood' }] });
  near(k.at!.off, 0);
  assert.deepEqual(k.scene.wardrobes.map(w => w.state.unit), ['base', 'upper', 'base', 'upper', 'base', 'upper', 'hob-top', 'upper'], 'listed as the spec lists them');
});

test('an agent sets the kind of hob, moves the hob, and the hood goes along unless it is given its own place', () => {
  const { scene, hood } = built({ kitchen: RUN_SPEC });
  assert.equal(built({ edit: [{ piece: 5, steps: [{ do: 'hob-kind', kind: 'ceramic' }] }] }, scene).report.wardrobes[4]!.hob, 'ceramic');
  const moved = built({ edit: [{ piece: 3, against: 1, from: 320 }, { piece: 2, against: 1, from: 260 }, { piece: 1, against: 1, from: 200 }] }, scene);
  near(moved.at!.off, 0); near(moved.hood.x, hood.x + 140);
  const wide = built({ kitchen: [{ unit: 'base', against: 1, from: 60, width: 100 }, { unit: 'base', width: 100 }, { unit: 'hob-top' }, { unit: 'hood' }] });
  const along = built({ edit: [{ piece: 3, against: 1, from: 70 }] }, wide.scene);
  near(along.at!.off, 0); near(along.hood.x, along.scene.wardrobes[2]!.x);
  const kept = built({ edit: [{ piece: 3, against: 1, from: 70 }, { piece: 4, against: 1, from: 300 }] }, wide.scene);
  assert.equal(kept.at, null);
});

test('a hob without its hood is said once: by the hood that hangs beside it, or by the planning rule where there is none', () => {
  const titles = (k: Kitchen) => evaluate(studioCtx, buildModel(studioCtx, input(k.scene))).findings.map(f => f.id).filter(id => /hood|practice:over-hob/.test(id));
  const k = kitchen(['base', 'base', 'base', 'base', 'hob-top', 'hood'], { room: true }), hob = k.units[4]!, hood = k.units[5]!;
  assert.deepEqual(titles(k), []);
  Object.assign(hood, { x: hob.x + (hob.x > 0 ? -1 : 1) * 150 });
  assert.deepEqual(titles(k), ['clearance:hood-no-hob:K6']);
  const told = practiceFindings(outlineRoom(studioCtx, input(k.scene))).filter(f => f.rule === 'hood');
  assert.deepEqual(told.map(f => [f.pieces, f.toldBy]), [[[5], 'clearance']], 'the review an agent reads alone still has it');
  assert.match(told[0]!.fix, /piece 6/);
  k.commands.removeCabinet(hood.id);
  assert.deepEqual(titles(k), ['practice:hood:K5']);
});

test('every ready-made kitchen has its hood over the middle of its hob, as wide as it or wider', () => {
  const sizes = setSizes(createSpecOffer(studioCtx)), unitOf = (piece: SetPiece) => 'kitchen' in piece ? piece.kitchen.unit : '';
  let hoods = 0;
  for (const set of FURNITURE_SETS as readonly FurnitureSet[]) {
    const layout = layoutSet(set, sizes);
    assert.ok(layout.ok, set.id);
    const tops = layout.pieces.filter(p => unitOf(p.piece) === 'hob-top'), over = layout.pieces.filter(p => unitOf(p.piece) === 'hood');
    assert.equal(over.length, tops.length, set.id);
    for (const hob of tops) {
      const hood = over.find(p => p.turn === hob.turn && (hob.turn % 180 === 0 ? Math.abs(p.x - hob.x) : Math.abs(p.z - hob.z)) < .1);
      assert.ok(hood && hood.w >= hob.w, `${set.id}: the hood is not over the hob`);
      hoods++;
    }
  }
  assert.ok(hoods >= 9);
});
