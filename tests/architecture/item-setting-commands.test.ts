import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createEditorModel } from '../../src/ideas/application/projects/session-start';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import { studioContext, type StudioContext } from '../../src/catalogue/domain/studio-context';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import type { BusinessProfile } from '../../src/setup/domain/business-profile';
import { designerPalettes } from '../../src/catalogue/domain/materials/designer-palettes';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { changeCollections, completeProfile } from '../helpers/complete-profile';
const platformPort = studioContext(platformCatalog());

/**
 * B68: every command that sets an item id keeps to `offeredItem`. Each one in the table is called with an id the
 * business knows but does not offer (it returns false, says "… is not offered here." and leaves the design as it was),
 * then with one it offers (taken). A guard fails when a command whose name says it sets an item is not in the table.
 */
const profileOf = (name: string): BusinessProfile =>
  deserializeBusinessProfile(readFileSync(new URL(`../fixtures/businesses/${name}.json`, import.meta.url), 'utf8'));
const portOf = (business: string, profile: BusinessProfile): StudioContext => {
  const resolved = resolveCatalog(profile, { business, assets: `/businesses/${business}/` });
  if (resolved.ok === false) throw new Error(resolved.problems.map(p => `${p.path}: ${p.message}`).join(', '));
  return studioContext(resolved.catalog);
};
/** Minimal, which narrows styles, handles, handle finishes, materials and sliding leaf builds, narrowed further to two overlays and one
 * accessory finish so that every collection a command sets has an item that is known and not offered. */
const minimal = (() => {
  const profile = changeCollections(profileOf('minimal'), {
    'front-overlays': { allow: ['full', 'inset'] },
    'accessory-finishes': { allow: ['anodized_champagne', 'brushed_steel'] },
  });
  return portOf('minimal', profile);
})();
/** The platform without Anodized champagne handles, and the one without slab fronts: every palette's decors are offered,
 * and Porcelain & Oak's handle finish in the first, every palette's front style in the second, are not. */
const platformWith = (business: string, collections: object) =>
  portOf(business, { ...profileOf('minimal'), collections: completeProfile({ collections }).collections });
const noChampagne = platformWith('no-champagne', { 'handle-finishes': { allow: ['matte_black', 'brushed_brass', 'handleless_tip_on'] } });
const noSlab = platformWith('no-slab', { 'front-styles': { allow: ['shaker', 'profiled', 'rail'], defaults: { fronts: { wardrobe: 'shaker', kitchen: 'shaker' } } } });
/** Minimal with aluminium frames (B83), on the bottom-running tracks only, split as one or two panels: a frame goes on,
 * and a top-hung gear and a three-panel split are known and not offered. */
const framed = (() => {
  const profile = changeCollections(profileOf('minimal'), {
    'sliding-leaf-builds': undefined,
    'sliding-systems': { allow: ['double-track', 'triple-track'] },
    'panel-layouts': { allow: ['one', 'two'] },
  });
  return portOf('framed', profile);
})();

interface World {
  readonly state: EditorDesign;
  readonly scene: EditorScene;
  readonly design: ReturnType<typeof createDesignCommands>;
  readonly sceneCommands: ReturnType<typeof createSceneCommands>;
  readonly said: string[];
}
/** A hinged 2-bay wardrobe with a drawer in its first bay, its design and scene commands over `items`. */
function world(items: StudioContext): World {
  const model = createEditorModel(platformPort), said: string[] = [];
  const state = model.activeCabinet().state;
  Object.assign(state, { doors: 'hinged', n: 2 });
  state.secs[0] = [{ k: 'drawer', h: 22 }] as never;
  const report = (message: string) => { said.push(message); };
  return {
    state, scene: model.scene, said,
    design: createDesignCommands(PLATFORM_STUDIO, () => model.activeCabinet(), { report }, { fittings: undefined, items, limits: items.limits }),
    sceneCommands: createSceneCommands(() => model.scene, { report, studioCtx: items }),
  };
}

type Call = (w: World) => unknown;
interface Row {
  /** The command's name as the design or scene commands give it. */
  readonly name: string;
  readonly setup?: Call;
  /** Called with an id the business knows and does not offer. */
  readonly refused: Call;
  /** Called with an id it offers. */
  readonly taken: Call;
  /** Where `taken` is tried: minimal, or the platform where minimal offers nothing the command could take. */
  readonly takenOn?: 'platform';
  /** The catalog both are tried under, when not minimal. */
  readonly on?: StudioContext;
}
const sliding = (w: World) => { assert.ok(w.design.setSlidingDoors({}), 'sliding doors go on'); };
const panels = (w: World) => {
  assert.ok(w.design.setSlidingDoors({ build: 'aluminium' }), 'an aluminium frame goes on');
  assert.ok(w.design.setSlidingPanels(0, 'two'), 'its first leaf is split');
};
const cabinet = (w: World) => w.scene.wardrobes[0]!;
const CHAMPAGNE = 'porcelain-oak', BLACK = 'light-oak-angora';

/** Every command that sets an item id. A new one joins this table, and with it the check. */
const TABLE: readonly Row[] = [
  { name: 'setFrontStyle', refused: w => w.design.setFrontStyle('slab'), taken: w => w.design.setFrontStyle('shaker') },
  { name: 'setFrontOverlay', setup: w => w.design.setFrontStyle('shaker'), refused: w => w.design.setFrontOverlay('half'), taken: w => w.design.setFrontOverlay('inset') },
  { name: 'setLeafStyle', refused: w => w.design.setLeafStyle('0.0.0', 'slab'), taken: w => w.design.setLeafStyle('0.0.0', 'shaker') },
  { name: 'setLeafHandle', refused: w => w.design.setLeafHandle('0.0.0', { kind: 'bar' }), taken: w => w.design.setLeafHandle('0.0.0', { kind: 'knob' }) },
  { name: 'setLeafHandle (finish)', refused: w => w.design.setLeafHandle('0.0.0', { finish: 'brushed_brass' }), taken: w => w.design.setLeafHandle('0.0.0', { finish: 'matte_black' }) },
  { name: 'setLeafDecor', refused: w => w.design.setLeafDecor('0.0.0', 'egger-h3170-st12'), taken: w => w.design.setLeafDecor('0.0.0', 'kronospan-k7166-bs') },
  { name: 'setDecor', refused: w => w.design.setDecor('fronts', 'egger-h3170-st12'), taken: w => w.design.setDecor('fronts', 'kronospan-k7166-bs') },
  { name: 'setOwnDecor', refused: w => w.design.setOwnDecor('fronts', 'egger-h3170-st12'), taken: w => w.design.setOwnDecor('fronts', 'kronospan-k7166-bs') },
  { name: 'applyDesignerPalette', refused: w => w.design.applyDesignerPalette(designerPalettes[0]!.id), taken: w => w.design.applyDesignerPalette(designerPalettes[0]!.id), takenOn: 'platform' },
  { name: 'applyDesignerPalette (handle finish)', on: noChampagne, refused: w => w.design.applyDesignerPalette(CHAMPAGNE), taken: w => w.design.applyDesignerPalette(BLACK) },
  { name: 'applyDesignerPalette (front style)', on: noSlab, refused: w => w.design.applyDesignerPalette(BLACK), taken: w => w.design.applyDesignerPalette(BLACK), takenOn: 'platform' },
  { name: 'setFinish', refused: w => w.design.setFinish('White'), taken: w => w.design.setFinish('White'), takenOn: 'platform' },
  { name: 'setHandle', refused: w => w.design.setHandle('bar'), taken: w => w.design.setHandle('knob') },
  { name: 'setHandleFinish', refused: w => w.design.setHandleFinish('brushed_brass'), taken: w => w.design.setHandleFinish('matte_black') },
  { name: 'setAccessoryFinish', refused: w => w.design.setAccessoryFinish('matte_black'), taken: w => w.design.setAccessoryFinish('brushed_steel') },
  { name: 'setSlidingLeafDecor', setup: sliding, refused: w => w.design.setSlidingLeafDecor(0, 'egger-h3170-st12'), taken: w => w.design.setSlidingLeafDecor(0, 'kronospan-k7166-bs') },
  { name: 'setSlidingDoors (build)', setup: sliding, refused: w => w.design.setSlidingDoors({ build: 'aluminium' }), taken: w => w.design.setSlidingDoors({ build: 'aluminium' }), takenOn: 'platform' },
  { name: 'setSlidingDoors (carriage)', on: framed, setup: sliding, refused: w => w.design.setSlidingDoors({ carriage: 'top' }), taken: w => w.design.setSlidingDoors({ carriage: 'top' }), takenOn: 'platform' },
  { name: 'setSlidingPanels', on: framed, setup: panels, refused: w => w.design.setSlidingPanels(0, 'three', true), taken: w => w.design.setSlidingPanels(0, 'one', true) },
  { name: 'setSlidingPanelDecor', on: framed, setup: panels, refused: w => w.design.setSlidingPanelDecor(0, 0, 'egger-h3170-st12'), taken: w => w.design.setSlidingPanelDecor(0, 0, 'kronospan-k7166-bs') },
  { name: 'editItem (decor)', refused: w => w.design.editItem(0, 0, { decor: 'egger-h3170-st12' }), taken: w => w.design.editItem(0, 0, { decor: 'kronospan-k7166-bs' }) },
  { name: 'setCabinetFinish', refused: w => w.sceneCommands.setCabinetFinish(cabinet(w), 'fronts', 'egger-h3170-st12'), taken: w => w.sceneCommands.setCabinetFinish(cabinet(w), 'fronts', 'kronospan-k7166-bs') },
  { name: 'setAllHandleFinish', refused: w => w.sceneCommands.setAllHandleFinish('brushed_brass'), taken: w => w.sceneCommands.setAllHandleFinish('matte_black') },
  { name: 'setAllHandles', refused: w => w.sceneCommands.setAllHandles('bar'), taken: w => w.sceneCommands.setAllHandles('knob') },
  { name: 'paintAllDecor', refused: w => w.sceneCommands.paintAllDecor('fronts', 'egger-h3170-st12'), taken: w => w.sceneCommands.paintAllDecor('fronts', 'kronospan-k7166-bs') },
  { name: 'paintAllPalette', on: noChampagne, refused: w => w.sceneCommands.paintAllPalette(CHAMPAGNE), taken: w => w.sceneCommands.paintAllPalette(BLACK) },
  { name: 'paintPiece', on: noChampagne, refused: w => w.sceneCommands.paintPiece(cabinet(w).id, { kind: 'palette', id: CHAMPAGNE }), taken: w => w.sceneCommands.paintPiece(cabinet(w).id, { kind: 'palette', id: BLACK }) },
  { name: 'paintSomePieces', refused: w => w.sceneCommands.paintSomePieces([cabinet(w).id], { kind: 'palette', id: BLACK }), taken: w => w.sceneCommands.paintSomePieces([cabinet(w).id], { kind: 'handleFinish', finish: 'matte_black' }) },
  { name: 'paintEveryPiece', refused: w => w.sceneCommands.paintEveryPiece({ kind: 'handleFinish', finish: 'brushed_brass' }), taken: w => w.sceneCommands.paintEveryPiece({ kind: 'handleFinish', finish: 'matte_black' }) },
  { name: 'setAllAccessoryFinish', refused: w => w.sceneCommands.setAllAccessoryFinish('matte_black'), taken: w => w.sceneCommands.setAllAccessoryFinish('brushed_steel') },
];

const look = (w: World) => JSON.stringify(w.scene);

for (const row of TABLE) {
  test(`${row.name} refuses an id the business knows and does not offer, and takes one it offers`, () => {
    const w = world(row.on ?? minimal);
    row.setup?.(w);
    const before = look(w), heard = w.said.length;
    assert.ok(!row.refused(w), `${row.name}: a known id that is not offered was taken`);
    assert.equal(look(w), before, `${row.name}: the design changed on a refusal`);
    assert.ok(w.said.slice(heard).some(m => / is not offered here\.$/.test(m)), `${row.name}: no "… is not offered here." was said (${w.said.slice(heard).join(' | ')})`);
    const t = world(row.takenOn === 'platform' ? platformPort : row.on ?? minimal);
    row.setup?.(t);
    const was = look(t);
    assert.ok(row.taken(t), `${row.name}: an offered id was refused (${t.said.join(' | ')})`);
    assert.notEqual(look(t), was, `${row.name}: an offered id changed nothing`);
  });
}

const SETS_AN_ITEM = /^(set|paint).*(Decor|Style|Overlay|Handles?|Finish|Palette)$|^applyDesignerPalette$|^paint(Piece|SomePieces|EveryPiece)$|^setSliding(Doors|Panels)$/;
test('every design and scene command whose name says it sets an item is in the table', () => {
  const w = world(platformPort), named = new Set(TABLE.map(row => row.name.replace(/ \(.*\)$/, '')));
  // The guard names what the table holds: each row's command (before any "(…)") matches it, or the guard misses its kin.
  for (const row of TABLE) if (!row.name.startsWith('editItem')) assert.match(row.name.replace(/ \(.*\)$/, ''), SETS_AN_ITEM, row.name);
  const missing = [...Object.keys(w.design), ...Object.keys(w.sceneCommands)].filter(name => SETS_AN_ITEM.test(name) && !named.has(name));
  assert.deepEqual(missing, [], `item-setting commands missing from the walk: ${missing.join(', ')}`);
});

test('clearing a choice (null) is never refused', () => {
  const w = world(minimal);
  assert.ok(w.design.setLeafDecor('0.0.0', null));
  assert.ok(w.design.setLeafStyle('0.0.0', null));
  assert.ok(w.design.setLeafHandle('0.0.0', null));
});

test('joinery: a retired material is refused the same way; its own and offered ones are taken', () => {
  const w = world(portOf('joinery', profileOf('joinery'))), before = look(w);
  assert.equal(w.design.setLeafDecor('0.0.0', 'kronospan-5981-bs'), false);
  assert.equal(look(w), before);
  assert.match(w.said.at(-1) ?? '', / is not offered here\.$/);
  assert.ok(w.design.setLeafDecor('0.0.0', 'egger-h3170-st12'));
  assert.ok(w.design.setLeafHandle('0.0.0', { kind: 'b:joinery:oak-bar' as never }));
});
