// What the app remembers instead of working it out again never outlives a change: an answer for a design the editor has
// just changed in place is the answer for a copy of that design nobody has asked about yet. And one answer that goes to
// several readers cannot be changed by one of them.
import { constructionOf } from '../../src/catalogue/domain/make/saved-construction';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMakeCommands } from '../../src/build/application/commands/make-commands';
import { drawingInputOf } from '../../src/layout/application/scene-input';
import type { EditorScene, EditorState } from '../../src/editing/application/projects/editor-scene';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { starterLayouts } from '../../src/ideas/application/projects/starter-layouts';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { createSpecOffer } from '../../src/spec/application/spec-offer';
import { createMakeReport } from '../../src/spec/application/make-report';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { firstNewDesignFor, withNewDesigns } from '../../src/furniture/domain/catalog/new-designs';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { METHODS } from '../../src/furniture/domain/construction/methods';
import { PARAMETERS } from '../../src/furniture/domain/construction/parameters';
import { pieceDoorFacts } from '../../src/checks/domain/drawings/door-facts';
import { technicalDrawings } from '../../src/documents/domain/technical-drawings';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { furnitureModule } from '../../src/furniture/domain/furniture';
import { type Construction, DEFAULT_CONSTRUCTION } from '../../src/design/domain/make/make-construction';
import { bankAnalysis } from '../../src/planner/domain/bank-analysis';
import { WardrobePlanner } from '../../src/furniture/domain/planner/wardrobe-planner.js';
import { doorBuildProblem } from '../../src/doors/domain/door-build';
import { doorLayout, doorLayouts, layDoors } from '../../src/doors/domain/door-plans';
import type { EditorItem } from '../../src/design/domain/wardrobe/editor-design';

/** A copy of a design that shares no object with it, so nothing can be remembered for it. */
const unasked = <T>(value: T): T => JSON.parse(JSON.stringify(value));
/** Every object in a value, itself included. */
const objectsIn = (value: unknown): object[] => typeof value === 'object' && value !== null ? [value, ...Object.values(value).flatMap(objectsIn)] : [];

test('a piece\'s construction is read again when a command gives the piece another one', () => {
  const state = createEditorState(PLATFORM_STUDIO), scene = { activeWardrobe: 1, nextWardrobeId: 2, wardrobes: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, state }] } as EditorScene;
  const make = createMakeCommands(PLATFORM_STUDIO, () => scene, { checkpoint() {}, report() {}, limits: PLATFORM_STUDIO.limits,
    materials: PLATFORM_STUDIO.offered('materials').map(entry => entry.item), methods: PLATFORM_STUDIO });
  const before = constructionOf(state), said: Construction[] = [before];
  for (const change of [{ back: 'grooved' }, { joints: 'cam' }, { shelfThicknessMm: 25 }, { drawerThicknessMm: 15 }, { back: 'nailed', joints: 'dowel' }] as const) {
    assert.equal(make.setConstruction(1, change), true, JSON.stringify(change));
    const now = constructionOf(state);
    assert.deepEqual(now, constructionOf(unasked(state)), JSON.stringify(change));
    for (const [key, value] of Object.entries(change)) assert.equal(now[key as keyof Construction], value);
    said.push(now);
  }
  assert.equal(new Set(said.map(c => JSON.stringify(c))).size, said.length, 'each change reads as another construction');
  assert.deepEqual(before, constructionOf(unasked(createEditorState(PLATFORM_STUDIO))), 'an answer given earlier still says what it said');
});

test('a piece without a construction of its own, or with one nothing knows, reads the defaults', () => {
  const read = (construction: unknown) => constructionOf({ construction } as Pick<EditorState, 'construction'>);
  for (const nothing of [undefined, null, {}, 0, '', 'cam', { joints: 'glue', back: 'none', shelfThicknessMm: 18, stockBacked: [], methods: {}, hardware: null }]) {
    assert.deepEqual(read(nothing), DEFAULT_CONSTRUCTION, JSON.stringify(nothing));
  }
});

test('a construction handed out cannot be changed, nor what is saved on the piece be frozen by reading it', () => {
  const saved = { joints: 'cam', back: 'grooved', stockBacked: ['back', 'shelf'], fittingHeightsMm: { drawer: { min: 180, max: 250 } },
    sizeLimitsMm: { kind: 'wardrobe', w: { min: 500 } }, methods: { corner: 'mitre' }, hardware: { handle: 'bar' } } as unknown as Construction;
  const whole = JSON.stringify(saved), answer = constructionOf({ construction: saved });
  assert.deepEqual(objectsIn(answer).filter(o => !Object.isFrozen(o)), []);
  assert.equal(objectsIn(answer).length, 8, 'the answer itself and every record and list in it');
  assert.deepEqual(objectsIn(saved).filter(o => Object.isFrozen(o)), []);
  assert.equal(JSON.stringify(saved), whole);
  const copy = { ...answer, methods: { ...answer.methods, corner: 'square' } };
  assert.equal(constructionOf({ construction: copy }).methods?.corner, 'square');
  assert.equal(constructionOf({ construction: saved }).methods?.corner, 'mitre');
});

const widthsOf = (state: EditorState) => createWardrobeGeometry(PLATFORM_STUDIO, () => state).widths();
/** A piece two bays wide with three boards in each: eight spaces to hang doors on. */
function shelved(): EditorState {
  const state: EditorState = { ...createEditorState(PLATFORM_STUDIO), w: 100, h: 140, d: 40, n: 2, doors: 'none' }, widths = widthsOf(state);
  state.dividers = [0, 1].flatMap(i => [30, 62, 94].map(y => ({ i, orientation: 'horizontal' as const, x0: 0, x1: widths[i]!, y })));
  return state;
}

test('a piece\'s doors are proved again when the piece changes, and are the same doors whatever is picked', () => {
  const state = shelved(), hung = layDoors(PLATFORM_STUDIO, state, widthsOf(state), 'bay');
  assert.ok(!('reason' in hung));
  Object.assign(state, { fronts: hung.fronts, doors: hung.doors });
  // A studio of its own has proved nothing yet.
  const anew = () => doorBuildProblem(studioContext(platformCatalog()), unasked(state)), said: (string | undefined)[] = [];
  for (const change of [{}, { w: 260 }, { w: 100 }, { h: 250 }, { sel: 1 }, { item: 0, divider: 2 }, { h: 140, d: 12 }] as Partial<EditorState>[]) {
    Object.assign(state, change);
    const now = doorBuildProblem(PLATFORM_STUDIO, state);
    assert.equal(now, anew(), JSON.stringify(change));
    assert.equal(doorBuildProblem(PLATFORM_STUDIO, state), now, 'asked twice');
    said.push(now);
  }
  assert.equal(said[0], undefined);
  assert.ok(new Set(said).size > 2, 'the changes are not all proved alike');
  assert.equal(said[4], said[3]);
  assert.equal(said[5], said[3]);
});

test('one door layout asked for by itself is the one the whole list has, or neither has it', () => {
  const plain = shelved(), wide: EditorState = { ...shelved(), w: 250 }, tall: EditorState = { ...shelved(), h: 250, dividers: [] }, bays: EditorState = { ...shelved(), dividers: [] };
  const hung = layDoors(PLATFORM_STUDIO, plain, widthsOf(plain), 'split');
  assert.ok(!('reason' in hung));
  let missing = 0;
  for (const state of [plain, wide, tall, bays, { ...plain, fronts: hung.fronts, doors: hung.doors }] as EditorState[]) {
    const widths = widthsOf(state), all = doorLayouts(PLATFORM_STUDIO, state, widths);
    for (const id of ['none', 'bay', 'split', 'lower', 'space', 'no such layout']) {
      const listed = all.find(layout => layout.id === id);
      if (!listed) missing++;
      assert.deepEqual(doorLayout(PLATFORM_STUDIO, state, widths, id), listed, `${state.w} x ${state.h}: ${id}`);
    }
  }
  assert.ok(missing > 5, 'some layouts are left out on some pieces');
});

test('what a few fittings hold is the planner\'s own answer for each configuration, and cannot be changed', () => {
  const state = createEditorState(PLATFORM_STUDIO), cfg = createWardrobeGeometry(PLATFORM_STUDIO, () => state).plannerConfig();
  const banks: EditorItem[][] = [[{ k: 'short', purpose: 'short', h: 110, y: 0 }], [{ k: 'drawer', purpose: 'folded', h: 26, y: 0 }, { k: 'drawer', purpose: 'folded', h: 26, y: 26 }],
    [{ k: 'shoe', purpose: 'shoes', h: 20, x: 14, y: 40 }], [{ k: 'drawer', purpose: 'folded', h: 26, y: 190 }], [{ k: 'long', purpose: 'long', h: 60, y: 0 }]];
  const seen = new Set<string>();
  for (const config of [cfg, { ...cfg, d: 40 }, { ...cfg, density: 'compact' as const }, { ...cfg, reach: 150 }]) for (const width of [46, 80]) for (const bank of banks) {
    const said = bankAnalysis(bank, width, config), whole = WardrobePlanner.analyze([{ width, items: bank.map(it => ({ ...it, x: 0 })) }], { ...config, w: width + 3.6 });
    assert.deepEqual(said, { valid: whole.valid, capacities: whole.capacities });
    assert.equal(bankAnalysis(unasked(bank), width, config), said, 'one answer for all who ask');
    assert.ok(Object.isFrozen(said) && Object.isFrozen(said.capacities));
    seen.add(JSON.stringify(said));
  }
  assert.ok(seen.size > 8, 'the banks do not all hold the same');
});

test('a Make report, its drawings and a door\'s facts follow a piece that is changed in place', () => {
  const offer = createSpecOffer(PLATFORM_STUDIO), room = starterLayouts(offer, true).find(r => r.item.spec.wardrobes?.length)!;
  const built = buildFromSpec({ ...room.item.spec, name: 'x' }, 'x', { offer });
  assert.ok(built.ok);
  const scene = createEditorMapper({ studioCtx: PLATFORM_STUDIO }).projectToScene(built.project)!;
  const { makeReport } = createMakeReport({ studioCtx: PLATFORM_STUDIO }), piece = scene.wardrobes[0]!;
  const read = (s: EditorScene) => unasked([makeReport(s), technicalDrawings(PLATFORM_STUDIO, drawingInputOf(s)), pieceDoorFacts(PLATFORM_STUDIO, drawingInputOf(s), piece.id)]);
  const said = [JSON.stringify(read(scene))];
  for (const change of [{ w: piece.state.w - 7 }, { d: piece.state.d - 5 }, { construction: { ...piece.state.construction, joints: 'cam' } }] as Partial<EditorState>[]) {
    Object.assign(piece.state, change);
    const now = read(scene);
    assert.deepEqual(now, read(unasked(scene)), JSON.stringify(change));
    said.push(JSON.stringify(now));
  }
  assert.equal(new Set(said).size, said.length, 'each change is seen');
});

test('the new piece a parameter is tried on is the one it finds by itself, whatever was asked before it', () => {
  const modules = [furnitureModule({}), furnitureModule({ product: 'kitchen' })], asked = PARAMETERS.filter((_, i) => i % 9 === 0);
  const together = withNewDesigns(() => PARAMETERS.flatMap(p => modules.map(m => [p.key, firstNewDesignFor(p, m, METHODS, PLATFORM_STUDIO)] as const)).filter(([key]) => asked.some(p => p.key === key)));
  const alone = asked.flatMap(p => modules.map(m => [p.key, firstNewDesignFor(p, m, METHODS, PLATFORM_STUDIO)] as const));
  assert.deepEqual(together, alone);
  assert.ok(alone.some(([, piece]) => piece) && alone.some(([, piece]) => !piece), 'some apply and some do not');
});
