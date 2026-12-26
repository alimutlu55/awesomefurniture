import { test } from 'node:test';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import assert from 'node:assert/strict';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { columnChoices, columnDoors, doorColumns, topAt, type ColumnDoors } from '../../src/doors/domain/door-choices';
import { cabinetDoorLeaves, cabinetDoors } from '../../src/furniture/domain/wardrobe/door-layout';
import { doorFit } from '../../src/furniture/domain/wardrobe/door-fit';
import { tooWideForDoors } from '../../src/furniture/domain/wardrobe/door-leaf';
import { constructionCases } from './construction-cases';
import { worked } from '../helpers/worked';

/** Doors chosen column by column (door-choices.ts): what each column takes, and that a choice changes that column alone. */
const S = PLATFORM_STUDIO;
const widths = (s: EditorDesign): number[] => createWardrobeGeometry(S, () => s).widths();
const inside = (s: EditorDesign, x: number, y: number) => createDesignCommands(S, worked(() => s, { space: { i: 0, x, y } }), {}, { fittings: undefined, items: S, limits: S.limits });
const wardrobe = (w: number, more: Partial<EditorDesign> = {}): EditorDesign => ({ ...createEditorState(S), w, h: 230, d: 60, n: 1, doors: 'none', secs: [[], [], [], [], [], []], dividers: [], ...more });
const shelf = (s: EditorDesign, x: number, y: number) => { inside(s, x, y).addShelfBoard(); return s; };
const divider = (s: EditorDesign, x: number, y = 150) => { inside(s, x, y).addSpaceDivider(); return s; };
const keys = (s: EditorDesign) => doorColumns(S, s, widths(s)).map(c => c.key);
const ways = (s: EditorDesign, key: string) => columnChoices(S, s, widths(s), key).map(c => c.id + (c.current ? '*' : ''));
const close = (s: EditorDesign, key: string, id: ColumnDoors): EditorDesign => {
  const made = columnDoors(S, s, widths(s), key, id);
  assert.ok(!('reason' in made), 'reason' in made ? made.reason : '');
  return { ...structuredClone(s), doors: made.doors, fronts: structuredClone(made.fronts) };
};
const hung = (s: EditorDesign) => cabinetDoors(S, s, widths(s)).filter(d => d.of > 0).map(d => `${d.of}@${Math.round(d.x0)}-${Math.round(d.x1)},${Math.round(d.y0)}-${Math.round(Math.min(d.y1, s.h))}`);
const sides = (s: EditorDesign) => cabinetDoorLeaves(S, s, widths(s)).map(l => l.hinge);

test('a narrow column takes one door, opening left or right; a wide one a pair; one too wide for a pair none', () => {
  assert.deepEqual(ways(wardrobe(55), '0.0'), ['none*', 'left', 'right']);
  assert.deepEqual(ways(wardrobe(100), '0.0'), ['none*', 'pair']);
  assert.deepEqual(keys(wardrobe(150)), []);
});

test('a door covers its column from bottom to top over every shelf, unless upper and lower are chosen', () => {
  const s = shelf(shelf(wardrobe(55), 25, 70), 25, 140);
  assert.deepEqual(keys(s), ['0.0']);
  assert.deepEqual(ways(s, '0.0'), ['none*', 'left', 'right', 'split']);
  const left = close(s, '0.0', 'left');
  assert.deepEqual([hung(left).length, sides(left), ways(left, '0.0')], [1, ['left'], ['none', 'left*', 'right', 'split']]);
  const right = close(left, '0.0', 'right');
  assert.deepEqual([hung(right), sides(right), ways(right, '0.0')], [hung(left), ['right'], ['none', 'left', 'right*', 'split']]);
  const split = close(right, '0.0', 'split');
  assert.deepEqual([hung(split).length, sides(split), ways(split, '0.0')], [2, ['right', 'right'], ['none', 'left', 'right', 'split*']]);
  assert.deepEqual(hung(close(split, '0.0', 'none')), []);
});

test('a divider on a shelf makes columns of its own, and each is closed alone', () => {
  const s = divider(shelf(wardrobe(110), 55, 80), 55), [low, left, right] = keys(s);
  assert.equal(keys(s).length, 3);
  const all = [low!, left!, right!].map(k => ways(s, k));
  assert.equal(all.filter(w => w.includes('pair')).length, 1, 'the wide one under the shelf');
  assert.equal(all.filter(w => w.includes('left')).length, 2, 'the two over it');
  const single = keys(s).filter(k => ways(s, k).includes('left')), one = close(s, single[0]!, 'left'), two = close(one, single[1]!, 'right');
  assert.equal(hung(one).length, 1);
  assert.deepEqual(hung(two).filter(d => hung(one).includes(d)), hung(one), 'the door that was there stays');
  assert.deepEqual(hung(close(two, single[0]!, 'none')).length, 1, 'and taking one off leaves the other');
});

test('a door keeps its look when it is hung another way', () => {
  const s = close(wardrobe(55), '0.0', 'left'), styled = { ...s, fronts: { ...s.fronts, leaves: { ...s.fronts!.leaves, '0.0.0': { ...s.fronts!.leaves!['0.0.0'], handle: { finish: 'black' } } } } } as EditorDesign;
  const right = close(styled, '0.0', 'right');
  assert.ok(JSON.stringify(right.fronts).includes('"finish":"black"'));
});

test('a kitchen cabinet has one column, closed as it stands', () => {
  const s = { ...createEditorState(S), ...createKitchenDesign(S, 'base', 'base') } as EditorDesign, [key] = keys(s);
  assert.equal(keys(s).length, 1);
  assert.equal(ways(s, key!).filter(w => w.endsWith('*')).length, 1, 'what hangs there is shown chosen: ' + ways(s, key!));
});

test('under a sloped top a column ends where the piece does', () => {
  const s = { ...createEditorState(S), ...structuredClone(constructionCases.find(([name]) => name === 'shape-sloped-none')![1]) } as EditorDesign;
  const columns = doorColumns(S, s, widths(s)), high = Math.max(...columns.map(c => c.area.y1));
  assert.ok(columns.length > 1);
  for (const c of columns) assert.ok(c.top[0]!.y < c.top.at(-1)!.y && c.top.at(-1)!.y <= c.area.y1 + .01, `${c.key}: ${JSON.stringify(c.top)}`);
  assert.ok(topAt(columns[0]!, columns[0]!.area.x0 + 1) < high - 20, 'the low end is well under the top');
  const flat = wardrobe(55), [only] = doorColumns(S, flat, widths(flat));
  assert.deepEqual(only!.top.map(p => Math.round(p.y)), [230, 230]);
});

test('on every kind of piece a choice changes its own column alone, and is then the one shown chosen', () => {
  let tried = 0;
  for (const [name, design] of constructionCases) {
    const s = { ...createEditorState(S), ...structuredClone(design) } as EditorDesign;
    for (const { key, area } of doorColumns(S, s, widths(s))) {
      const doors = (q: EditorDesign) => cabinetDoors(S, q, widths(q)).filter(d => d.of > 0), beside = (q: EditorDesign) => doors(q)
        .filter(d => d.x1 <= area.x0 + .5 || d.x0 >= area.x1 - .5 || d.y1 <= area.y0 + .5 || d.y0 >= area.y1 - .5).map(d => [d.of, d.x0, d.x1, d.y0, d.y1].map(v => Math.round(v * 10)).join());
      const choices = columnChoices(S, s, widths(s), key);
      assert.ok(choices.some(c => c.id === 'none') && choices.filter(c => c.current).length <= 1, `${name} ${key}: ${ways(s, key)}`);
      // Doors wider than a door may be (hung before there was a limit) come off, and then the space says it is too wide.
      const over = tooWideForDoors(area.x1 - area.x0, doorFit(S, s).reveal);
      for (const choice of choices.filter(c => !over || !c.current)) {
        const made = close(s, key, choice.id); tried++;
        assert.deepEqual(beside(made), beside(s), `${name} ${key} ${choice.id}: every other door stays`);
        if (over) { assert.ok(choice.id === 'none' && doors(made).length < doors(s).length, `${name} ${key}: ${choice.id}`); continue; }
        const now = doorColumns(S, made, widths(made)).find(c => c.area.x0 < area.x0 + 1 && c.area.x1 > area.x1 - 1 && c.area.y0 < area.y0 + 1);
        assert.ok(now, `${name} ${key} ${choice.id}: its column is still there`);
        assert.ok(ways(made, now.key).includes(choice.id + '*'), `${name} ${key} ${choice.id}: shown chosen, not ${ways(made, now.key)}`);
      }
    }
  }
  assert.ok(tried > 60, `${tried} choices tried`);
});
