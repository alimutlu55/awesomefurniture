import test from 'node:test';
import assert from 'node:assert/strict';
import { ACCESSORY_FINISH_CATALOG } from '../../src/catalogue/domain/materials/configured-materials';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { frontsPanel, metals } from '../helpers/fronts-panel';

/** The metal of the interior fittings (rails, brackets) keeps its values and its picture when its names and colours move into the domain catalog. */
test('the accessory finishes keep their values and order', () => {
  assert.deepEqual(ACCESSORY_FINISH_CATALOG.map(f => f.key), ['matte_black', 'brushed_steel', 'anodized_champagne']);
});

test('Fronts shows the accessory finishes in their colours, by their names', () => {
  const { element } = frontsPanel(studioContext(platformCatalog()));
  assert.equal(element.querySelector('[data-row="fittings"] h4')!.textContent, 'Fittings inside');
  assert.deepEqual(metals(element, 'fittings').map(({ key, name, look }) => [key, name, look]), [['matte_black', 'Black', 'background:#242426'],
    ['brushed_steel', 'Steel', 'background:#b9bdc2'], ['anodized_champagne', 'Champagne', 'background:#c2b69c']]);
});
