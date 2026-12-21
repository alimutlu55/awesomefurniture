import test from 'node:test';
import assert from 'node:assert/strict';
import { ACCESSORY_FINISH_CATALOG } from '../../src/domain/materials/configured-materials';
import { createHandlesPanel } from '../../src/presentation/editor/handles-panel';
import { studioContext } from '../../src/domain/catalog/studio-context';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';

/** The metal of the interior fittings (rails, brackets) keeps its values and its picture when its names and colours move into the domain catalog. */
test('the accessory finishes keep their values and order', () => {
  assert.deepEqual(ACCESSORY_FINISH_CATALOG.map(f => f.key), ['matte_black', 'brushed_steel', 'anodized_champagne']);
});

test('the Doors & handles accessory swatches draw exactly as before', () => {
  const panel: { className: string; innerHTML: string; querySelector(): object; querySelectorAll(): never[] } = {
    className: '', innerHTML: '', querySelector: () => ({}), querySelectorAll: () => [],
  };
  createHandlesPanel({ createElement: () => panel } as unknown as Document, { studioCtx: studioContext(platformCatalog()), handleFinish() {}, handle() {}, accessory() {}, pieces: () => 1 });
  const row = panel.innerHTML.slice(panel.innerHTML.indexOf('<section class="mp-row" data-row="fittings">'));
  const dot = (key: string, colour: string, name: string) =>
    `<button type="button" class="hp-dot" data-accessory-finish="${key}" aria-label="${name}"><i style="background:${colour}" aria-hidden="true"></i><span>${name}</span></button>`;
  assert.equal(row, `<section class="mp-row" data-row="fittings"><h4>Fittings inside</h4><div class="hp-dots">${
    dot('matte_black', '#242426', 'Black')}${dot('brushed_steel', '#b9bdc2', 'Steel')}${dot('anodized_champagne', '#c2b69c', 'Champagne')}</div></section>`);
});
