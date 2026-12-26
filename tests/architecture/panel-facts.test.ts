import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { browseMaterials, materialFilters } from '../../src/catalogue/domain/materials/material-browser';
import { FINISH_FAMILIES, familyName } from '../../src/furniture/presentation/finish-families';
import { esc, familyRows } from '../../src/furniture/presentation/leaf-popover-cards';
import { money, moneyIn } from '../../src/kit/presentation/figures';
import { ROOM_KINDS, roomGroups, roomTabs } from '../../src/layout/presentation/room-groups';

const code = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter(file => /\.(ts|js)$/.test(file))
  .map(file => ({ file: file.replaceAll('\\', '/'), text: readFileSync(join('src', file), 'utf8') }));
const saying = (words: RegExp) => code.filter(({ text }) => words.test(text)).map(({ file }) => file).sort();

test('one file says where the panels stand and from which width; the left bar alone writes it down', () => {
  assert.deepEqual(saying(/\(m(in|ax)-width: ?90[01]px\)/), ['editor/presentation/mount-editor-bindings.js', 'kit/presentation/panel-over-room.ts'],
    'the bindings ask for the phone\'s toolbar, which is the other side of it');
  assert.deepEqual(saying(/closest\(['\"`]\[data-left-bar\]|hasAttribute\(['\"`]data-left-bar|dataset\.leftBar/), ['kit/presentation/panel-over-room.ts']);
  assert.deepEqual(saying(/toggleAttribute\(['\"`]data-left-bar/), ['editor/presentation/left-bar.ts']);
});

test('one file writes an amount of money: zloty the Polish way, others in the language asked for', () => {
  assert.deepEqual(saying(/style: ?['"`]currency/), ['kit/presentation/figures.ts']);
  const plain = (text: string) => text.replace(/\s/gu, ' ');
  assert.equal(plain(moneyIn('en-GB', 39.99, 'pln')), '39,99 zł');
  assert.equal(plain(moneyIn('en-GB', 9.5, 'EUR')), '€9.50');
  assert.equal(plain(moneyIn('de', 1250, 'eur', 0)), '1.250 €');
  assert.equal(plain(money(1249.6, 'eur', 0)), '€1,250');
});

test('a phone\'s tabs for the room and the groups beside it hold the same kinds', () => {
  const held = (wall: boolean) => roomGroups({ wall, hasRoom: true }).flatMap(({ holds }) => holds).filter(kind => kind !== 'rooms').sort();
  assert.deepEqual(held(false), Object.keys(ROOM_KINDS).sort());
  assert.deepEqual(held(false), [...roomTabs('studio', true)].sort());
  assert.deepEqual(held(true), [...roomTabs('wall', true)].sort());
});

test('beside the room the groups stand in their order, whole rooms first while there is none', () => {
  const names = (hasRoom: boolean) => roomGroups({ wall: false, hasRoom }).map(({ label }) => label);
  const parts = ['Doors and windows', 'Walls and ceiling', 'Pipes and power', 'Bathroom', 'Furnishings'];
  assert.deepEqual(names(true), [...parts, 'Add room']);
  assert.deepEqual(names(false), ['Add room', ...parts]);
});

test('every family of finishes has its row, and those of one front stand in the same order under the same names', () => {
  assert.deepEqual([...FINISH_FAMILIES].sort(), materialFilters.map(({ id }) => id).filter(id => id !== 'all').sort());
  const decors = PLATFORM_STUDIO.offered('materials').map(({ item }) => item);
  const rows = [...familyRows(decors, 'fronts', new Set(), () => '').matchAll(/<h4>(.+?)<\/h4>/g)].map(([, name]) => name);
  assert.deepEqual(rows, FINISH_FAMILIES.filter(family => family !== 'glass' && browseMaterials(decors, 'fronts', '', family).length).map(family => esc(familyName(family))));
  assert.ok(rows.length > 5);
});
