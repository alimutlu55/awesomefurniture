import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultMaterials } from '../../src/catalogue/domain/materials/configured-materials';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { materialSchedule } from '../../src/documents/domain/material-schedule';
import { placePieces } from '../../src/layout/domain/room-pieces';
import type { DesignFronts } from '../../src/furniture/domain/wardrobe/front-styles';
import { renderFittings } from './front-style-probe';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { makePiece } from '../../src/build/domain/make-parts';
import { hardwareList } from '../../src/build/domain/drawings/hardware-list';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';

const platform = studioContext(platformCatalog());

/** Every reader of a front's style reads the made one (madeStyle): the material schedule, 3D, Make and the lists. */

const wardrobe = (fronts: DesignFronts | undefined, frontDecorId = 'egger-u702-st9', frontProfile?: 'slab' | 'micro_shaker') => {
  const design = { ...createEditorState(platform), w: 100, doors: 'hinged' as const, ...(fronts ? { fronts } : {}) };
  design.materials = { ...defaultMaterials(), frontDecorId, linkedDecors: false, ...(frontProfile ? { frontProfile } : {}) };
  return design;
};
const styleRows = (design: EditorDesign) => materialSchedule(PLATFORM_STUDIO, placePieces(PLATFORM_STUDIO, { pieces: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, design }] }))
  .flatMap(t => t.rows).filter(r => r[1] === 'Front style').map(r => [r[2], r[4]]);

test('the material schedule lists the made style, not the saved frontProfile', () => {
  assert.deepEqual(styleRows(wardrobe({ style: 'shaker' })),
    [['Shaker 65/6', '65mm stiles and 65mm rails framing a 6mm recessed centre panel on every door and drawer front; preserve the configured door outlines.']]);
  assert.deepEqual(styleRows(wardrobe(undefined, 'egger-u702-st9', 'micro_shaker')).map(r => r[0]), ['Shaker 65/6'], 'a design saved before styles');
  assert.deepEqual(styleRows(wardrobe({ style: 'shaker' }, 'egger-h1318-st10')), [], 'a decor Shaker is not made in: slabs');
  assert.deepEqual(styleRows(wardrobe({ style: 'shaker', overlay: 'full' }, 'egger-h1318-st10', 'micro_shaker')), [], 'nor by its legacy profile');
  assert.deepEqual(styleRows(wardrobe({ style: 'rail' })).map(r => r[0]), ['Handle rail 30/20']);
  assert.deepEqual(styleRows(wardrobe({ leaves: { '0.0.0': { style: 'profiled' } } })).map(r => r[0]), ['Profiled edge 10'], 'a leaf\'s own style');
  assert.deepEqual(styleRows(wardrobe(undefined)), [], 'a plain slab has no row');
});

// A drawer unit: the fronts its fittings own are drawn by the fitting renderer (its doors by the door renderer, as a
// wardrobe's: front-style-agreement.test.ts).
const kitchenUnit = (style: string | undefined, frontDecorId = 'egger-u702-st9') => {
  const unit = createKitchenDesign(PLATFORM_STUDIO, 'base', 'drawers');
  unit.materials = { ...defaultMaterials(), ...unit.materials, frontDecorId };
  if (style) unit.fronts = { style: style as never };
  return unit;
};
const one = (design: EditorDesign) => ({ pieces: [{ id: 1, name: 'K', x: 0, y: 0, z: 0, angle: 0, design }] });

test('kitchen fronts are drawn in their made style; a handle-rail kitchen has no handle in 3D or Make, and its profiles listed', () => {
  const plain = renderFittings(kitchenUnit(undefined)), shaker = renderFittings(kitchenUnit('shaker')), rail = renderFittings(kitchenUnit('rail'));
  assert.equal(plain.styled, 0, 'slab fronts are boxes');
  assert.ok(shaker.styled > 0 && shaker.styled === renderFittings(kitchenUnit('profiled')).styled, 'every front drawn from its style\'s numbers');
  assert.equal(renderFittings(kitchenUnit('shaker', 'egger-h1318-st10')).styled, 0, 'in a decor Shaker is not made in: slabs');
  assert.ok(plain.handles > 0 && rail.handles === 0, `handles: ${plain.handles} as slabs, none as rails`);
  assert.ok(makePiece(PLATFORM_STUDIO, one(kitchenUnit(undefined)), 1)!.fittings.some(f => f.kind === 'handle'));
  assert.ok(!makePiece(PLATFORM_STUDIO, one(kitchenUnit('rail')), 1)!.fittings.some(f => f.kind === 'handle'), 'Make drills none');
  const rows = hardwareList(PLATFORM_STUDIO, placePieces(PLATFORM_STUDIO, one(kitchenUnit('rail')))).flatMap(t => t.rows);
  assert.ok(rows.some(r => r[0] === 'Handle rail profile') && !rows.some(r => r[0] === 'Handle'));
});

test('a wardrobe\'s drawer fronts on show take its style; behind doors they stay plain with a finger grip', () => {
  const open = (style: string | undefined) => {
    const design = { ...createEditorState(platform), doors: 'none' as const, ...(style ? { fronts: { style: style as never } } : {}) };
    design.materials = { ...defaultMaterials(), frontDecorId: 'egger-u702-st9', linkedDecors: false };
    design.secs = design.secs.map((bay, i) => i === 0 ? [...bay.filter(it => it.k !== 'drawer'), { k: 'drawer', h: 20 } as never] : bay);
    return design;
  };
  const slab = renderFittings(open(undefined)), rail = renderFittings(open('rail'));
  assert.ok(slab.handles > 0 && rail.handles === 0, `${slab.handles} handles as slabs`);
  assert.ok(renderFittings(open('shaker')).styled > 0);
  assert.ok(!makePiece(PLATFORM_STUDIO, one(open('rail')), 1)!.fittings.some(f => f.kind === 'handle'), 'Make drills none');
  assert.ok(hardwareList(PLATFORM_STUDIO, placePieces(PLATFORM_STUDIO, one(open('rail')))).flatMap(t => t.rows).some(r => r[0] === 'Handle rail profile'));
});

test('the material schedule lists no style a front is not made in: leaves all too narrow for Shaker\'s frame are slabs', async () => {
  const { makePiece } = await import('../../src/build/domain/make-parts');
  const narrow = { ...wardrobe({ style: 'shaker' }), w: 64, n: 4, wt: [1, 1, 1, 1], secs: [[], [], [], []] };
  const doors = makePiece(PLATFORM_STUDIO, one(narrow), 1)!.parts.filter(p => p.stock === 'door');
  assert.ok(doors.length && doors.every(p => p.name === 'Door' && p.boards.every(b => b.x1 - b.x0 <= 17)), 'every leaf at most 17 cm wide: a slab');
  assert.deepEqual(styleRows(narrow), []);
  assert.deepEqual(styleRows({ ...narrow, w: 100, n: 2, wt: [1, 1], secs: [[], []] }).map(r => r[0]), ['Shaker 65/6'], 'wider leaves are Shaker');
});

test('a drawer in its own decor, one Shaker is not made in, is a slab in 3D, Make, the hardware list and the schedule', async () => {
  const { makePiece } = await import('../../src/build/domain/make-parts');
  const design = { ...wardrobe({ style: 'shaker' }), doors: 'none' as const, n: 1, wt: [1], secs: [[{ k: 'drawer', h: 22 }, { k: 'drawer', h: 22, decor: 'egger-h1318-st10' }] as never] };
  const parts = makePiece(PLATFORM_STUDIO, one(design), 1)!.parts.filter(p => p.boards[0]!.name === 'Drawer front');
  assert.deepEqual(parts.map(p => p.name).sort(), ['Drawer front', 'Drawer front, Shaker 65/6'], 'Make: the matte drawer Shaker, the woodgrain one a slab');
  assert.equal(parts.find(p => p.name === 'Drawer front')!.decorId, 'egger-h1318-st10', 'cut from its own decor');
  assert.equal(renderFittings(design).styled, 1, '3D: one drawer front drawn as Shaker');
  assert.deepEqual(styleRows(design).map(r => r[0]), ['Shaker 65/6']);
  const slabOnly = { ...design, secs: [[{ k: 'drawer', h: 22, decor: 'egger-h1318-st10' }] as never] };
  assert.deepEqual(styleRows(slabOnly), [], 'the schedule: no style when no front is made in it');
  assert.equal(renderFittings(slabOnly).styled, 0);
  assert.ok(!hardwareList(PLATFORM_STUDIO, placePieces(PLATFORM_STUDIO, one(slabOnly))).flatMap(t => t.rows).some(r => r[0] === 'Handle rail profile'));
});

test('a drawer front at the Shaker frame\'s threshold is a Shaker or a slab alike in 3D and Make', async () => {
  const { makePiece } = await import('../../src/build/domain/make-parts');
  // 65 mm rails need a front over 2 × 6.5 + 4 = 17 cm high.
  for (const h of [16, 17, 17.5, 18, 19]) {
    const design = { ...wardrobe({ style: 'shaker' }), doors: 'none' as const, n: 1, wt: [1], secs: [[{ k: 'drawer', h }] as never] };
    const part = makePiece(PLATFORM_STUDIO, one(design), 1)!.parts.find(p => p.boards[0]!.name === 'Drawer front')!;
    assert.equal(renderFittings(design).styled === 1, part.name === 'Drawer front, Shaker 65/6', `${h} cm drawer: ${part.name}`);
  }
});
