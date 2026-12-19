import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawerColumns } from '../../src/presentation/editor/toolbar-drawer';

test('the drawer stands as many tiles side by side as the screen takes, its rows kept even', () => {
  assert.equal(drawerColumns(7, 390), 4);
  assert.equal(drawerColumns(5, 390), 3, 'three and two, never four and one');
  assert.equal(drawerColumns(7, 320), 3);
  assert.equal(drawerColumns(7, 1440), 7, 'one row on a wide screen');
  assert.equal(drawerColumns(8, 1440), 4);
});

test('a few actions make a small drawer, and more of them only add rows', () => {
  assert.equal(drawerColumns(1, 390), 1);
  assert.equal(drawerColumns(2, 390), 2);
  for (let count = 1; count <= 40; count++) for (const width of [320, 390, 844, 1440]) {
    const columns = drawerColumns(count, width);
    assert.ok(columns >= 1 && columns * 84 <= Math.min(width - 24, 600), `${count} at ${width}`);
  }
});
