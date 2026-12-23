import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { closedKitchen } from '../helpers/closed-kitchen';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createEditorModel } from '../../src/ideas/application/projects/session-start';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { nothingChosen, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { parameter, parameterRange } from '../../src/furniture/domain/construction/parameters';
import { pieceConstruction } from '../../src/setup/domain/construction/piece-construction';
import { cabinetBoards } from '../../src/furniture/domain/boards/cabinet-boards';
import { piecefronts } from '../../src/furniture/domain/drawings/fronts';
import { validateForManufacture } from '../../src/checks/domain/drawings/manufacturing-validation';
import { technicalDrawings } from '../../src/documents/domain/technical-drawings';
import { assemblyGate } from '../../src/checks/domain/assembly-gate';
import { inspect } from '../../src/checks/domain/inspect';
import { KITCHEN_PRESETS } from '../../src/furniture/domain/kitchen/kitchen-design';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { resolveMaterials } from '../../src/catalogue/domain/materials/configured-materials';
import { createProject } from '../../src/design/domain/project/project';
import { wardrobeBackThickness, wardrobePanelThickness } from '../../src/furniture/domain/wardrobe/carcass';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { doorFit, doorThickness, fittingDepthOf } from '../../src/furniture/domain/wardrobe/door-fit';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { doorStandoff, frontThicknessOf } from '../../src/furniture/domain/wardrobe/front-values';
import { hingeFor, resolveHinge } from '../../src/furniture/domain/wardrobe/hinges';
import { hinge } from '../../src/furniture/domain/wardrobe/hinge-rules';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { alone } from './rule-fixtures';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const { projectToScene, sceneToProject } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const platformPort = studioContext(platformCatalog());
const platform = studioContext(platformCatalog());

/** B13: one frontThickness for every piece with fronts (front-values.ts), and the thick-door hinge rule. */

const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-6, `${what}: ${a} is not ${b}`);
/** The handoff's baseline piece: 100 cm, two bays, hinged doors, a nailed back. */
const base = (over: Partial<EditorDesign> = {}): EditorDesign =>
  ({ ...createInitialDesign(), w: 100, n: 2, wt: [1, 1, 1, 1, 1, 1], doors: 'hinged', ...over } as EditorDesign);
const assign = (design: EditorDesign, cm: number) => {
  const next = parameter('frontThickness').assign!(design, cm, PLATFORM_STUDIO);
  assert.ok(next, `frontThickness ${cm}`);
  return next as EditorDesign;
};
const make = (design: EditorDesign) => {
  const mp = makePiece(PLATFORM_STUDIO, alone(design), 1);
  assert.ok(mp, 'Make builds the piece');
  return mp;
};
const doors = (design: EditorDesign) => cabinetBoards(PLATFORM_STUDIO, design).filter(b => b.stock === 'door');
const leaves = (design: EditorDesign) => piecefronts(PLATFORM_STUDIO, design).fronts.filter(f => f.opens === 'side' && !f.label);
const boughtHinges = (design: EditorDesign) => make(design).buy.filter(b => b.kind === 'hinge').map(b => [b.size, b.qty]);
const stateOf = (design: EditorDesign) => ({ ...design });
const roundTrip = (design: EditorDesign) => {
  const scene = { activeWardrobe: 1, nextWardrobeId: 2, wardrobes: [{ id: 1, name: 'Piece', x: 0, y: 0, z: 0, angle: 0, state: stateOf(design), chosen: nothingChosen() }] };
  return projectToScene(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(sceneToProject(createProject('p', 'Fronts'), scene))))!.wardrobes[0]!.state;
};

test('fronts · defaults: a new wardrobe 16 mm, one with materials 18 mm, a kitchen unit 18 mm', () => {
  assert.equal(pieceConstruction(PLATFORM_STUDIO, createInitialDesign()).frontThickness, 1.6);
  assert.equal(pieceConstruction(PLATFORM_STUDIO, createEditorState(platform)).frontThickness, 1.8);
  assert.equal(pieceConstruction(PLATFORM_STUDIO, closedKitchen('base', PLATFORM_STUDIO)).frontThickness, 1.8);
  assert.equal(frontThicknessOf(PLATFORM_STUDIO, {}), 1.6, 'the home page door study keeps its 16 mm door');
  near(doorStandoff(1.6, false), 1.2, 'the hinge’s standoff');
  near(doorStandoff(2.6, false), 1.6, 'a thick door stands off by half itself and the bumper gap');
});

test('fronts · an old whole-piece stock: no setting, its doors follow the carcass', () => {
  const legacy = base({ construction: { joints: 'confirmat', back: 'nailed', panelThicknessMm: 19 } });
  assert.equal(pieceConstruction(PLATFORM_STUDIO, legacy).frontThickness, undefined);
  near(doorThickness(PLATFORM_STUDIO, legacy), 1.9, 'doors at the carcass stock');
  near(doorThickness(PLATFORM_STUDIO, { ...legacy, frontThickness: 2.2 }), 1.9, 'a saved value does not reach them');
  let refused = '';
  assert.equal(parameter('frontThickness').assign!(legacy, 2.2, PLATFORM_STUDIO, { onReject: (_r, message) => { refused = message; } }), null);
  assert.match(refused, /follows the carcass stock/);
});

test('fronts · saving the fallback value draws and makes every default piece exactly as without it', () => {
  const pieces: [string, EditorDesign][] = [['wardrobe', base()], ['editor', { ...createEditorState(platform), doors: 'hinged' } as EditorDesign],
    ...KITCHEN_PRESETS.map(p => [p.key, closedKitchen(p.unit, PLATFORM_STUDIO, p.key)] as [string, EditorDesign])];
  for (const [name, design] of pieces) {
    if (!parameter('frontThickness').appliesTo(design, PLATFORM_STUDIO)) continue;
    const saved = { ...design, frontThickness: frontThicknessOf(PLATFORM_STUDIO, design) };
    assert.deepEqual(technicalDrawings(PLATFORM_STUDIO, alone(saved)), technicalDrawings(PLATFORM_STUDIO, alone(design)), `${name}: drawings`);
    // Make carries the design it was made from: leave the saved key itself out of the comparison.
    const made = (d: EditorDesign) => JSON.stringify(makePiece(PLATFORM_STUDIO, alone(d), 1), (key, v) => key === 'frontThickness' ? undefined : v);
    assert.equal(made(saved), made(design), `${name}: Make`);
  }
});

test('fronts · 22 mm inset fronts with 2 mm reveals on a wardrobe with a nailed 6 mm back', () => {
  const design = assign(base({ fronts: { overlay: 'inset', reveal: 2 }, construction: { joints: 'confirmat', back: 'nailed' } }), 2.2);
  assert.equal(design.frontThickness, 2.2);
  const boards = doors(design);
  assert.deepEqual(boards.map(b => [b.x0, b.x1, b.y0, b.y1].map(v => Math.round(v * 100) / 100)), [[2, 48.9, 10, 228], [51.1, 98, 10, 228]]);
  for (const b of boards) {
    near(b.z0, 57.8, 'leaf back'); near(b.z1, 60, 'leaf face flush with the carcass'); near(b.cut.thickness, 2.2, 'cut');
  }
  const fit = doorFit(PLATFORM_STUDIO, design);
  near(fit.standoff, -1.1, 'standoff'); near(fit.inside, 2.2, 'inside');
  near(fittingDepthOf(PLATFORM_STUDIO, design).depth, 55.8, '60 − 0.6 back − 1.4 setback − 2.2 door');

  const mp = make(design), hinges = mp.fittings.filter(f => f.kind === 'hinge');
  assert.equal(hinges.length, 10);
  assert.ok(hinges.every(f => f.size === hinge(PLATFORM_STUDIO, 'standard').size && f.purpose === 'inset'), 'ten 110° hinges, cranked for inset');
  const swings = mp.motions.flatMap(m => m?.kind === 'swing' && m.hinge ? [m.hinge] : []);
  assert.ok(swings.length && swings.every(h => h.cranking === 'inset' && Math.abs(h.standoffMm + 22) < 1e-6), 'kinematics: inset, −22 mm');
  assert.deepEqual(verifyPiece(PLATFORM_STUDIO, mp).map(f => f.what), []);
  assert.ok(!validateForManufacture(PLATFORM_STUDIO, alone(design)).findings.some(f => f.severity === 'critical'), 'no critical finding');
  assert.deepEqual(assemblyGate(inspect(PLATFORM_STUDIO, alone(design), { profiles: [] }).evaluation, 1).blockers, [], 'the gate is open');
  near(wardrobeBackThickness(PLATFORM_STUDIO, design), .6, 'the back stays 6 mm');
  near(wardrobePanelThickness(PLATFORM_STUDIO, design), 1.8, 'the carcass stays 18 mm: the doors no longer need it at 22');
});

test('fronts · a 26 mm door hangs on the thick-door hinge; 25 mm and glass do not', () => {
  const thick = assign(base(), 2.6);
  assert.ok(leaves(thick).every(f => hingeFor(PLATFORM_STUDIO, f, thick, false) === 'thick'));
  assert.deepEqual(boughtHinges(thick), [[hinge(PLATFORM_STUDIO, 'thick').size, 10]], 'ten 95° thick-door hinges');
  near(doorFit(PLATFORM_STUDIO, thick).standoff, 1.6, '2.6 / 2 + 0.3');
  assert.deepEqual(verifyPiece(PLATFORM_STUDIO, make(thick)).map(f => f.what), []);

  const thinner = assign(base(), 2.5);
  assert.ok(leaves(thinner).every(f => hingeFor(PLATFORM_STUDIO, f, thinner, false) === 'standard'));
  assert.deepEqual(boughtHinges(thinner), [[hinge(PLATFORM_STUDIO, 'standard').size, 10]]);
  assert.equal(hingeFor(PLATFORM_STUDIO, { x0: 0, x1: 50 }, thick, true), 'glass', 'a glass leaf stays on the glass hinge');
  assert.equal(hingeFor(PLATFORM_STUDIO, { x0: 0, x1: 50, decorId: 'egger-h3170-st12' }, thick, false), 'standard', 'a leaf of its own 18 mm decor');
});

test('fronts · a 26 mm door over a pull-out or beside another cabinet keeps its zero or wide hinge; by a wall and in open floor it takes thick', () => {
  const overBasket = assign(base({ w: 60, n: 1, secs: [[{ k: 'basket', y: 32, h: 20 }]] as never }), 2.6);
  assert.ok(leaves(overBasket).every(f => hingeFor(PLATFORM_STUDIO, f, overBasket, false) === 'zero'), 'the basket clears the door');
  // At 26 mm the leaf weighs more than five 4 kg hinges carry (hinge-rules.ts hingesCarrying): six, where 18 mm takes five.
  assert.deepEqual(boughtHinges(overBasket), [[hinge(PLATFORM_STUDIO, 'zero').size, 6]], 'six 155° zero-protrusion hinges, by the door\'s weight');
  assert.deepEqual(verifyPiece(PLATFORM_STUDIO, make(overBasket)).map(f => f.what), []);
  const basketRange = parameterRange(PLATFORM_STUDIO, overBasket, 'frontThickness');
  assert.deepEqual([basketRange.min, basketRange.max], [1.6, 2.8], 'the zero hinge’s own 16–28 mm');

  const thick = assign(base({ w: 60, n: 1 }), 2.6);
  const [leaf] = leaves(thick);
  assert.ok(leaf);
  const both = (piece: number, wall: number) => ({ left: { piece, wall }, right: { piece, wall } }), tight = both(2, Infinity), open = both(200, 200);
  assert.equal(hingeFor(PLATFORM_STUDIO, leaf, thick, false, tight), 'wide', 'a door hinged beside another cabinet opens wider');
  assert.equal(hingeFor(PLATFORM_STUDIO, leaf, thick, false, both(Infinity, 2)), 'thick', 'by a wall it is the hinge it has anywhere else, stopped square');
  assert.equal(resolveHinge(PLATFORM_STUDIO, leaf, thick, false, tight).key, hinge(PLATFORM_STUDIO, 'wide').key);
  assert.equal(hingeFor(PLATFORM_STUDIO, leaf, thick, false, open), 'thick', 'with room beside it, the thick-door hinge');
  assert.equal(hingeFor(PLATFORM_STUDIO, leaf, thick, false), 'thick', 'in open floor');
});

test('fronts · the piece’s thick-door hinge sets where the rule starts', () => {
  const noRange = assign(base({ fronts: { hinges: { thick: 'standard' } } }), 2.6);
  assert.ok(leaves(noRange).every(f => hingeFor(PLATFORM_STUDIO, f, noRange, false) === 'standard'), 'a thick-door choice with no door range never applies');
});

test('fronts · the range is the hinges’: 1.6–2.8 cm, 3.0 refused with the hinge named', () => {
  const range = parameterRange(PLATFORM_STUDIO, base(), 'frontThickness');
  assert.deepEqual([range.min, range.max], [1.6, 2.8]);
  assert.equal(range.limitedBy?.max, hinge(PLATFORM_STUDIO, 'thick').name);
  assert.deepEqual(parameterRange(PLATFORM_STUDIO, assign(base(), 2.6), 'frontThickness'), range, 'a 26 mm door keeps the way back to 16 mm');

  const model = createEditorModel(platform, { wardrobes: [{ id: 1, name: 'Unit', x: 0, y: 0, z: 0, angle: 0,
    state: { ...createEditorState(platform), ...closedKitchen('base', PLATFORM_STUDIO) }, chosen: nothingChosen() }], activeWardrobe: 1, nextWardrobeId: 2 } as EditorScene);
  const messages: string[] = [];
  const commands = createSceneCommands(() => model.scene, { studioCtx: platformPort, report: m => messages.push(m) });
  assert.equal(commands.setKitchenConstruction('frontThickness', 3), false);
  assert.match(messages.at(-1) ?? '', /1\.6–2\.8 cm.*Thick-door hinge, 95°/);
});

test('fronts · the kitchen field without stock-backed fronts sets the thickness alone, as before', () => {
  const model = createEditorModel(platform, { wardrobes: [{ id: 1, name: 'Unit', x: 0, y: 0, z: 0, angle: 0,
    state: { ...createEditorState(platform), ...closedKitchen('base', PLATFORM_STUDIO) }, chosen: nothingChosen() }], activeWardrobe: 1, nextWardrobeId: 2 } as EditorScene);
  const front = resolveMaterials(model.scene.wardrobes[0]!.state).frontDecorId;
  assert.equal(createSceneCommands(() => model.scene, { studioCtx: platformPort }).setKitchenConstruction('frontThickness', 2.2), true);
  const state = model.scene.wardrobes[0]!.state;
  assert.equal(state.frontThickness, 2.2);
  assert.equal(resolveMaterials(state).frontDecorId, front, 'the front material stays');
  assert.equal(state.construction?.stockBacked, undefined);
  near(doorThickness(PLATFORM_STUDIO, state), 2.2, 'B13: its doors report the saved thickness');
});

test('fronts · a stock-backed front drops its role when the thickness no longer matches its material', () => {
  const kitchen = closedKitchen('base', PLATFORM_STUDIO);
  const backed = { ...kitchen, frontThickness: 1.8, construction: { joints: 'confirmat', back: 'nailed', stockBacked: ['front'] } } as EditorDesign;
  assert.deepEqual(assign(backed, 1.8).construction?.stockBacked, ['front'], 'the same thickness keeps it');
  assert.equal(assign(backed, 2.2).construction?.stockBacked, undefined, 'another thickness drops it');
});

test('fronts · the codec checks a front stock against the saved thickness', () => {
  const kitchen = closedKitchen('base', PLATFORM_STUDIO);
  const backed = { ...kitchen, frontThickness: 1.8, construction: { joints: 'confirmat', back: 'nailed', stockBacked: ['front'] } } as EditorDesign;
  assert.deepEqual(roundTrip(backed).construction?.stockBacked, ['front'], 'a matching front stock loads');
  assert.throws(() => roundTrip({ ...backed, frontThickness: 2.2 }),
    /Front stock must be a front material that matches the saved front thickness/);
  const older = { ...createEditorState(platform), doors: 'hinged', frontThickness: 2.2 } as EditorDesign;
  assert.equal(roundTrip(older).frontThickness, 2.2, 'an older wardrobe saved with a front thickness still loads');
  near(doorThickness(PLATFORM_STUDIO, older), 2.2, 'and its doors are that thick, as its 3D view drew them');
});
