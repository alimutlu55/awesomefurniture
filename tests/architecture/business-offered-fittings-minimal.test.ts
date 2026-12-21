import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import assert from 'node:assert/strict';
import { PLATFORM_OFFER } from './platform-offer';
import { checkSpec } from '../../src/app/agent-api';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { createEditorState } from '../../src/application/projects/editor-state';
import type { EditorState } from '../../src/application/projects/editor-scene';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { furnitureOffer } from '../../src/domain/furniture/furniture-offer';
import { PIECE_PRESETS } from '../../src/domain/furniture/piece-presets';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { generateDesignedLayouts } from '../../src/domain/planner/wardrobe-composer';
import { SELECTION_RULES } from '../../src/domain/planner/selection-config';
import { createPresetDesign } from '../../src/domain/wardrobe/default-design';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';
import { platformStudio } from '../../src/domain/catalog/studio-context';
import { studioContext } from '../../src/domain/catalog/studio-context';
import { createEditorMapper } from '../../src/application/projects/editor-mapper';
import { createProject } from '../../src/domain/project/project';
import { createAddSuggestions } from '../../src/presentation/editor/add-suggestions.js';
import { createItemTypeChoices } from '../../src/presentation/editor/item-type-choices';
import { MODS } from '../../src/domain/wardrobe/catalog.js';
import { fitting } from '../../src/domain/wardrobe/fittings';
const installedPort = () => catalogPort(testCatalog);

/** B23 with minimal installed: it offers nine wardrobe fittings, so Add item, a fitting's type menu, the add command and
 * Auto design keep to them, and a saved design holding another still opens and edits (own file: it installs a catalog
 * for the whole process). */
const text = readFileSync(new URL('../fixtures/businesses/minimal.json', import.meta.url), 'utf8');
const testCatalog = catalogFromSource({ business: 'minimal', profile: deserializeBusinessProfile(text) });
const testKnown = studioContext(testCatalog);
const { offersItemType } = createItemTypeChoices({ studioCtx: testKnown });
const offer = furnitureOffer(catalogPort(testCatalog));
const options = { fittings: offer.fittingLimit, items: catalogPort(testCatalog), limits: catalogPort(testCatalog).limits };
const LEFT_OUT = ['pants', 'basket', 'lift'];

const wardrobe = (w: number): EditorState => {
  const state = createEditorState(installedPort());
  state.w = w;
  state.n = Math.max(1, Math.min(state.n, createWardrobeGeometry(testKnown, () => state).maxN()));
  return state;
};
const kindsIn = (proposals: readonly { sections: readonly { items: readonly { k: string }[] }[] }[]) =>
  new Set(proposals.flatMap(p => p.sections.flatMap(s => s.items.map(it => it.k))));

test('minimal · Auto design plans a wardrobe and a storage piece with none of the fittings it leaves out', () => {
  const pieces = [
    ...[200].map(w => ({ what: `${w} cm wardrobe`, state: wardrobe(w) })),
    ...PIECE_PRESETS.slice(0, 1).map(preset => ({ what: preset.id, state: { ...createEditorState(installedPort()), ...createPresetDesign(testKnown, preset.id) } as EditorState })),
  ];
  for (const { what, state } of pieces) {
    const cfg = createWardrobeGeometry(testKnown, () => state, undefined, options).plannerConfig();
    assert.deepEqual(cfg.fittings, offer.fittingLimit, what);
    const proposals = generateDesignedLayouts(testKnown, cfg), kinds = kindsIn(proposals);
    // A piece shallower than Auto design's rules allow (wall shelves, a mirror cabinet) gets none, as on the platform.
    if (state.d * 10 < SELECTION_RULES.minDepth) { assert.equal(proposals.length, 0, what); continue; }
    assert.ok(proposals.length >= 1, `${what}: no proposal`);
    for (const kind of LEFT_OUT) assert.ok(!kinds.has(kind), `${what} holds ${kind}`);
  }
});

test('minimal · bay autofill on a 200 cm wardrobe places none of them either', () => {
  const state = wardrobe(200);
  state.n = 2;
  state.profile.needs = { ...state.profile.needs, pants: 12 } as never;
  const commands = createDesignCommands(testKnown, () => state, {}, options);
  for (let i = 0; i < state.n; i++) commands.autofill(i);
  const kinds = new Set<string>(state.secs.flat().map(it => it.k));
  assert.ok(kinds.size > 0, 'autofill placed something');
  for (const kind of LEFT_OUT) assert.ok(!kinds.has(kind), `autofill placed ${kind}`);
});

const NINE = ['Hanging rail', 'Long hang', 'Drawer', 'Shelf', 'Shoe rack', 'Shoe pull-out', 'Upper boxes', 'Folded shelf', 'Small-item drawer'];
const nameOf = (k: string) => k === 'divider' ? 'Divider' : fitting(k)?.menu?.label ?? MODS[k as keyof typeof MODS].n;
/** What a fitting's type menu and the toolbar's replacements offer for the selected fitting. */
const typeMenu = (state: EditorState) => Object.keys(MODS).filter(k => k !== 'void' && offersItemType(state, k, offer.offersFitting)).map(nameOf);

test('minimal · Add item for the first bay of a new 200 cm wardrobe: its nine fittings and the Divider', () => {
  const state = wardrobe(200);
  state.sel = 0;
  state.space = null;
  const { list } = createAddSuggestions(testKnown, () => state, createWardrobeGeometry(testKnown, () => state, undefined, options), offer.offersFitting).addSuggestions();
  const cards = list.filter(card => !('possession' in card)).map(card => nameOf(card.k));
  assert.deepEqual([...cards].sort(), [...NINE, 'Divider'].sort());
  for (const name of ['Trouser pull-out', 'Pull-out basket', 'Pull-down rail']) assert.ok(!cards.includes(name), name);
  // On the platform the same space offers them.
  const platform = createAddSuggestions(testKnown, () => state, createWardrobeGeometry(testKnown, () => state), PLATFORM_OFFER.offersFitting).addSuggestions().list.map(card => card.k);
  for (const kind of LEFT_OUT) assert.ok(platform.includes(kind), kind);
});

test('minimal · changing a fitting\'s type offers the same nine; pants cannot be added', () => {
  const state = wardrobe(200);
  const commands = createDesignCommands(testKnown, () => state, { report: message => said.push(message) }, options), said: string[] = [];
  state.sel = 0;
  state.secs[0] = [];
  commands.addMod('drawer');
  assert.equal(state.secs[0]!.length, 1);
  state.item = 0;
  assert.deepEqual([...typeMenu(state)].sort(), [...NINE].sort());
  const before = JSON.stringify(state);
  commands.addMod('pants');
  assert.equal(JSON.stringify(state), before, 'the design is unchanged');
  assert.deepEqual(said, ['Trouser pull-out is not offered here']);
  assert.equal(commands.editItem(0, 0, { kind: 'pants' }), false, 'a drawer cannot become a trouser pull-out');
  assert.equal(state.secs[0]![0]!.k, 'drawer');
});

test('minimal · a saved design holding a trouser rack opens, edits, saves and reopens with it', () => {
  const saved = wardrobe(200);
  saved.n = 2;
  saved.secs[0] = [{ k: 'pants', h: 75, purpose: 'pants' } as never];
  saved.secs[1] = [];
  const scene = { wardrobes: [{ id: 1, name: 'Wardrobe 1', x: 0, y: 0, z: 0, angle: 0, state: saved }], activeWardrobe: 1, nextWardrobeId: 2 };
  const json = createProjectCodec({ studioCtx: platformStudio() }).serializeProject(createEditorMapper({ studioCtx: testKnown }).sceneToProject(createProject('saved', 'Saved'), scene as never));
  const known = studioContext(testCatalog);
  const { projectToScene, sceneToProject } = createEditorMapper({ studioCtx: known });
  const { deserializeProject } = createProjectCodec({ studioCtx: known });
  const opened = projectToScene(deserializeProject(json))!, state = opened.wardrobes[0]!.state as EditorState;
  assert.equal(state.secs[0]![0]!.k, 'pants');
  // Its type menu shows Trouser pull-out as the current type, beside the nine offered.
  state.sel = 0;
  state.item = 0;
  assert.deepEqual([...typeMenu(state)].sort(), [...NINE, 'Trouser pull-out'].sort());
  // It edits: a shelf (a shelf board) beside it in the next bay, and the rack keeps its kind on an edit.
  const commands = createDesignCommands(known, () => state, {}, options), boards = state.dividers.length;
  state.sel = 1;
  state.item = -1;
  commands.addMod('shelf');
  assert.equal(state.dividers.length, boards + 1, 'a shelf is added beside it');
  assert.notEqual(commands.editItem(0, 0, { kind: 'pants' }), false, 'the rack keeps its kind on an edit');
  const reopened = projectToScene(deserializeProject(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(sceneToProject(createProject('saved', 'Saved'), opened))))!;
  const again = reopened.wardrobes[0]!.state;
  assert.equal(again.secs[0]![0]!.k, 'pants');
  assert.equal(again.dividers.length, boards + 1);
});

test('minimal · the agent API refuses an attic wardrobe at its shape', () => {
  const { result } = checkSpec(testCatalog, { specVersion: 1, wardrobes: [{ width: 200, shape: 'attic' }] });
  assert.deepEqual(result.ok ? [] : result.problems.map(p => p.path), ['wardrobes[0].shape']);
  assert.equal(checkSpec(testCatalog, { specVersion: 1, wardrobes: [{ width: 200 }] }).result.ok, true);
});
