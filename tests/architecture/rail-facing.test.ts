import test from 'node:test';
import assert from 'node:assert/strict';
import { createItemCommands } from '../../src/application/commands/item-commands';
import { validateForManufacture } from '../../src/domain/drawings/manufacturing-validation';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { constructionOf, type Construction } from '../../src/domain/make/make-construction';
import { fittingDepthOf } from '../../src/domain/wardrobe/door-layout';
import type { EditorDesign, EditorItem } from '../../src/domain/wardrobe/editor-design';
import { alone, wardrobe } from './rule-fixtures';

/** B14 bug 1: a fixed rail faces front where the piece's clear fitting depth is short of the hanging depth, not where the
 * outer depth is under 55 cm. Add item and the manufacturing check then agree. */

const hangingFindings = (design: EditorDesign) =>
  validateForManufacture(alone(design)).findings.filter(f => f.id.startsWith('hanging-depth:'));
/** An empty one-bay wardrobe, `d` deep, its doors and construction as given. */
const piece = (d: number, doors: EditorDesign['doors'], construction: Partial<Construction> = {}, fronts?: EditorDesign['fronts']) =>
  wardrobe({ w: 80, d, n: 1, doors, ...(fronts ? { fronts } : {}), secs: [[], [], [], [], [], []],
    construction: constructionOf({ construction: { joints: 'confirmat', back: 'nailed', ...construction } }) });
/** What Add item puts in the first bay when `k` is chosen. */
function addItem(design: EditorDesign, k: 'short' | 'long'): EditorItem {
  const rules = createWardrobeGeometry(() => design as never);
  const effects = { changed: () => {}, report: () => {} };
  const commands = createItemCommands({ getDesign: () => design as never, run: fn => fn(), effects: effects as never, rules: rules as never,
    callbacks: { addShelfBoard: () => {} } as never });
  Object.assign(design, { sel: 0, item: -1, space: null });
  commands.addMod(k);
  const added = design.secs[0]!.find(it => it.k === k);
  assert.ok(added, `Add item added a ${k}`);
  return added;
}

test('bug 1 · on a 55 cm hinged wardrobe, Add item hangs the rail the manufacturing check accepts', () => {
  const cases: [string, Partial<Construction>, boolean, number][] = [
    ['default', {}, false, 53],
    ['fittingSetbackMm 30', { fittingSetbackMm: 30 }, true, 51.4],
    ['grooved back 8 mm, lip 10', { back: 'grooved', backThicknessMm: 8, backLipMm: 10 }, true, 51.8],
  ];
  for (const [name, construction, front, depth] of cases) {
    for (const k of ['short', 'long'] as const) {
      const design = piece(55, 'hinged', construction);
      assert.ok(Math.abs(fittingDepthOf(design).depth - depth) < 1e-6, `${name}: clear fitting depth ${fittingDepthOf(design).depth}`);
      const it = addItem(design, k);
      assert.equal(!!it.front, front, `${name} ${k}: ${front ? 'front' : 'side'}-facing`);
      assert.deepEqual(hangingFindings(design), [], `${name} ${k}: no hanging-depth finding`);
    }
  }
});

test('bug 1 · on the public defaults the facing is unchanged, open and hinged, at 53 to 57 cm', () => {
  for (const doors of ['none', 'hinged'] as const) for (const d of [53, 54, 54.9, 55, 55.5, 56, 57]) {
    const design = piece(d, doors);
    for (const k of ['short', 'long'] as const) assert.equal(!!addItem(piece(d, doors), k).front, d < 55, `${doors} ${d} cm ${k}`);
    assert.equal(createWardrobeGeometry(() => design as never).newItem('short', 100).front === true, d < 55, `${doors} ${d} cm newItem`);
  }
});

test('bug 1 · behind sliding doors the tracks take the depth: a rail faces front until hangers clear them', () => {
  for (const d of [53, 54, 54.9, 55, 55.5, 56, 57, 65, 66]) {
    const design = piece(d, 'hinged', {}, { sliding: {} }), clear = fittingDepthOf(design).depth;
    const it = addItem(design, 'long');
    assert.equal(!!it.front, clear < 53, `${d} cm, ${clear.toFixed(1)} cm behind the tracks`);
    assert.deepEqual(hangingFindings(design), [], `${d} cm: the check accepts the rail Add item hung`);
  }
});
