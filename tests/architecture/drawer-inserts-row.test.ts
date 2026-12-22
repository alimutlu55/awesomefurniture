// The row Insert in a chosen drawer's Size, and the drawer coming out while its insert is chosen.
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { insertChoices, type InsertChoice } from '../../src/domain/make/insert-fit';
import type { EditorDesign, EditorItem } from '../../src/domain/wardrobe/editor-design';
import { insertLost } from '../../src/application/projects/insert-settling';
import { DRAWER_INSERTS, insertGrid } from '../../src/domain/wardrobe/drawer-inserts';
import { INSERT_ROW, insertRowOf } from '../../src/presentation/editor/insert-row';
import { APP_LANGUAGES } from '../../src/presentation/i18n/languages';
import { translateMessage } from '../../src/presentation/i18n/message';
import { createFrontMotionState, doorFrontKey } from '../../src/presentation/viewport/front-motion-state';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';

const kitchen = (w = 60): EditorDesign => ({ ...createKitchenDesign(PLATFORM_STUDIO, 'base', 'drawers'), w });
const texts = (row: ReturnType<typeof insertRowOf>) => row!.buttons.map(b => b.text);
const at = { bay: 0, item: 0 };

test('the row shows None and what suits the drawer, best first; More brings the rest', () => {
  const choices = insertChoices(PLATFORM_STUDIO, kitchen(), at), row = insertRowOf(choices, undefined, false)!;
  assert.deepEqual(texts(row), ['None', 'Cutlery', 'Spices']);
  assert.deepEqual(row.buttons.map(b => b.on), [true, false, false]);
  assert.ok(row.more && !row.note);
  const every = insertRowOf(choices, undefined, true)!;
  assert.equal(every.buttons.length, choices.length + 1);
  assert.equal(every.more, false);
});

test('the insert a drawer holds is pressed and says what it holds, also when it is one of the rest', () => {
  const choices = insertChoices(PLATFORM_STUDIO, kitchen(), at), row = insertRowOf(choices, 'jewellery', false)!;
  assert.deepEqual(row.buttons.filter(b => b.on).map(b => b.value), ['jewellery']);
  assert.equal(row.note, choices.find(c => c.key === 'jewellery')!.holds);
  assert.ok(row.more, 'socks are still under More');
});

test('one that does not go in stays in the row with the reason; a fitting that takes none has no row', () => {
  const refused: InsertChoice = { key: 'spices', name: 'Spices', holds: 'jars', suits: true, refused: 'Needs a drawer 2 cm wider' };
  assert.deepEqual(insertRowOf([refused], undefined, false)!.buttons[1], { value: 'spices', text: 'Spices', title: 'Needs a drawer 2 cm wider', on: false, refused: true });
  assert.equal(insertRowOf([], undefined, false), null);
});

const settle = (fronts: ReturnType<typeof createFrontMotionState>) => {
  const request = fronts.request();
  for (const [key, to] of request ?? []) fronts.update(key, to);
  if (request) fronts.finish(request);
};

test('a drawer looked into comes out with the doors before it, stays out through its edits, and all of it shuts after', () => {
  const fronts = createFrontMotionState(), item: EditorItem = { k: 'drawer', h: 22 }, other: EditorItem = { k: 'drawer', h: 22 };
  const own = fronts.itemKey(1, item), beside = fronts.itemKey(1, other), door = doorFrontKey(1, '0.0.0'), next = doorFrontKey(2, '0.0.0');
  const hang = (geometry: string) => fronts.bind(new Map([own, beside, door, next].map(key => [key, { geometry: key === beside || key === next ? key : geometry }])));
  let chosen = true;
  hang('empty');
  assert.ok(fronts.lookInto(1, () => chosen ? item : undefined, true));
  assert.deepEqual([...fronts.request()!], [[own, 1], [door, 1]], 'the drawer and the door before it, no other');
  settle(fronts);
  hang('with its insert'); settle(fronts);
  assert.deepEqual([own, beside, door, next].map(fronts.travel), [1, 0, 1, 0], 'built anew, it is still out');
  fronts.leaveDoors(1);
  assert.equal(fronts.request(), null, 'it is still the drawer chosen');
  chosen = false;
  fronts.leaveDoors(1); settle(fronts);
  assert.deepEqual([own, door].map(fronts.travel), [0, 0], 'another part of the piece is chosen');
  chosen = true; fronts.lookInto(1, () => chosen ? item : undefined, true); settle(fronts);
  fronts.leaveDoors(null); settle(fronts);
  assert.deepEqual([own, door].map(fronts.travel), [0, 0], 'nothing is chosen');
});

test('a drawer an edit makes anew at its place stays out, and shuts when it is left', () => {
  const fronts = createFrontMotionState(), secs: (EditorItem | undefined)[] = [{ k: 'drawer', h: 22 }];
  const hang = () => fronts.bind(new Map([[fronts.itemKey(1, secs[0]!), { geometry: String(secs[0]!.h) }]]));
  hang();
  fronts.lookInto(1, () => secs[0], false); settle(fronts);
  secs[0] = { k: 'drawer', h: 15 };
  hang();
  assert.equal(fronts.travel(fronts.itemKey(1, secs[0])), 1, 'out at once, not slid out again');
  settle(fronts); fronts.leaveDoors(1);
  assert.equal(fronts.request(), null);
  fronts.leaveDoors(null); settle(fronts);
  assert.equal(fronts.travel(fronts.itemKey(1, secs[0])), 0);
});

test('a front opened by hand before or meanwhile is left as the person left it', () => {
  const fronts = createFrontMotionState(), item: EditorItem = { k: 'drawer', h: 22 }, own = fronts.itemKey(1, item), door = doorFrontKey(1, '0.0.0');
  let chosen = true;
  fronts.bind(new Map([own, door].map(key => [key, { geometry: key }])));
  fronts.start([door], 1); settle(fronts);
  fronts.lookInto(1, () => chosen ? item : undefined, true); settle(fronts);
  chosen = false; fronts.leaveDoors(1); settle(fronts);
  assert.deepEqual([own, door].map(fronts.travel), [0, 1], 'the door was open already');
  chosen = true; fronts.lookInto(1, () => chosen ? item : undefined, false); settle(fronts);
  fronts.start([own], 0); settle(fronts); fronts.start([own], 1); settle(fronts);
  chosen = false; fronts.leaveDoors(1);
  assert.equal(fronts.request(), null, 'opened again by hand: it stays out');
  // Shut by hand while its insert is chosen: an edit leaves it shut, and the door before it open until it is left.
  fronts.start([own, door], 0); settle(fronts);
  chosen = true; fronts.lookInto(1, () => chosen ? item : undefined, true); settle(fronts);
  fronts.start([own], 0); settle(fronts);
  fronts.bind(new Map([own, door].map(key => [key, { geometry: 'edited' }]))); settle(fronts); fronts.leaveDoors(1); settle(fronts);
  assert.deepEqual([own, door].map(fronts.travel), [0, 1]);
  chosen = false; fronts.leaveDoors(1); settle(fronts);
  assert.deepEqual([own, door].map(fronts.travel), [0, 0]);
});

test('the row, what refuses an insert and what is said of one taken out are in every language', () => {
  const small = [{ wide: 100, deep: 600, high: 200 }, { wide: 900, deep: 90, high: 200 }, { wide: 900, deep: 600, high: 31 }];
  const said = new Set([INSERT_ROW, 'None', 'More', 'Every insert there is', 'An open drawer', 'Only a drawer takes an insert.', 'This insert is not offered here.', 'This drawer has no box for it']);
  for (const def of DRAWER_INSERTS) {
    said.add(def.name).add(def.holds);
    for (const inside of small) {
      const fit = insertGrid(def, inside);
      assert.equal(fit.ok, false, `${def.key} in ${JSON.stringify(inside)}`);
      if (!fit.ok) said.add(fit.reason).add(`${def.name}: ${fit.reason}`).add(insertLost({ bay: 0, item: 0, name: def.name, reason: fit.reason, piece: null! }));
    }
  }
  for (const { code } of APP_LANGUAGES.filter(l => l.code !== 'en')) {
    const messages = JSON.parse(readFileSync(new URL(`../../src/presentation/i18n/locales/${code}.json`, import.meta.url), 'utf8'));
    for (const text of said) {
      const translated = translateMessage(text, messages);
      assert.notEqual(translated, text, `${code}: ${text}`);
      for (const def of DRAWER_INSERTS) if (text.includes(def.name + ':')) assert.ok(!translated.includes(def.name + ':'), `${code}: ${translated}`);
    }
  }
});
