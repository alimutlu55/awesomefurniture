import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { projectToScene, sceneToProject } from '../../src/application/projects/editor-mapper';
import type { EditorState } from '../../src/application/projects/editor-scene';
import { createEditorState } from '../../src/application/projects/editor-state';
import { activeCatalog, installCatalog } from '../../src/domain/catalog/active-catalog';
import { useInstalledItems } from '../../src/domain/catalog/installed-items';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { knownItems } from '../../src/domain/catalog/known-items';
import { BACK_THICKNESS } from '../../src/domain/make/back-parameters';
import { legacyDrawerBottomStock } from '../../src/domain/make/drawer-box';
import { makePiece } from '../../src/domain/make/make-parts';
import { createProject } from '../../src/domain/project/project';
import { createInitialDesign } from '../../src/domain/wardrobe/default-design';
import type { BusinessProfile } from '../../src/domain/catalog/business-profile';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { deserializeProject, serializeProject } from '../../src/infrastructure/serialization/project-codec';
import { alone } from './rule-fixtures';

/**
 * B72 with a business profile built here (its own file: it installs a catalog for the whole process). Joinery's oak gets
 * a 6 mm backing beside its 8 mm one; a later version of the profile adds another 6 mm oak backing before it, another
 * retires it. A design that saved its drawer bottom keeps it; a design saved before B72 has it picked as it is read.
 */
const joinery = JSON.parse(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
const own = joinery.collections.materials.own as { id: string }[];
const oakBacking = own.find(m => m.id === 'oak-backing')!;
const backing6 = { ...oakBacking, id: 'oak-backing-6', name: 'Atelier Oak backing 6mm', thicknessMm: 6 };
const backing6New = { ...oakBacking, id: 'oak-backing-6-new', name: 'Atelier Oak backing 6mm, new batch', thicknessMm: 6 };
// Sized before they are stamped, so joinery's wardrobe starting sizes are left out (as parameter-backs-catalog does).
const { wardrobeDefaultWidth: _w, wardrobeDefaultHeight: _h, ...parameters } = joinery.parameters;
const profileWith = (materials: object): BusinessProfile => deserializeBusinessProfile(JSON.stringify({
  ...joinery, parameters,
  collections: { ...joinery.collections, materials: {
    ...joinery.collections.materials,
    allow: [...joinery.collections.materials.allow, 'egger-f416-*', 'egger-h3157-*'], ...materials,
  } },
}));
const FIRST = profileWith({ own: [...own, backing6] });
const ADDED = profileWith({ own: [...own, backing6New, backing6] });
const RETIRED = profileWith({ own: [...own, backing6], retired: [...joinery.collections.materials.retired, 'b:joinery:oak-backing-6'] });
const ASSETS = 'https://assets.example/joinery/';
installCatalog({ business: 'joinery', profile: FIRST, assets: ASSETS });
/** A later version of the profile, as a later visit reads designs under it: its known items are the installed ones (what
 * `installCatalog` puts in place; one catalog installs per process). */
function install(profile: BusinessProfile) {
  const resolved = resolveCatalog(profile, { business: 'joinery', assets: ASSETS });
  assert.ok(resolved.ok);
  useInstalledItems(knownItems(resolved.catalog));
  return knownItems(resolved.catalog);
}

const BACKING_8 = 'b:joinery:oak-backing', BACKING_6 = 'b:joinery:oak-backing-6', BACKING_6_NEW = 'b:joinery:oak-backing-6-new';
const PALETTE_BACKING = 'egger-f416-st10-backing-6';
const drawers = { w: 160, h: 220, n: 2, secs: [[{ k: 'drawer', h: 20 }, { k: 'drawer', h: 20 }], [{ k: 'shelf', h: 40 }], [], [], [], []] };
const commands = (state: EditorState) => {
  const items = catalogPort(activeCatalog());
  return createDesignCommands(() => state, { report: message => assert.fail(message) }, { items, limits: items.limits });
};
const bottoms = (design: EditorState) => makePiece(alone(design), 1)!.boards.filter(b => b.name === 'Box bottom').map(b => b.decorId);
/** Saved under the first profile, reopened under `profile` (installed), as a later visit opens it. */
function reopen(design: EditorState, profile: BusinessProfile): EditorState {
  const json = serializeProject(sceneToProject(createProject('b72', 'Saved stocks'), {
    activeWardrobe: 1, nextWardrobeId: 2, wardrobes: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, state: design }],
  }), install(FIRST));
  return projectToScene(deserializeProject(json, install(profile)))!.wardrobes[0]!.state;
}
/** The saved bottom stays under a profile that adds a 6 mm stock before it and under one that retires it. */
function keepsBottom(design: EditorState, saved: string) {
  assert.equal(design.materials?.drawerBottomDecorId, saved);
  for (const [name, profile] of [['added', ADDED], ['retired', RETIRED]] as const) {
    const reopened = reopen(design, profile);
    assert.equal(reopened.materials?.drawerBottomDecorId, saved, `${name}: opens with its saved bottom`);
    const cut = bottoms(reopened);
    assert.ok(cut.length > 0, 'the drawers have bottoms');
    assert.deepEqual(new Set(cut), new Set([saved]), `${name}: every drawer bottom is cut from the saved stock`);
  }
  install(FIRST);
}

test('saved stocks · the backing chosen in the Finish panel saves its 6 mm bottom, which no later stock moves', () => {
  install(FIRST);
  const state = { ...createEditorState(), ...drawers } as EditorState;
  assert.equal(commands(state).setDecor('backing', BACKING_8), true);
  assert.equal(state.materials?.backingDecorId, BACKING_8);
  assert.deepEqual(new Set(bottoms(state)), new Set([BACKING_6]));
  // Today's read-time pick would move to the stock added before it: the saved one does not.
  install(ADDED);
  assert.equal(legacyDrawerBottomStock(BACKING_8), BACKING_6_NEW);
  keepsBottom(state, BACKING_6);
});

test('saved stocks · a designer palette saves its backing’s bottom', () => {
  install(FIRST);
  const plain = { ...createEditorState(), ...createInitialDesign(), ...drawers, materials: undefined, construction: undefined } as EditorState;
  assert.equal(commands(plain).applyDesignerPalette('warm-japandi'), true);
  assert.equal(plain.materials?.backingDecorId, PALETTE_BACKING);
  keepsBottom(plain, PALETTE_BACKING);

  // A stock-backed piece takes the palette through applyBoardMaterial, and saves the bottom the same way.
  const backed = { ...createEditorState(), ...createInitialDesign(), ...drawers,
    materials: { ...createInitialDesign().materials!, carcassDecorId: 'egger-f416-st10', frontDecorId: 'egger-h3157-st12', linkedDecors: false },
    construction: { joints: 'confirmat', back: 'nailed', panelThicknessMm: 18, stockBacked: ['carcass'] } } as EditorState;
  assert.equal(commands(backed).applyDesignerPalette('warm-japandi'), true);
  assert.equal(backed.materials?.backingDecorId, PALETTE_BACKING);
  keepsBottom(backed, PALETTE_BACKING);
});

test('saved stocks · the back thickness saves the new backing with its bottom', () => {
  install(FIRST);
  const state = { ...createEditorState(), ...drawers } as EditorState;
  assert.equal(commands(state).setDecor('backing', BACKING_6), true);
  assert.equal(state.materials?.drawerBottomDecorId, BACKING_6);
  const offered = catalogPort(activeCatalog()).offered('materials').map(entry => entry.item);
  const thicker = BACK_THICKNESS.assign!(state, 8, { materials: offered }) as EditorState;
  assert.equal(thicker.materials?.backingDecorId, BACKING_8);
  assert.equal(thicker.construction?.backThicknessMm, 8);
  keepsBottom(thicker, BACKING_6);
});

test('saved stocks · a design saved before B72 opens and keeps today’s pick (legacyDrawerBottomStock)', () => {
  install(FIRST);
  const state = { ...createEditorState(), ...drawers } as EditorState;
  assert.equal(commands(state).setDecor('backing', BACKING_8), true);
  const { drawerBottomDecorId: _saved, ...before } = state.materials!;
  const old = { ...state, materials: before };
  const reopened = reopen(old, FIRST);
  assert.equal(reopened.materials?.drawerBottomDecorId, undefined);
  assert.equal(legacyDrawerBottomStock(BACKING_8), BACKING_6);
  assert.deepEqual(new Set(bottoms(reopened)), new Set([legacyDrawerBottomStock(BACKING_8)]));
  // The legacy path reads the installed catalog as the design is read: a stock added before it moves it, as before B72.
  const moved = reopen(old, ADDED);
  assert.deepEqual(new Set(bottoms(moved)), new Set([BACKING_6_NEW]));
  install(FIRST);
});

test('saved stocks · a saved bottom must be a stock of the backing’s family', () => {
  install(FIRST);
  const state = { ...createEditorState(), ...drawers } as EditorState;
  assert.equal(commands(state).setDecor('backing', BACKING_8), true);
  const wrong = { ...state, materials: { ...state.materials!, drawerBottomDecorId: PALETTE_BACKING } };
  assert.throws(() => reopen(wrong, FIRST), /Drawer bottom stock must belong to the backing material family/);
  install(FIRST);
});
