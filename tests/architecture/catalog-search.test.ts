// Finding a piece in Add furniture: by a part of a word, without accents and capitals, and by a size.
import test from 'node:test';
import assert from 'node:assert/strict';
import { searchFor } from '../../src/basics/domain/language/word-search';

const finds = (question: string, ...texts: string[]) => searchFor(question)(texts);

test('a part of a word, whatever its case and accents', () => {
  assert.ok(finds('oven', 'Oven unit'));
  assert.ok(finds('SCHRANK', 'Hochschrank'));
  assert.ok(finds('polka scienna', 'Półka ścienna'));
  assert.ok(finds('cekmece', 'Çekmeceli dolap'));
  assert.ok(finds('Übereck', 'uebereck', 'Übereck-Auszug'));
  assert.ok(!finds('oven', 'Tall cabinet'));
});

test('several words are found in any order, over all that is said of a piece', () => {
  assert.ok(finds('wall lift', 'Lift-up wall cabinet'));
  assert.ok(finds('kitchen sink', 'Sink', 'Kitchen cabinets'));
  assert.ok(!finds('wall sink', 'Sink', 'Kitchen cabinets'));
});

test('a number is a whole size, however it is typed', () => {
  const size = '60 × 86 × 58 cm';
  assert.ok(finds('60', size) && finds('60 cm', size) && finds('60cm', size) && finds('60x86cm', size) && finds('60x86', size) && finds('86 × 58', size) && finds('drawer 60', 'Drawer unit', size));
  assert.ok(!finds('6', size) && !finds('60', '160 × 86 × 58 cm'));
  assert.ok(finds('62.5', '62.5 × 90 × 40 cm'));
});

test('nothing typed finds everything; signs alone too', () => {
  assert.ok(finds('', 'Sink') && finds('  ', 'Sink') && finds('?', 'Sink'));
});
