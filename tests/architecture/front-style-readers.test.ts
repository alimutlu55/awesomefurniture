import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultMaterials } from '../../src/domain/materials/configured-materials';
import { createEditorState } from '../../src/application/projects/editor-state';
import { materialSchedule } from '../../src/domain/drawings/material-schedule';
import { placePieces } from '../../src/domain/drawings/room-pieces';
import type { DesignFronts } from '../../src/domain/wardrobe/front-styles';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
const platform = catalogPort(platformCatalog());

/** Every reader of a front's style reads the made one (madeStyle): the material schedule, 3D, Make and the lists. */

const wardrobe = (fronts: DesignFronts | undefined, frontDecorId = 'egger-u702-st9', frontProfile?: 'slab' | 'micro_shaker') => {
  const design = { ...createEditorState(platform), w: 100, doors: 'hinged' as const, ...(fronts ? { fronts } : {}) };
  design.materials = { ...defaultMaterials(), frontDecorId, linkedDecors: false, ...(frontProfile ? { frontProfile } : {}) };
  return design;
};
const styleRows = (design: ReturnType<typeof wardrobe>) => materialSchedule(placePieces({ pieces: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, design }] }))
  .flatMap(t => t.rows).filter(r => r[1] === 'Front style').map(r => [r[2], r[4]]);

test('the material schedule lists the made style, not the saved frontProfile', () => {
  assert.deepEqual(styleRows(wardrobe({ style: 'shaker' })),
    [['Shaker', '65mm stiles and 65mm rails framing a 6mm recessed centre panel on every door and drawer front; preserve the configured door outlines.']]);
  assert.deepEqual(styleRows(wardrobe(undefined, 'egger-u702-st9', 'micro_shaker')).map(r => r[0]), ['Shaker'], 'a design saved before styles');
  assert.deepEqual(styleRows(wardrobe({ style: 'shaker' }, 'egger-h1318-st10')), [], 'a decor Shaker is not made in: slabs');
  assert.deepEqual(styleRows(wardrobe({ style: 'shaker', overlay: 'full' }, 'egger-h1318-st10', 'micro_shaker')), [], 'nor by its legacy profile');
  assert.deepEqual(styleRows(wardrobe({ style: 'rail' })).map(r => r[0]), ['Handle rail']);
  assert.deepEqual(styleRows(wardrobe({ leaves: { '0.0.0': { style: 'profiled' } } })).map(r => r[0]), ['Profiled edge'], 'a leaf\'s own style');
  assert.deepEqual(styleRows(wardrobe(undefined)), [], 'a plain slab has no row');
});
