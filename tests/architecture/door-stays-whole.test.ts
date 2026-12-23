import { test } from 'node:test';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import assert from 'node:assert/strict';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { alone } from './rule-fixtures';
import { practiceAgent } from '../helpers/practice-designs';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createAccordionShelves } from '../../src/furniture/application/commands/accordion-shelves';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { cabinetDoorLeaves, cabinetDoors } from '../../src/furniture/domain/wardrobe/door-layout';
import { hangDoorsProblem } from '../../src/doors/domain/door-plans';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { pieceOf } from '../helpers/worked';
import { chooseInside, type ChosenInside } from '../../src/editing/application/projects/editor-scene';

/**
 * A door stays as the person hung it when what is behind it changes (the owner, 2026-12-22): a shelf or a partition added,
 * copied, widened or taken out behind a door never cuts the door, adds one or takes one away. Two doors that meet at a
 * shelf are a choice: a layout, or Separate on the door.
 */
const widths = (s: EditorDesign) => createWardrobeGeometry(PLATFORM_STUDIO, () => s).widths();
const r = (v: number) => Math.round(v * 100) / 100;
/** Every leaf as it is seen and hung: where it is, its hinge, handle, style and colour. */
const seen = (s: EditorDesign) => cabinetDoorLeaves(PLATFORM_STUDIO, s, widths(s)).map(l => ({ at: [r(l.x0), r(l.x1), r(l.y0), Number.isFinite(l.y1) ? r(l.y1) : 'top'], hinge: l.hinge, of: l.of, handle: l.handle, style: l.style, decor: l.decorId }));
const commands = (s: EditorDesign, said: string[] = []) => {
  const piece = pieceOf(s), choose = (change: Partial<ChosenInside>) => chooseInside(piece, change);
  return { ...createDesignCommands(PLATFORM_STUDIO, () => piece, { report: m => { said.push(m); } }, { fittings: undefined, items: PLATFORM_STUDIO, limits: PLATFORM_STUDIO.limits }), choose };
};
const wardrobe = (w: number, more: Partial<EditorDesign> = {}): EditorDesign => ({ ...createEditorState(PLATFORM_STUDIO), w, h: 200, d: 60, n: 1, doors: 'hinged', ...more });
const builds = (s: EditorDesign) => {
  return verifyPiece(PLATFORM_STUDIO, makePiece(PLATFORM_STUDIO, alone(s), 1)!).filter(d => /door|hinge|front/i.test(JSON.stringify(d))); };
const kitchen = (unit: 'base' | 'upper'): EditorDesign => ({ ...createEditorState(PLATFORM_STUDIO), ...createKitchenDesign(PLATFORM_STUDIO, unit), doors: 'hinged' });
/** The commands pointed at the open room at a height in a bay, as a tap there does. */
const inRoom = (c: ReturnType<typeof commands>, i: number, x: number, y: number) => { c.choose({ bay: i, item: -1, divider: -1, space: { i, x, y } }); return c; };

test('a shelf added inside leaves the door as it was, on every kind of piece, one door or a pair', () => {
  const pieces: [string, EditorDesign][] = [['wardrobe, one door', wardrobe(55)], ['wardrobe, a pair', wardrobe(100)], ['kitchen base unit', kitchen('base')],
    ['kitchen wall unit', kitchen('upper')], ['two bays', wardrobe(120, { n: 2 })]];
  for (const [name, s] of pieces) {
    const before = seen(s), boards = s.dividers.length;
    assert.ok(before.length, name + ' has a door');
    for (let k = 1; k <= 2; k++) {
      commands(s).addShelfBoard();
      if (s.dividers.length === boards) break;
      assert.deepEqual(seen(s), before, `${name}, shelf ${k}`);
    }
    assert.ok(s.dividers.length > boards, name + ' has its shelf');
  }
});

test('a door set by hand keeps all of its settings over the shelf, and a space left open stays open', () => {
  const s = wardrobe(55), c = commands(s);
  s.fronts = { ...s.fronts, leaves: { '0.0': { hinge: 'right', style: 'shaker' }, '0.0.0': { stop90: true } } };
  const before = seen(s);
  c.addShelfBoard();
  assert.deepEqual(seen(s), before);
  assert.equal(s.fronts!.leaves!['0.0.0']!.stop90, true);
  const open = wardrobe(120, { n: 2, fronts: { leaves: { '1.0': { leaves: 0 } } } }), was = seen(open);
  inRoom(commands(open), 1, 20, 100).addShelfBoard();
  assert.equal(open.dividers.length, 1); assert.deepEqual(seen(open), was, 'no door appears on the open side');
});

test('a partition behind the door, over the shelf or the whole height, leaves the door as it was', () => {
  const s = wardrobe(100), c = commands(s), before = seen(s);
  c.addShelfBoard();
  inRoom(c, 0, 40, 150).addSpaceDivider();
  assert.deepEqual(s.dividers.map(d => d.orientation), ['horizontal', 'vertical']); assert.deepEqual(seen(s), before, 'over the shelf');
  const whole = wardrobe(100), w = seen(whole);
  inRoom(commands(whole), 0, 40, 100).addSpaceDivider();
  assert.equal(whole.dividers.length, 1); assert.deepEqual(seen(whole), w, 'the whole height');
});

test('a shelf copied, taken out, or made as wide as the piece leaves the door as it was', () => {
  const s = wardrobe(55), c = commands(s), before = seen(s);
  c.addShelfBoard();
  c.choose({ divider: 0, item: -1 }); assert.ok(c.duplicateDivider()); assert.equal(s.dividers.length, 2); assert.deepEqual(seen(s), before, 'copied');
  c.choose({ divider: 1 }); c.removeDivider(); assert.deepEqual(seen(s), before, 'one taken out');
  c.choose({ divider: 0 }); c.removeDivider(); assert.equal(s.dividers.length, 0); assert.deepEqual(seen(s), before, 'both taken out');
  const wide = wardrobe(55); commands(wide).addShelfBoard();
  const full = widths(wide)[0]!;
  assert.ok(commands(wide).setShelfWidth(0, full - 15)); assert.deepEqual(seen(wide), before, 'made shorter');
  assert.ok(commands(wide).setShelfWidth(0, full, undefined, { preview: true })); assert.deepEqual(seen(wide), before, 'slid back to its whole width');
});

test('two doors that meet at a shelf both stay when another goes in, and a door across two bays too', () => {
  const s = wardrobe(55), c = commands(s);
  c.addShelfBoard();
  assert.ok(c.separateDoors('0.0'), 'two doors are the person\'s choice');
  const two = seen(s); assert.equal(two.length, 2);
  inRoom(c, 0, 20, 150).addShelfBoard();
  assert.equal(s.dividers.length, 2); assert.deepEqual(seen(s), two);
  const over = wardrobe(100, { n: 2 }), o = commands(over);
  assert.ok(o.joinDoor('0.0', 'right')); const one = seen(over);
  inRoom(o, 1, 20, 100).addShelfBoard();
  assert.equal(over.dividers.length, 1); assert.deepEqual(seen(over), one);
});

test('a shelf taken out from between two doors leaves one door that hangs', () => {
  const s = wardrobe(55), c = commands(s), before = seen(s);
  c.addShelfBoard(); c.separateDoors('0.0');
  c.choose({ divider: 0 }); c.removeDivider();
  assert.deepEqual(seen(s).map(l => l.at), before.map(l => l.at));
});

test('the door over the shelf is one door everywhere: separated by choice, made and hung', () => {
  const s = wardrobe(55), c = commands(s);
  c.addShelfBoard();
  assert.deepEqual(cabinetDoors(PLATFORM_STUDIO, s, widths(s)).map(d => [d.openings.length, d.of]), [[2, 1]]);
  assert.deepEqual(builds(s), []);
  const t = wardrobe(100), k = commands(t); k.addShelfBoard(); inRoom(k, 0, 40, 150).addSpaceDivider();
  assert.deepEqual(cabinetDoors(PLATFORM_STUDIO, t, widths(t)).map(d => [d.openings.length, d.of]), [[3, 2]]);
  assert.deepEqual(builds(t), []);
});

test('an assistant that puts a shelf behind a door leaves the door whole too', async () => {
  const agent = practiceAgent(), made = await agent.call('start_design', { spec: { specVersion: 1, room: { width: 300, depth: 300, height: 260 },
    wardrobes: [{ against: 1, from: 20, width: 55, height: 200, steps: [{ do: 'doors', layout: 'bay' }, { do: 'place-shelf', bay: 1, at: 80 }] }] } });
  assert.equal(made.ok, true, JSON.stringify(made.problems));
  const view = await agent.call('view_design', { design: made.design, piece: 1 });
  assert.equal(view.fronts.length, 1, JSON.stringify(view.fronts));
});

test('a bay split in two keeps the front closed as it was, and every other bay its own door', () => {
  const s = wardrobe(160, { n: 2, wt: [100, 55, 100, 100, 100, 100], fronts: { openByDefault: true, leaves: { '0.0': { leaves: 2 }, '1.0': { leaves: 1, hinge: 'left', style: 'shaker' } } } }), last = seen(s).at(-1);
  assert.equal(seen(s).length, 3);
  assert.ok(commands(s).splitBay()); assert.equal(s.n, 3);
  assert.deepEqual(cabinetDoors(PLATFORM_STUDIO, s, widths(s)).map(d => [d.bay, d.of]), [[0, 1], [1, 1], [2, 1]]);
  assert.deepEqual({ ...seen(s).at(-1), at: 0 }, { ...last, at: 0 }, 'the door of the bay beside it');
  const open = wardrobe(100, { fronts: { leaves: { '0.0': { leaves: 0 } } } });
  assert.ok(commands(open).splitBay()); assert.deepEqual(seen(open), [], 'an open bay stays open in both halves');
});

test('shelves spread open with two fingers, a bay filled by the app and a bay cleared leave the door as it was', () => {
  const s = wardrobe(55), before = seen(s), { changeAccordionShelf } = createAccordionShelves({ studioCtx: PLATFORM_STUDIO });
  for (const n of [1, 2]) { assert.ok(changeAccordionShelf(pieceOf(s), 0, 25, 100, 1)); assert.equal(s.dividers.length, n); assert.deepEqual(seen(s), before, `${n} shelves`); }
  assert.ok(changeAccordionShelf(pieceOf(s), 0, 25, 100, -1)); assert.deepEqual(seen(s), before, 'pinched back');
  commands(s).clearSection(0); assert.equal(s.dividers.length, 0); assert.deepEqual(seen(s), before, 'cleared');
  const filled = wardrobe(200, { h: 230 }), was = seen(filled);
  commands(filled).autofill(0);
  assert.ok(filled.dividers.length > 0, 'the plan has boards'); assert.deepEqual(seen(filled), was, 'filled');
});

test('Hinged and Glass hang one door over the shelves, however many there are and however close (the owner, 2026-12-22)', () => {
  const pieces: [string, () => EditorDesign][] = [['wardrobe, one door', () => wardrobe(55, { doors: 'none' })], ['wardrobe, a pair', () => wardrobe(100, { doors: 'none' })],
    ['kitchen base unit', () => ({ ...kitchen('base'), doors: 'none' })], ['kitchen wall unit', () => ({ ...kitchen('upper'), doors: 'none' })]];
  for (const [name, make] of pieces) for (const kind of ['hinged', 'glass'] as const) {
    const bare = make(); commands(bare).setDoors(kind);
    const whole = seen(bare).map(l => l.at);
    assert.ok(whole.length, name + ' takes doors with nothing in it');
    for (let shelves = 1; shelves <= 4; shelves++) {
      const s = make(), boards = s.dividers.length;
      for (let k = 0; k < shelves; k++) commands(s).addShelfBoard();
      if (s.dividers.length < boards + shelves) break;
      assert.equal(hangDoorsProblem(PLATFORM_STUDIO, s, widths(s), kind), undefined, `${name}, ${shelves} shelves: ${kind} is offered`);
      commands(s).setDoors(kind);
      assert.deepEqual([s.doors, seen(s).map(l => l.at)], [kind, whole], `${name}, ${shelves} shelves, ${kind}`);
      assert.deepEqual(builds(s), [], `${name}, ${shelves} shelves, ${kind} can be built`);
    }
  }
});

test('where no door goes, Hinged says why and changes nothing', () => {
  const s = wardrobe(160, { doors: 'none' }), before = JSON.stringify(s), said: string[] = [];
  commands(s, said).setDoors('hinged');
  assert.equal(JSON.stringify(s), before);
  assert.match(said.join(' '), /160 cm wide/);
});

test('Hinged in place of sliding doors hangs whole doors over the shelves too, and doors hung before the sliding ones come back as they were', () => {
  const s = wardrobe(118, { doors: 'none' });
  for (let k = 0; k < 3; k++) commands(s).addShelfBoard();
  assert.ok(commands(s).setSlidingDoors({ leaves: 2 }));
  assert.equal(hangDoorsProblem(PLATFORM_STUDIO, s, widths(s), 'hinged'), undefined);
  commands(s).setDoors('hinged');
  assert.equal(s.fronts?.sliding, undefined);
  assert.equal(seen(s).length, 2, 'a pair over the whole bay');
  commands(s).layOutDoors('lower');
  const lower = seen(s).map(l => l.at);
  assert.ok(commands(s).setSlidingDoors({ leaves: 2 }));
  commands(s).setDoors('hinged');
  assert.deepEqual(seen(s).map(l => l.at), lower, 'the lower doors only, as before');
});
