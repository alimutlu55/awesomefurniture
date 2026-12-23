import test from 'node:test';
import assert from 'node:assert/strict';
import { PARAMETERS, parameter } from '../../src/furniture/domain/construction/parameters';
import { numberField } from '../../src/catalogue/domain/construction/field-descriptors';
import { BOARD_STOCK_ROLES } from '../../src/design/domain/make/make-construction';

/** How a value is shown (B56): a board stock thickness in whole millimetres in every unit (D4), everything else a length
 * in the studio's unit. Decided from the board-stock role an entry names (`stock`), not from a list of keys. */
test('measure · the stock thicknesses: entries saved in whole mm that name a board-stock role, the end panel and the top', () => {
  const stock = PARAMETERS.filter(p => p.measure === 'stock').map(p => p.key);
  assert.deepEqual(stock, ['endPanelDefaultThickness', 'carcassThickness', 'shelfThickness', 'drawerThickness', 'backThickness', 'topThickness']);
  for (const p of PARAMETERS) {
    assert.ok(p.measure === 'length' || p.measure === 'stock', `${p.key}: a measure`);
    if (p.stock) assert.ok(BOARD_STOCK_ROLES.includes(p.stock), `${p.key}: a known board-stock role`);
    if (p.stock && p.unit === 'mm') assert.equal(p.measure, 'stock', `${p.key}: a mm entry with a stock role is shown as stock`);
    if (p.measure === 'stock') assert.equal(p.unit, 'mm', `${p.key}: stock is whole mm`);
  }
  // The end panel is board stock shown in whole mm, set explicitly: it is not yet checked against its material's stocks.
  assert.equal(parameter('endPanelDefaultThickness').stock, undefined);
  // The top is cut from the carcass's material, so it has no role of its own.
  assert.equal(parameter('topThickness').stock, undefined);
});

test('measure · each board-stock role is named by exactly one parameter', () => {
  for (const role of BOARD_STOCK_ROLES) {
    assert.deepEqual(PARAMETERS.filter(p => p.stock === role).length, 1, `the ${role} board's stock`);
  }
});

test('measure · the kitchen front stays a length: a cm field that follows the length unit today', () => {
  assert.equal(parameter('frontThickness').stock, 'front');
  assert.equal(parameter('frontThickness').measure, 'length');
});

test('measure · the number field carries it, and the only stock fields are the board rows', () => {
  assert.equal(numberField(parameter('carcassThickness')).measure, 'stock');
  assert.equal(numberField(parameter('plinthHeight')).measure, 'length');
  assert.deepEqual(PARAMETERS.filter(p => p.field && p.measure === 'stock').map(p => p.key), ['carcassThickness', 'shelfThickness', 'drawerThickness']);
});
