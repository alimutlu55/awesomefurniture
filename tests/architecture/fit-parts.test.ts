import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { cabinetBoards } from '../../src/furniture/domain/boards/cabinet-boards';
import { piecefronts } from '../../src/furniture/domain/drawings/fronts';
import { fitDefects } from '../../src/build/domain/fit/fit-proof';
import { frontCapabilities } from '../../src/furniture/domain/part-capabilities';
import { cargoPulloutGeometry } from '../../src/furniture/domain/kitchen/cargo-pullout';
import { cornerLeast, cornerStripWidth } from '../../src/furniture/domain/kitchen/corner-widths';
import { createKitchenDesign, KITCHEN_PRESETS } from '../../src/furniture/domain/kitchen/kitchen-design';
import { type MakePiece, makePiece } from '../../src/build/domain/make-parts';
import { pieceHinges } from '../../src/furniture/domain/boards/piece-hinges';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { handleExtent, handlePlacement, HANDLES } from '../../src/catalogue/domain/wardrobe/handles';
import { HINGE_SPACER_CM } from '../../src/furniture/domain/boards/hinge-spacers';
import { doorOver } from '../../src/doors/domain/door-plans';
import { sectionWidths } from '../../src/furniture/domain/wardrobe/shape/wardrobe-shape';
import { FRAME, infillRects, slidingLeaves } from '../../src/furniture/domain/wardrobe/sliding-doors';
import { handleless } from '../helpers/handleless';

/** How each part makes room for the ones beside it: the faults the fit proof found, each held where it was put right. */
const platform = studioContext(platformCatalog());
const wardrobe = (change: object): EditorDesign => ({ ...createEditorState(platform), w: 60, h: 200, d: 50, n: 1, doors: 'hinged', dividers: [], secs: [[], [], [], [], [], []], ...change }) as EditorDesign;
const make = (design: EditorDesign): MakePiece => makePiece(PLATFORM_STUDIO, { pieces: [{ id: 1, name: 'Piece', x: 0, y: 0, z: 0, angle: 0, design }] }, 1)!;
const named = (mp: MakePiece, name: string) => mp.boards.filter(b => b.name === name);
const drawers = (n: number, h = 24) => [Array.from({ length: n }, () => ({ k: 'drawer', h, purpose: 'folded' })), [], [], [], [], []];

test('drawers behind a door get a strip only where its hinges, as they are hung, stand in their way', () => {
  const few = make(wardrobe({ secs: drawers(2) })), many = make(wardrobe({ secs: drawers(7) }));
  assert.equal(named(few, 'Hinge spacer').length, 0, 'the hinges find room over two drawers');
  assert.ok(named(many, 'Hinge spacer').length > 0, 'and none beside seven');
  for (const mp of [few, many]) assert.deepEqual(fitDefects(PLATFORM_STUDIO, mp), []);
  // A sloped top makes its door heavier and lower at one side: the strips follow the hinges it is really given.
  const sloped = make(wardrobe({ d: 45, shape: { template: 'sloped', top: [{ x: 0, y: 173 }, { x: 60, y: 200 }] }, secs: drawers(4, 22) }));
  assert.deepEqual(fitDefects(PLATFORM_STUDIO, sloped), []);
});

test('a strip stands behind the hinge plates of the upright it is on, a divider set back from the front too', () => {
  const mp = make(wardrobe({ w: 110, h: 110, dividers: [{ i: 0, orientation: 'vertical', x: 60, y0: 0, y1: 98 }],
    secs: [[...[0, 1, 2, 3].map(k => ({ k: 'drawer', h: 24, x: 0, w: 59, y: k * 24, purpose: 'folded' })), ...[0, 1, 2, 3].map(k => ({ k: 'drawer', h: 24, x: 61, w: 45, y: k * 24, purpose: 'folded' }))], [], [], [], [], []] }));
  assert.ok(named(mp, 'Hinge spacer').length > 0);
  for (const s of named(mp, 'Hinge spacer')) assert.ok(Math.abs(s.x1 - s.x0 - HINGE_SPACER_CM) < .001);
  assert.deepEqual(fitDefects(PLATFORM_STUDIO, mp), []);
});

test('the two doors of a pair hang at the same heights', () => {
  const d = wardrobe({ w: 100, secs: [[{ k: 'folded', h: 40, purpose: 'folded' }, { k: 'folded', h: 35, purpose: 'folded' }], [], [], [], [], []] }), boards = cabinetBoards(PLATFORM_STUDIO, d);
  const heights = [...pieceHinges(PLATFORM_STUDIO, d, boards, piecefronts(PLATFORM_STUDIO, d).fronts).values()].map(h => h.stations);
  assert.equal(heights.length, 2);
  assert.deepEqual(heights[0], heights[1]);
});

test('a shelf someone puts between two drawers stops behind their fronts', () => {
  const d = wardrobe({ doors: 'none', dividers: [{ i: 0, orientation: 'horizontal', x0: 0, x1: 56.4, y: 24 }],
    secs: [[{ k: 'drawer', h: 24, y: 0, x: 0, w: 56.4, purpose: 'folded' }, { k: 'drawer', h: 24, y: 25, x: 0, w: 56.4, purpose: 'folded' }], [], [], [], [], []] });
  const mp = make(d), front = named(mp, 'Drawer front')[0]!;
  for (const shelf of named(mp, 'Shelf')) assert.ok(shelf.z1 <= front.z0, `the shelf ends at ${shelf.z1}, the fronts begin at ${front.z0}`);
  assert.deepEqual(fitDefects(PLATFORM_STUDIO, mp), []);
});

test('a panel that does not open is not offered over what pulls out, and the reason is said', () => {
  const type = (secs: object) => frontCapabilities(PLATFORM_STUDIO, wardrobe({ secs }), '0.0.0')['type-fixed'];
  const over = type([[{ k: 'drawer', h: 24, purpose: 'folded' }, { k: 'folded', h: 60, purpose: 'folded' }], [], [], [], [], []]);
  assert.ok(over && over !== true && /drawer behind it could not come out/.test(over.blocked), JSON.stringify(over));
  assert.equal(type([[{ k: 'folded', h: 60, purpose: 'folded' }], [], [], [], [], []]), true);
});

test('the panes of a split sliding leaf do not meet inside the bar between them', () => {
  const d = wardrobe({ w: 240, h: 240, d: 64, n: 3, wt: [1, 1, 1, 1, 1, 1], fronts: { sliding: { build: 'aluminium', panels: { '0': { at: [80, 160] } } } } });
  const panes = infillRects(slidingLeaves(PLATFORM_STUDIO, d)[0]!), seen = infillRects(slidingLeaves(PLATFORM_STUDIO, d)[0]!, false);
  assert.equal(panes.length, 3);
  for (let k = 1; k < panes.length; k++) {
    assert.ok(panes[k]!.y0 - panes[k - 1]!.y1 >= .2 - 1e-9, 'the bar keeps its wall between their channels');
    assert.ok(Math.abs(seen[k]!.y0 - seen[k - 1]!.y1 - FRAME.transom) < 1e-9, 'and the bar alone shows between them');
  }
});

test('a handle stays on its door, whatever its length and the door\'s height', () => {
  for (const kind of HANDLES) for (const size of kind.sizes) for (const high of [35, 60, 90, 200]) {
    const door = { x0: 0, x1: 45, y0: 10, y1: 10 + high, door: true, hinge: 'left' as const }, handle = { kind, size }, long = handleExtent(handle, high).along;
    if (long > high) continue;
    const at = handlePlacement(door, handle, 100);
    assert.ok(at.y - long / 2 >= door.y0 - .01 && at.y + long / 2 <= door.y1 + .01, `${kind.key} ${size} on a door ${high} cm high: ${at.y} ± ${long / 2}`);
  }
});

test('a corner is as wide as its fronts and handles need, whatever was saved', () => {
  const base = createKitchenDesign(PLATFORM_STUDIO, 'base');
  assert.equal(cornerLeast(PLATFORM_STUDIO, base), 5, 'a 18 mm front, a bar handle 30 mm proud and 2 mm to pass');
  assert.equal(cornerStripWidth(PLATFORM_STUDIO, { ...base, cornerStrip: 4 }), 5);
  assert.equal(cornerStripWidth(PLATFORM_STUDIO, { ...handleless(base), cornerStrip: undefined }), 4);
});

test('every pull-out frame\'s moving parts stand inside its carcass, as wide as it is', () => {
  for (const p of KITCHEN_PRESETS) {
    const mp = make(createKitchenDesign(PLATFORM_STUDIO, p.unit, p.key)), { cargoPullouts } = piecefronts(PLATFORM_STUDIO, createKitchenDesign(PLATFORM_STUDIO, p.unit, p.key));
    // An appliance set into a worktop is bought, not made.
    if (!mp) continue;
    assert.deepEqual(fitDefects(PLATFORM_STUDIO, mp), [], p.key);
    for (const c of cargoPullouts) assert.ok(c.runners.moving.length && c.runners.still.length, `${p.key}: runners on both sides of the gap`);
  }
  const narrow = cargoPulloutGeometry(7.5, 10, 14.7, 74, 58);
  assert.ok(Math.max(...narrow.runners.moving.map(r => r.x1)) - Math.min(...narrow.runners.moving.map(r => r.x0)) < 11.4, 'the frame passes between the sides of a 15 cm unit');
});

test('a top too long for a sheet is not split at its step, and the partition under a step stops at the riser', () => {
  const top = [{ x: 0, y: 180 }, { x: 300, y: 180, partition: 0 }, { x: 300, y: 140, partition: 0 }, { x: 360, y: 140 }];
  const recessed = make(wardrobe({ w: 360, h: 180, n: 2, wt: [296.4, 58.2, 100, 100, 100, 100], doors: 'none', shape: { template: 'alcove', top } }));
  for (const b of named(recessed, 'Top')) assert.ok(b.x1 - b.x0 > 5, `a piece of top ${b.x1 - b.x0} cm wide`);
  assert.deepEqual(fitDefects(PLATFORM_STUDIO, recessed), []);
  // The welcome's stairs: a riser and its partition share an edge to within rounding.
  const stairs = make(wardrobe({ w: 330, h: 260, n: 4, wt: [40.9, 89.6, 133.2, 57.3, 100, 100], doors: 'none',
    shape: { template: 'room', top: [{ x: 0, y: 260 }, { x: 44.5, y: 260 }, { x: 44.5, y: 205 }, { x: 135, y: 205 }, { x: 270, y: 105 }, { x: 330, y: 105 }] } }));
  const riser = named(stairs, 'Top riser')[0]!, under = named(stairs, 'Partition').find(b => Math.abs(b.x0 - riser.x0) < .01)!;
  assert.ok(Math.abs(under.y1 - riser.y0) < .01 && !under.outline, 'square, up to the riser');
  assert.deepEqual(fitDefects(PLATFORM_STUDIO, stairs), []);
});

test('a door\'s hinges keep clear of a top steeper than 45 degrees', () => {
  const steep = make(wardrobe({ w: 100, h: 210, d: 60, n: 3, shape: { template: 'under-stairs', top: [{ x: 0, y: 63 }, { x: 72, y: 210 }, { x: 100, y: 210 }] } }));
  assert.deepEqual(fitDefects(PLATFORM_STUDIO, steep), []);
});

test('a hinge is never hung in a shelf board someone put behind the door', () => {
  for (let y = 12; y < 180; y += 4) {
    const shelved = wardrobe({ dividers: [{ i: 0, orientation: 'horizontal', x0: 0, x1: 56.4, y, held: 'pins' }] });
    const one = doorOver(PLATFORM_STUDIO, shelved, sectionWidths(PLATFORM_STUDIO, shelved), '0.0', '0.1');
    assert.ok('fronts' in one, JSON.stringify(one));
    const mp = make({ ...shelved, fronts: one.fronts, doors: one.doors });
    assert.equal(mp.boards.filter(b => b.stock === 'door').length, 1, 'one door over it');
    assert.deepEqual(fitDefects(PLATFORM_STUDIO, mp), [], `a shelf ${y} cm up`);
  }
});
