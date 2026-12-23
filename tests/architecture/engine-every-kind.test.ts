// Design check on every kind of piece (C4): contents and carriers come from the openings' items whatever the piece is
// (engine/physics/contents.ts), so a kitchen shelf is checked as a wardrobe shelf is; hinge, lift and runner loads cover
// every front and fitting. Loads never block (nothing certain is over a limit here).
import type { DrawingInput } from '../../src/furniture/domain/placed-piece';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { closedKitchen } from '../helpers/closed-kitchen';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildModel } from '../../src/checks/domain/build-model';
import { evaluate } from '../../src/checks/domain/rules/rule-packs';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';

const one = (design: EditorDesign): DrawingInput => ({ pieces: [{ id: 4, name: 'P', x: 0, y: 0, z: 0, angle: 0, design }] });
const sagOf = (design: EditorDesign) => evaluate(PLATFORM_STUDIO, buildModel(PLATFORM_STUDIO, one(design))).findings.filter(f => f.id.startsWith('engineering:shelf-sag'));

test('a 120 cm kitchen shelf of dishes warns in Design check as a 120 cm wardrobe shelf of the same load does', () => {
  // A wardrobe bay and a tall kitchen unit both 120 cm inside, their shelves kept for plates and glasses.
  const shelves = [{ k: 'shelf', h: 35, purpose: 'dishes' }, { k: 'shelf', h: 35, purpose: 'dishes' }];
  const wardrobe = { ...createInitialDesign(), w: 123.6, h: 220, d: 58, n: 1, wt: [1], dividers: [],
    secs: [[...shelves, { k: 'short', h: 106 }], [], [], [], [], []] } as EditorDesign;
  const kitchen = { ...closedKitchen('tall', PLATFORM_STUDIO), w: 123.6, dividers: [], secs: [shelves, [], [], [], [], []] } as EditorDesign;
  const w = sagOf(wardrobe), k = sagOf(kitchen);
  assert.ok(w.length && k.length, 'both shelves are checked');
  assert.deepEqual([...new Set(k.map(f => f.severity))], [...new Set(w.map(f => f.severity))], 'the same severity');
  assert.deepEqual([...new Set(k.map(f => f.severity))], ['warning'], 'a warning: what may be kept never blocks');
  for (const f of k) assert.match(f.title, /Plates & glasses/);
  // The same shelf 45 cm across carries its dishes: no warning, as in a wardrobe. (60 cm is too long for a stack of them on
  // an open shelf, which may sag 1/200 of its span; shelf-loads.test.ts.)
  assert.equal(sagOf({ ...kitchen, w: 48.6 }).length, 0);
});

test('a hinged door and a drawer are each checked on what holds them, on every kind of piece (a lift-up front where its lift fitting is rated)', () => {
  for (const design of [closedKitchen('upper', PLATFORM_STUDIO, 'upper'), closedKitchen('base', PLATFORM_STUDIO, 'drawers'), { ...createInitialDesign(), doors: 'hinged' } as EditorDesign]) {
    const loads = buildModel(PLATFORM_STUDIO, one(design)).pieces[0]!.loads.map(l => l.kind);
    const fronts = design.secs.flat().some(it => it.k === 'drawer') ? 'runner-load' : 'hinge-load';
    assert.ok(loads.includes(fronts), `${design.product ?? 'wardrobe'}: ${fronts}`);
  }
});
