import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createDesignCommands } from '../../src/furniture/application/commands/design-commands';
import type { EditorState } from '../../src/editing/application/projects/editor-scene';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { cabinetBoards } from '../../src/furniture/domain/boards/cabinet-boards';
import { CARCASS_THICKNESS } from '../../src/furniture/domain/boards/board-parameters';
import { legacyDrawerBottomStock } from '../../src/furniture/domain/boards/drawer-box';
import { makePiece } from '../../src/build/domain/make-parts';
import { resolveMaterials } from '../../src/catalogue/domain/materials/configured-materials';
import { decorCatalog } from '../../src/catalogue/domain/materials/decor-catalog';
import { designerPalettes } from '../../src/catalogue/domain/materials/designer-palettes';
import { stocksOf } from '../../src/catalogue/domain/materials/material-stocks';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { parameterDesigns } from '../fixtures/parameter-designs';
import { alone } from './rule-fixtures';

/**
 * B72 on the public app: for every platform design (parameter-designs.ts), saving the drawer bottom's stock and a
 * part's stock gives the same decor ids as the read-time pick they replace, board by board (Make's parts with the drawer
 * boxes, and the drawings' boards). On the platform the offered stocks are the known ones, so the saved stock is the
 * one today's pick gives.
 */
const items = studioContext(platformCatalog());
const offered = items.offered('materials').map(entry => entry.item);
const commands = (state: EditorState) => createDesignCommands(PLATFORM_STUDIO, () => state, {}, { fittings: undefined, items, limits: items.limits });
/** Every board's decor: Make's parts (drawer boxes included) and the drawings' boards. */
const ids = (design: EditorDesign) => [
  ...(makePiece(PLATFORM_STUDIO, alone(design), 1)?.boards ?? []).map(b => `${b.name}:${b.decorId}`),
  ...cabinetBoards(PLATFORM_STUDIO, design).map(b => `${b.name}:${b.decorId}`),
];
const withoutBottom = (design: EditorDesign): EditorDesign => {
  const { drawerBottomDecorId: _saved, ...materials } = resolveMaterials(design);
  return { ...design, materials };
};
const designs = Object.entries(parameterDesigns());

test('saved stocks · platform designs as they are: nothing saved, the same boards', () => {
  for (const [key, design] of designs) {
    assert.equal(design.materials?.drawerBottomDecorId, undefined, key);
    const bottoms = makePiece(PLATFORM_STUDIO, alone(design), 1)?.boards.filter(b => b.name === 'Box bottom') ?? [];
    const backing = resolveMaterials(design).backingDecorId;
    if (backing) for (const b of bottoms) assert.equal(b.decorId, legacyDrawerBottomStock(PLATFORM_STUDIO, backing), key);
  }
});

test('saved stocks · platform designs: a saved drawer bottom is the stock today’s pick gives', t => {
  let saved = 0, withDrawers = 0;
  for (const [key, design] of designs) {
    const backing = stocksOf(decorCatalog, resolveMaterials(design).carcassDecorId, 'backing')[0];
    const choices: (readonly [string, (state: EditorState) => boolean])[] = [
      ...(backing ? [[`backing ${backing.id}`, (state: EditorState) => commands(state).setDecor('backing', backing.id)]] as const : []),
      ...designerPalettes.map(p => [`palette ${p.id}`, (state: EditorState) => commands(state).applyDesignerPalette(p.id)] as const),
    ];
    for (const [what, apply] of choices) {
      const state = structuredClone(design) as EditorState;
      if (!apply(state) || !state.materials?.backingDecorId) continue;
      const m = state.materials;
      assert.equal(m.drawerBottomDecorId, legacyDrawerBottomStock(PLATFORM_STUDIO, m.backingDecorId!), `${key} · ${what}`);
      assert.deepEqual(ids(state), ids(withoutBottom(state)), `${key} · ${what}: the same boards as the read-time pick`);
      saved++;
      if (makePiece(PLATFORM_STUDIO, alone(state), 1)?.boards.some(b => b.name === 'Box bottom')) withDrawers++;
    }
  }
  t.diagnostic(`${designs.length} designs: ${saved} saved bottoms, ${withDrawers} on pieces with drawers`);
  assert.ok(saved > 100 && withDrawers > 0, `${saved} saved bottoms, ${withDrawers} on pieces with drawers`);
});

test('saved stocks · platform designs: a part’s saved stock is the stock today’s pick gives', t => {
  // The platform makes its carcass boards in 18 mm only: a part at another thickness has no stock to save, and making
  // its carcass stock-backed is refused, as setting such a part on a stock-backed piece is. At 18 mm it saves the
  // carcass's own stock, which is what the drawings read for it today.
  let parts = 0;
  for (const [key, design] of designs) {
    if (![...design.dividers, ...design.secs.flat()].some(p => p.thicknessMm !== undefined && !p.decorId)) continue;
    let reason: string | undefined;
    assert.equal(CARCASS_THICKNESS.assign!(design, 18, PLATFORM_STUDIO, { materials: offered, onReject: r => { reason = r; } }), null, key);
    assert.equal(reason, 'missing-stock', key);
    const at18 = (d: EditorDesign): EditorDesign => ({ ...d,
      dividers: d.dividers.map(p => p.thicknessMm === undefined ? p : { ...p, thicknessMm: 18 }),
      secs: d.secs.map(sec => sec.map(p => p.thicknessMm === undefined ? p : { ...p, thicknessMm: 18 })) });
    const backed = CARCASS_THICKNESS.assign!(at18(design), 18, PLATFORM_STUDIO, { materials: offered });
    assert.ok(backed, key);
    const saved = [...backed.dividers, ...backed.secs.flat()].filter(p => p.thicknessMm !== undefined);
    assert.ok(saved.length > 0 && saved.every(p => p.decorId === resolveMaterials(backed).carcassDecorId), `${key}: its parts save their stock`);
    const unsaved: EditorDesign = { ...backed,
      dividers: backed.dividers.map(({ decorId: _d, ...p }) => p),
      secs: backed.secs.map(sec => sec.map(({ decorId: _d, ...p }) => p)) };
    assert.deepEqual(ids(backed), ids(unsaved), `${key}: the same boards as the read-time pick`);
    parts += saved.length;
  }
  t.diagnostic(`${parts} parts saved their stock`);
  assert.ok(parts > 0);
});
