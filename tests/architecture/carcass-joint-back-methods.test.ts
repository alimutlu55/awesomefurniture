import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { METHODS } from '../../src/furniture/domain/construction/methods';
import { defineMethod, defineMethodFamily, methodRegistry } from '../../src/catalogue/domain/construction/method-registry';
import { builtMethodKeys, methodRefusal, pieceMethods, withMethod } from '../../src/furniture/domain/construction/piece-methods';
import { certifyFamily } from '../../src/setup/domain/construction/method-certify';
import { JOINT_MAKING, jointMaking } from '../../src/catalogue/domain/construction/joint-methods';
import { BACK_MAKING } from '../../src/catalogue/domain/construction/back-methods';
import { hasLevelTop } from '../../src/catalogue/domain/construction/carcass-methods';
import { parameter, parameterRange } from '../../src/furniture/domain/construction/parameters';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import type { BusinessProfile } from '../../src/setup/domain/business-profile';
import { CONNECTORS } from '../../src/build/domain/make-connectors';
import { makePiece, type MakePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { cabinetBoards } from '../../src/furniture/domain/boards/cabinet-boards';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { createFromTemplate } from '../../src/furniture/domain/wardrobe/shape/shape-templates';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { METHOD_MODELS } from '../../src/view-3d/presentation/method-models';
import { constructionCases } from './construction-cases';
import { alone, goldenWardrobes } from './rule-fixtures';
import { walkMethodFamily } from './method-walk';
import { PLATFORM_OFFER } from './platform-offer';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { specOffer } from '../../src/spec/application/spec-offer';
import { createDesignSpecCodec } from '../../src/spec/infrastructure/serialization/design-spec-codec';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createMakeCommands } from '../../src/build/application/commands/make-commands';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';

/** A board's box in millimetres, rounded to a tenth: x0, x1, y0, y1, z0, z1. */
const mm = (b: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }) =>
  [b.x0, b.x1, b.y0, b.y1, b.z0, b.z1].map(v => Math.round(v * 100) / 10);
const cutMm = (b: { cut: { length: number; width: number; thickness: number } }) =>
  [b.cut.length, b.cut.width, b.cut.thickness].map(v => Math.round(v * 100) / 10);
const named = (mp: MakePiece, name: string) => mp.boards.filter(b => b.name === name);
const made = (design: EditorDesign) => makePiece(PLATFORM_STUDIO, alone(design), 1)!;
const designs = () => [...constructionCases.map(([, design]) => design), ...goldenWardrobes().map(([, design]) => design)];
const sloped = (): EditorDesign => {
  const base = createInitialDesign();
  return { ...base, ...createFromTemplate('sloped', { studioCtx: PLATFORM_STUDIO, w: base.w, h: base.h, maxN: 6 }) };
};

// The method registry's three general fields: a method that cannot build a piece, one built only with another family's
// method, and a family saved in a field of its own.

test('method registry · a family default must build every piece: no cannotBuild and no needs', () => {
  const family = defineMethodFamily({ key: 'test-top', label: 'Test top', appliesTo: () => true, default: 'open' });
  assert.throws(() => methodRegistry([family], [
    defineMethod({ family: 'test-top', key: 'open', label: 'Open', model3d: 'm', cannotBuild: () => 'never' }),
  ]), /its default open must build every piece/);
  const other = defineMethodFamily({ key: 'test-joint', label: 'Test joint', appliesTo: () => true, default: 'pin' });
  assert.throws(() => methodRegistry([family, other], [
    defineMethod({ family: 'test-top', key: 'open', label: 'Open', model3d: 'm', needs: { 'test-joint': ['pin'] } }),
    defineMethod({ family: 'test-joint', key: 'pin', label: 'Pin', model3d: 'm' }),
  ]), /its default open must build every piece/);
});

test('method registry · needs name known families and methods; two families never share a saved field', () => {
  const top = defineMethodFamily({ key: 'test-top', label: 'Test top', appliesTo: () => true, default: 'open' });
  const joint = defineMethodFamily({ key: 'test-joint', label: 'Test joint', appliesTo: () => true, default: 'pin' });
  const open = defineMethod({ family: 'test-top', key: 'open', label: 'Open', model3d: 'm' });
  const pin = defineMethod({ family: 'test-joint', key: 'pin', label: 'Pin', model3d: 'm' });
  assert.throws(() => methodRegistry([top, joint], [open, pin,
    defineMethod({ family: 'test-top', key: 'mitre', label: 'Mitre', model3d: 'm', needs: { 'test-joint': ['clip'] } })]), /needs unknown method test-joint\/clip/);
  assert.throws(() => methodRegistry([top, joint], [open, pin,
    defineMethod({ family: 'test-top', key: 'mitre', label: 'Mitre', model3d: 'm', needs: { 'test-glue': ['clip'] } })]), /needs unknown family test-glue/);
  assert.throws(() => defineMethod({ family: 'test-top', key: 'mitre', label: 'Mitre', model3d: 'm', needs: { 'test-top': ['open'] } }), /of its own family/);
  assert.throws(() => methodRegistry([
    defineMethodFamily({ key: 'test-a', label: 'A', appliesTo: () => true, default: 'a', savedAs: 'joints' }),
    defineMethodFamily({ key: 'test-b', label: 'B', appliesTo: () => true, default: 'b', savedAs: 'joints' }),
  ], [defineMethod({ family: 'test-a', key: 'a', label: 'A', model3d: 'm' }), defineMethod({ family: 'test-b', key: 'b', label: 'B', model3d: 'm' })]),
  /saved in the same field/);
});

test('method registry · a method needing another family\'s method is built only with it, else the default, the choice kept', () => {
  const registry = methodRegistry([
    defineMethodFamily({ key: 'test-top', label: 'Test top', appliesTo: () => true, default: 'open' }),
    defineMethodFamily({ key: 'test-joint', label: 'Test joint', appliesTo: () => true, default: 'pin' }),
  ], [
    defineMethod({ family: 'test-top', key: 'open', label: 'Open', model3d: 'm' }),
    defineMethod({ family: 'test-top', key: 'mitre', label: 'Mitre', model3d: 'm', needs: { 'test-joint': ['clip'] } }),
    defineMethod({ family: 'test-joint', key: 'pin', label: 'Pin', model3d: 'm' }),
    defineMethod({ family: 'test-joint', key: 'clip', label: 'Clip', model3d: 'm' }),
  ]);
  const mitred = withMethod(createInitialDesign(), 'test-top', 'mitre', registry);
  assert.equal(methodRefusal(mitred, 'test-top', registry), 'Mitre is built only with Clip (Test joint)');
  assert.deepEqual(builtMethodKeys(mitred, registry), { 'test-top': 'open', 'test-joint': 'pin' });
  assert.equal(pieceMethods(mitred, registry)['test-top'], 'mitre', 'the saved choice is kept');
  const clipped = withMethod(mitred, 'test-joint', 'clip', registry);
  assert.equal(methodRefusal(clipped, 'test-top', registry), undefined);
  assert.deepEqual(builtMethodKeys(clipped, registry), { 'test-top': 'mitre', 'test-joint': 'clip' });
});

// The carcass family.

test('carcass · the public app: every piece is built top over the sides and nothing is stamped', () => {
  for (const design of [createInitialDesign(), createKitchenDesign(PLATFORM_STUDIO, 'base'), createKitchenDesign(PLATFORM_STUDIO, 'upper')]) {
    assert.equal(builtMethodKeys(design)['carcass'], 'top-over-sides');
    assert.equal(design.construction?.methods?.['carcass'], undefined);
  }
  const port = portOf(furnidraw(), 'furnidraw');
  assert.deepEqual(port.offeredMethods('carcass').map(method => method.key), ['top-over-sides'], 'furnidraw selects the top over the sides only');
});

test('carcass · rails under a worktop: a base unit\'s top is a 100 mm front and rear rail between full-height sides', () => {
  const unit = withMethod(createKitchenDesign(PLATFORM_STUDIO, 'base'), 'carcass', 'rail-top'), mp = made(unit);
  assert.equal(methodRefusal(unit, 'carcass'), undefined);
  // 600 × 860 × 580 mm on 80 mm legs, 18 mm carcass: the rails run between the sides (600 − 2 × 18 = 564 mm).
  assert.deepEqual(named(mp, 'Top').length, 0, 'no full top');
  const rails = named(mp, 'Top rail');
  assert.deepEqual(rails.map(mm), [[18, 582, 842, 860, 480, 580], [18, 582, 842, 860, 0, 100]], 'front rail, then rear rail');
  assert.deepEqual(rails.map(cutMm), [[564, 100, 18], [564, 100, 18]]);
  assert.deepEqual(named(mp, 'Side').map(b => mm(b).slice(2, 4)), [[80, 860], [80, 860]], 'the sides run up to the worktop');
  assert.deepEqual(named(mp, 'Side').map(cutMm), [[780, 580, 18], [780, 580, 18]]);
  // Each rail's two ends are joined into the sides' faces.
  const ends = mp.joints.filter(c => mp.boards[c.joint.edge]!.name === 'Top rail' && mp.boards[c.joint.face]!.name === 'Side');
  assert.equal(ends.length, 4);
  assert.deepEqual(verifyPiece(PLATFORM_STUDIO, mp), []);
});

test('carcass · the top rail depth is a parameter of the rail top only, limited short of the middle of the piece', () => {
  const unit = withMethod(createKitchenDesign(PLATFORM_STUDIO, 'base'), 'carcass', 'rail-top');
  const narrow = parameter('topRailDepth').assign!(unit, 80, PLATFORM_STUDIO)!, rails = named(made(narrow), 'Top rail');
  assert.deepEqual(rails.map(b => mm(b).slice(4)), [[500, 580], [0, 80]]);
  assert.deepEqual(parameterRange(PLATFORM_STUDIO, unit, 'topRailDepth'), { min: 50, max: 200 });
  assert.equal(parameter('topRailDepth').appliesTo(createKitchenDesign(PLATFORM_STUDIO, 'base'), PLATFORM_STUDIO), false, 'not on a unit built top over the sides');
  assert.equal(parameter('topRailDepth').appliesTo(unit, PLATFORM_STUDIO), true);
  assert.deepEqual(verifyPiece(PLATFORM_STUDIO, made(narrow)), []);
});

test('carcass · a rail top refused where nothing covers it: a wall unit or a wardrobe keeps its full top, and says why', () => {
  for (const design of [withMethod(createKitchenDesign(PLATFORM_STUDIO, 'upper'), 'carcass', 'rail-top'), withMethod(createInitialDesign(), 'carcass', 'rail-top')]) {
    assert.equal(methodRefusal(design, 'carcass'), 'Needs a worktop over it');
    assert.equal(builtMethodKeys(design)['carcass'], 'top-over-sides');
    assert.equal(pieceMethods(design)['carcass'], 'rail-top', 'the choice is kept');
    assert.deepEqual(cabinetBoards(PLATFORM_STUDIO, design), cabinetBoards(PLATFORM_STUDIO, { ...design, construction: { ...design.construction!, methods: {} } }));
  }
});

test('carcass · sides through: the top stands between the sides, which run the full height', () => {
  const plain = createInitialDesign(), design = withMethod(plain, 'carcass', 'sides-through'), mp = made(design);
  const top = named(mp, 'Top'), before = named(made(plain), 'Top');
  const t = 18, w = plain.w * 10, h = plain.h * 10;
  assert.equal(top[0]!.x0 * 10, t);
  assert.equal(Math.round(top.at(-1)!.x1 * 100) / 10, w - t);
  // The top is shorter by a carcass board at each end, and the sides longer by the top's thickness.
  const length = (boards: typeof top) => boards.reduce((sum, b) => sum + b.cut.length * 10, 0);
  assert.ok(Math.abs(length(before) - length(top) - 2 * t) < 1e-6, `${length(before)} → ${length(top)}`);
  assert.deepEqual(named(mp, 'Side').map(b => Math.round(b.y1 * 100) / 10), [h, h]);
  assert.ok(mp.joints.some(c => mp.boards[c.joint.face]!.name === 'Side' && mp.boards[c.joint.edge]!.name === 'Top'), 'the top is joined into the sides');
  assert.deepEqual(verifyPiece(PLATFORM_STUDIO, mp), []);
});

test('carcass · a stepped, sloped or rounded top keeps the top over the sides: sides through and rails need a level top', () => {
  assert.equal(hasLevelTop(createInitialDesign()), true);
  assert.equal(hasLevelTop(sloped()), false);
  assert.equal(hasLevelTop({ ...createInitialDesign(), corners: { topLeft: true } } as EditorDesign), false);
  const design = withMethod(sloped(), 'carcass', 'sides-through');
  assert.equal(methodRefusal(design, 'carcass'), 'Needs a level top: no steps, slope or rounded corner');
  assert.equal(builtMethodKeys(design)['carcass'], 'top-over-sides');
});

test('carcass · certified and walked on the buildability designs', () => {
  const all = designs();
  assert.deepEqual(certifyFamily(PLATFORM_STUDIO, METHODS, 'carcass', all), { 'top-over-sides': [], 'rail-top': [], 'sides-through': [] });
  walkMethodFamily(METHODS, 'carcass', METHOD_MODELS, { designs: all });
});

// The joints and back families: the choices pieces saved before there were method families, now in the registry.

test('joints and back · read from and written to the fields pieces always saved them in', () => {
  const saved = { ...createInitialDesign(), construction: { joints: 'cam', back: 'grooved' } } as EditorDesign;
  assert.deepEqual([pieceMethods(saved)['joints'], pieceMethods(saved)['back']], ['cam', 'grooved']);
  const doweled = withMethod(saved, 'joints', 'dowel');
  assert.equal(doweled.construction?.joints, 'dowel');
  assert.equal(doweled.construction?.methods, undefined, 'never in construction.methods');
  assert.equal(withMethod(saved, 'back', 'nailed').construction?.back, 'nailed');
});

test('joints and back · every method says what it is to Make, and every joint method has a connector', () => {
  for (const method of METHODS.methodsOf('joints')) {
    assert.ok(Object.hasOwn(JOINT_MAKING, method.key), `${method.key} has a JOINT_MAKING entry`);
    assert.ok(Object.hasOwn(CONNECTORS, method.key), `${method.key} has a connector`);
    assert.ok(METHODS.isMethod('joints', jointMaking(method.key).instead), `${method.key}: what it switches to is a joint method`);
    assert.notEqual(jointMaking(method.key).instead, method.key);
  }
  for (const method of METHODS.methodsOf('back')) assert.ok(Object.hasOwn(BACK_MAKING, method.key), `${method.key} has a BACK_MAKING entry`);
  assert.deepEqual(METHODS.methodsOf('joints').filter(method => jointMaking(method.key).glued).map(method => method.key), ['dowel', 'domino', 'biscuit'],
    'glued dowels, loose tenons and biscuits are clamped; confirmats, cams, Cabineos and Clamexes are not');
  assert.deepEqual(Object.keys(JOINT_MAKING), METHODS.methodsOf('joints').map(method => method.key), 'no entry for a method that is not registered');
  assert.deepEqual(Object.keys(BACK_MAKING), METHODS.methodsOf('back').map(method => method.key));
});

test('joints and back · certified and walked on the buildability designs', () => {
  const all = designs();
  assert.deepEqual(certifyFamily(PLATFORM_STUDIO, METHODS, 'joints', all), { confirmat: [], cam: [], dowel: [], domino: [], biscuit: [], cabineo: [], clamex: [] });
  assert.deepEqual(certifyFamily(PLATFORM_STUDIO, METHODS, 'back', all), { nailed: [], grooved: [] });
  walkMethodFamily(METHODS, 'joints', METHOD_MODELS, { designs: all });
  walkMethodFamily(METHODS, 'back', METHOD_MODELS, { designs: all });
});

// What a business selects.

/** The port of a profile that resolves. */
function portOf(profile: BusinessProfile, business: string) {
  const result = resolveCatalog(profile, { business, assets: `/businesses/${business}/` });
  assert.ok(result.ok, JSON.stringify(!result.ok && result.problems));
  return studioContext(result.catalog);
}

function furnidraw() {
  return deserializeBusinessProfile(readFileSync(new URL('../../businesses/furnidraw/profile.json', import.meta.url), 'utf8'));
}

test('profiles · a business offers the methods its profile selects, several in a family', () => {
  const joinery = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
  const port = portOf(joinery, 'joinery');
  assert.deepEqual(port.offeredMethods('carcass').map(method => method.key), ['top-over-sides', 'rail-top', 'sides-through']);
  // Loose tenons, biscuits, Cabineos and Clamexes are offered where a profile selects them: the joinery studio, not furnidraw.
  assert.deepEqual(port.offeredMethods('joints').map(method => method.key), ['confirmat', 'cam', 'dowel', 'domino', 'biscuit', 'cabineo', 'clamex']);
  assert.deepEqual(portOf(furnidraw(), 'furnidraw').offeredMethods('joints').map(method => method.key), ['confirmat', 'cam', 'dowel'], 'furnidraw: the joints it always offered');
  for (const [name, profile] of [['furnidraw', furnidraw()], ['joinery', joinery]] as const) {
    const offered = portOf(profile, name);
    assert.deepEqual(offered.offeredMethods('back').map(method => method.key), ['nailed', 'grooved'], `${name}: the backs it always offered`);
  }
});

// A person chooses in Make; an agent in a spec's `methods`: both through `chooseMethod`.

function catalogOf(profile: BusinessProfile, business: string) {
  const result = resolveCatalog(profile, { business, assets: `/businesses/${business}/` });
  assert.ok(result.ok, JSON.stringify(!result.ok && result.problems));
  return result.catalog;
}
const oneKitchenUnit = (catalog: ReturnType<typeof catalogOf>) => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const said: string[] = [], port = studioContext(catalog);
  const added = createSceneCommands(() => scene, { studioCtx: port }).addKitchenUnit('base');
  assert.ok(added);
  const make = createMakeCommands(port, () => scene, { materials: port.offered('materials').map(entry => entry.item), checkpoint: () => {},
    limits: port.limits, methods: port, report: message => { said.push(message); } });
  return { scene, said, make, unit: scene.wardrobes.at(-1)! };
};

test('Make · a person builds a base unit on rails where the business offers them, with its rail depth', () => {
  // furnidraw's profile with the rail top selected beside the top over the sides, and an 80 mm rail.
  const base = furnidraw();
  const own = { ...base, parameters: { ...base.parameters, topRailDepth: { ...base.parameters!['topRailDepth'], defaults: { kitchen: 80 } } },
    methods: { ...base.methods, carcass: { allow: ['top-over-sides', 'rail-top'], declined: ['sides-through'], defaults: { wardrobe: 'top-over-sides', kitchen: 'top-over-sides' } } } } as BusinessProfile;
  const { make, unit, said } = oneKitchenUnit(catalogOf(own, 'furnidraw'));
  assert.equal(make.setMethod(unit.id, 'carcass', 'rail-top'), true, said.join('; '));
  assert.equal(pieceMethods(unit.state)['carcass'], 'rail-top');
  assert.equal(unit.state.construction?.topRailDepthMm, 80, 'the business\'s rail depth comes with the method');
  assert.equal(make.setMethod(unit.id, 'carcass', 'rail-top'), false, 'already so: no change');
  assert.equal(make.setMethod(unit.id, 'joints', 'cam'), true);
  assert.equal(unit.state.construction?.joints, 'cam');
  assert.equal(make.setMethod(unit.id, 'corner', 'kerfed'), false, 'a family a person does not choose in Make');
});

test('Make · a method the business does not offer is refused with the reason', () => {
  const { make, unit, said } = oneKitchenUnit(catalogOf(furnidraw(), 'furnidraw'));
  assert.equal(make.setMethod(unit.id, 'carcass', 'rail-top'), false);
  assert.deepEqual(said, ['Rails under the worktop is not offered here']);
  assert.equal(pieceMethods(unit.state)['carcass'], 'top-over-sides');
});

test('spec · an agent sets how a piece is built with `methods`, refused at its path where it cannot be', () => {
  const room = { width: 400, depth: 300 };
  const built = buildFromSpec(createDesignSpecCodec({ studioCtx: platformStudio() }).parseDesignSpec({ specVersion: 1, room, wardrobes: [{ against: 1, width: 200, methods: { joints: 'cam', back: 'grooved', carcass: 'sides-through' } }] }), 'p', { offer: PLATFORM_OFFER });
  assert.ok(built.ok, JSON.stringify(!built.ok && built.problems));
  const saved = built.project.wardrobes[0]!.construction!;
  assert.deepEqual([saved.joints, saved.back, saved.methods?.['carcass']], ['cam', 'grooved', 'sides-through']);
  const railed = buildFromSpec(createDesignSpecCodec({ studioCtx: platformStudio() }).parseDesignSpec({ specVersion: 1, room, wardrobes: [{ against: 1, width: 200, methods: { carcass: 'rail-top' } }] }), 'p', { offer: PLATFORM_OFFER });
  assert.ok(!railed.ok);
  assert.deepEqual(railed.problems, [{ path: 'wardrobes[0].methods.carcass', message: 'Rails under the worktop: Needs a worktop over it' }]);
  const notOffered = buildFromSpec(createDesignSpecCodec({ studioCtx: platformStudio() }).parseDesignSpec({ specVersion: 1, room, wardrobes: [{ against: 1, width: 200, methods: { carcass: 'sides-through' } }] }), 'p', { offer: specOffer(catalogOf(furnidraw(), 'furnidraw')) });
  assert.ok(!notOffered.ok);
  assert.deepEqual(notOffered.problems, [{ path: 'wardrobes[0].methods.carcass', message: 'Sides through, top between is not offered here' }]);
  assert.throws(() => createDesignSpecCodec({ studioCtx: platformStudio() }).parseDesignSpec({ specVersion: 1, room, wardrobes: [{ against: 1, methods: { carcass: 'glued-air' } }] }));
});
