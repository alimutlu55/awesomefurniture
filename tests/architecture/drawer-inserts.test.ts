import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DRAWER_INSERTS, INSERT_FIT, insertDividers, insertGrid, type DrawerInsertDef, type DrawerInside, type InsertGrid } from '../../src/domain/wardrobe/drawer-inserts';
import { INSERT_BOARD } from '../../src/domain/materials/decor-library';

const INSERTS: readonly DrawerInsertDef[] = DRAWER_INSERTS;
/** Insides of drawer boxes from smaller than any the app builds to larger, millimetres. */
function* insides(): Generator<DrawerInside> {
  for (let wide = 120; wide <= 1200; wide += 7) for (const deep of [150, 214, 264, 331, 330, 364, 414, 471, 514, 564, 690]) for (const high of [30, 42, 52, 61, 62, 88, 101, 102, 112, 158, 231]) yield { wide, deep, high };
}
const sum = (parts: readonly number[]) => parts.reduce((a, b) => a + b, 0);
const T = INSERT_BOARD.thicknessMm;

test('an insert parts a drawer in equal compartments of whole millimetres, none under its least, as near its aim as they come', () => {
  for (const def of INSERTS) {
    let made = 0;
    for (const inside of insides()) {
      const fit = insertGrid(def, inside), at = `${def.key} in ${JSON.stringify(inside)}`;
      if (!fit.ok) continue;
      made++;
      const { grid } = fit, main = def.front ? grid.rows.slice(0, -1) : grid.rows;
      for (const [parts, split] of [[grid.across, def.across], [main, def.deep]] as const) {
        assert.ok(parts.every(Number.isInteger), at);
        assert.ok(Math.max(...parts) - Math.min(...parts) <= 1, `${at}: equal`);
        assert.ok(Math.min(...parts) >= split.least, `${at}: ${parts} under ${split.least}`);
        // One compartment more would be under its least, or further from its aim.
        const n = parts.length, room = sum(parts) + (n - 1) * T, more = (room - n * T) / (n + 1), now = (room - (n - 1) * T) / n;
        assert.ok(Math.floor(more) < split.least || Math.abs(more - split.aim) >= Math.abs(now - split.aim) - 1e-9, `${at}: ${n} of ${now}, not ${n + 1} of ${more}`);
      }
      if (def.front) assert.ok(grid.rows.at(-1)! >= def.front.least && grid.rows.at(-1)! <= def.front.aim, at);
      assert.equal(sum(grid.across) + (grid.across.length - 1) * T, grid.wide, at);
      assert.equal(sum(grid.rows) + (grid.rows.length - 1) * T, grid.deep, at);
    }
    assert.ok(made > 500, def.key);
  }
});

test('a grid stands loose in its drawer: smaller than it both ways, and under the top of its sides', () => {
  for (const def of INSERTS) for (const inside of insides()) {
    const fit = insertGrid(def, inside);
    if (!fit.ok) continue;
    assert.equal(inside.wide - fit.grid.wide, 2 * INSERT_FIT.sideMm);
    assert.equal(inside.deep - fit.grid.deep, INSERT_FIT.backMm + INSERT_FIT.frontMm);
    assert.ok(inside.high - fit.grid.high >= INSERT_FIT.underTopMm);
    assert.ok(fit.grid.high >= def.height.least && fit.grid.high <= def.height.aim && Number.isInteger(fit.grid.high));
    // At least one divider each way: they hold each other up.
    assert.ok(fit.grid.across.length > 1 && fit.grid.rows.length > 1);
  }
});

test('a drawer too small for an insert is told by how much, and one that much larger takes it', () => {
  const said = new Set<string>();
  for (const def of INSERTS) for (const inside of insides()) {
    const fit = insertGrid(def, inside);
    if (fit.ok) continue;
    let now: DrawerInside = inside, reason: string | undefined = fit.reason;
    for (let k = 0; reason && k < 4; k++) {
      const [, by, way] = /^Needs a drawer ([\d.]+) cm (wider|deeper|higher)$/.exec(reason) ?? [];
      assert.ok(by && way, reason);
      said.add(way);
      const side = ({ wider: 'wide', deeper: 'deep', higher: 'high' } as const)[way as 'wider'];
      now = { ...now, [side]: now[side] + Number(by) * 10 };
      const next = insertGrid(def, now);
      reason = next.ok ? undefined : next.reason;
    }
    assert.equal(reason, undefined, def.key);
  }
  assert.deepEqual([...said].sort(), ['deeper', 'higher', 'wider']);
});

/** What of a divider stands at a place along it and up it, slots cut. */
const solid = (grid: InsertGrid, d: ReturnType<typeof insertDividers>[number], along: number, up: number) =>
  !d.slots.some(s => along > s.from && along < s.to && up > s.bottom && up < s.top) && up > 0 && up < grid.high;

test('where two dividers cross, the slot of one takes what is left of the other', () => {
  for (const def of INSERTS) for (const inside of insides()) {
    const fit = insertGrid(def, inside);
    if (!fit.ok) continue;
    const { grid } = fit, dividers = insertDividers(grid), across = dividers.filter(d => d.runs === 'across'), deep = dividers.filter(d => d.runs === 'deep');
    assert.equal(across.length, grid.rows.length - 1);
    assert.equal(deep.length, grid.across.length - 1);
    for (const d of across) { assert.equal(d.length, grid.wide); assert.equal(d.slots.length, deep.length); }
    for (const d of deep) { assert.equal(d.length, grid.deep); assert.equal(d.slots.length, across.length); }
    for (const a of across) for (const b of deep) for (const along of [.1, T / 2, T - .1]) for (let up = .25; up < grid.high; up += .5)
      assert.ok(!(solid(grid, a, b.at + along, up) && solid(grid, b, a.at + along, up)), `${def.key}: both solid ${up} up`);
    // Half its height each, and the board's thickness and its play wide: it slides in, and stands upright in it.
    for (const { slots, runs } of dividers) for (const s of slots) {
      assert.equal(s.to - s.from, T + INSERT_FIT.lapMm);
      assert.equal(s.top - s.bottom, grid.high / 2 + INSERT_FIT.lapMm);
      assert.ok(runs === 'across' ? s.top === grid.high : s.bottom === 0, 'open at the top across, at the bottom front to back');
    }
  }
});

test('the inserts there are: one entry each, whole', () => {
  assert.equal(new Set(INSERTS.map(d => d.key)).size, INSERTS.length);
  for (const def of INSERTS) {
    assert.ok(def.name && def.holds && def.stores.length && def.stands.length, def.key);
    for (const split of [def.across, def.deep, def.height, ...(def.front ? [def.front] : [])]) assert.ok(split.least > 0 && split.least <= split.aim, def.key);
  }
});
