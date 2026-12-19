import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawerColumns } from '../../src/presentation/editor/toolbar-drawer';

/** Labels that need a tile this wide in a drawer of this width. */
const need = (tile: number, width: number) => (columns: number) => width / columns >= tile;

test('each of the drawer\'s tiles stands above a tool of the bar while the labels fit there', () => {
  assert.equal(drawerColumns(6, 6, need(55, 378)), 6, 'a kitchen unit on a phone: one row');
  assert.equal(drawerColumns(3, 6, need(55, 378)), 6, 'a few actions keep to the tools\' places');
  assert.equal(drawerColumns(9, 6, need(55, 378)), 6, 'more actions only add a row');
});

test('where a label does not fit above a tool, fewer tiles stand side by side in even rows', () => {
  assert.equal(drawerColumns(7, 7, need(70, 378)), 4, 'four and three, never five and two');
  assert.equal(drawerColumns(5, 7, need(90, 378)), 3);
  assert.equal(drawerColumns(6, 6, need(75, 378)), 3, 'three and three, never five and one');
  assert.equal(drawerColumns(1, 4, () => false), 1);
  for (let count = 1; count <= 40; count++) for (const tools of [1, 4, 7]) for (const width of [200, 308, 378, 620]) {
    const fits = need(60, width), columns = drawerColumns(count, tools, fits);
    assert.ok(columns >= 1 && (columns === 1 || fits(columns)), `${count} at ${width}`);
  }
});
