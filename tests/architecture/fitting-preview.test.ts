import '../helpers/install-platform';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { MENU_KINDS, KITCHEN_MENU_KINDS } from '../../src/domain/wardrobe/fittings';
import { SHELF_POSSESSIONS } from '../../src/domain/wardrobe/possessions';
import { FIXTURES } from '../../src/domain/studio/fixtures/fixture-kinds';
import { FURNISHINGS } from '../../src/domain/studio/furnishings/furnishing-kinds';
import { pickerPreview } from '../../src/presentation/editor/picker-preview';

test('every fitting, possession, fixture and furnishing has a rendered product card', () => {
  const keys = new Set([...MENU_KINDS, ...KITCHEN_MENU_KINDS, ...[...SHELF_POSSESSIONS, ...FIXTURES, ...FURNISHINGS].map(p => p.key), 'divider']);
  for (const key of keys) {
    const html = pickerPreview(key, () => assert.fail('Missing product image for ' + key));
    const path = html.match(/src="(\/assets\/[^"]+\.webp)"/)?.[1];
    assert.ok(path, key);
    const file = readFileSync(new URL('../../public' + path, import.meta.url));
    assert.equal(file.toString('ascii', 8, 12), 'WEBP', key);
  }
});
