import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { everyDesign } from './built-designs';
import { wardrobe } from './rule-fixtures';
import { createDesignCommands } from '../../src/furniture/application/commands/design-commands';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { interiorOf, type InteriorBoard, type Rect } from '../../src/furniture/domain/interior/interior';
import { removeShelfBoard, shelfBoardAt, type ShelfBoardRef } from '../../src/furniture/domain/interior/shelf-boards';
import { horizontalDividerOrdinate } from '../../src/furniture/domain/wardrobe/carcass';
import type { EditorDesign, EditorItem } from '../../src/design/domain/wardrobe/editor-design';
import { hasTrait } from '../../src/design/domain/wardrobe/fittings';
import { isKitchen } from '../../src/design/domain/furniture/furniture-traits';

/** Taking out a shelf board an opening brings with it (furniture/domain/interior/shelf-boards.ts): the two rooms join, no other
 * board changes, and nothing passes the heights set for the piece. */

const base = { w: 104, h: 220, d: 60, n: 1, wt: [1], doors: 'none' as const };
const piece = (secs: EditorItem[], dividers: EditorDesign['dividers'] = []) => wardrobe({ ...base, secs: [secs], dividers });
const rules = (design: EditorDesign) => createWardrobeGeometry(PLATFORM_STUDIO, () => ({ ...design, sel: 0, item: -1, divider: -1, space: null }));
const key = (r: Rect) => [r.x0, r.x1, r.y0, r.y1].map(v => Math.round(v * 10) / 10).join(' ');
const boards = (design: EditorDesign, bay = 0) => interiorOf(PLATFORM_STUDIO, design)[bay]!.boards;
const applied = (design: EditorDesign, ref: ShelfBoardRef, r: Extract<ReturnType<typeof removeShelfBoard>, { ok: true }>): EditorDesign =>
  ({ ...design, secs: design.secs.map((s, i) => i === ref.bay ? r.secs : s), dividers: r.dividers });
const top = (item: number): ShelfBoardRef => ({ bay: 0, item, edge: 'top' });
/** The line a board lies on: two boards a thickness apart at most are the same line (a top board and the bottom board
 * of what stands on it). */
const onLine = (a: Rect, b: Rect) => a.y0 <= b.y1 + .05 && b.y0 <= a.y1 + .05 && a.x0 < b.x1 && b.x0 < a.x1;

test('the board between two open shelf rooms comes out and leaves one room, within the heights set for the piece', () => {
  const design = piece([{ k: 'shelf', h: 30 }, { k: 'shelf', h: 30 }, { k: 'shelf', h: 30 }]), most = rules(design).effectiveMax('shelf');
  assert.ok(most >= 60, 'the platform takes an open shelf room of 60 cm');
  const before = boards(design), r = removeShelfBoard(PLATFORM_STUDIO, design, top(0));
  assert.ok(r.ok, r.ok ? '' : r.reason);
  assert.deepEqual(r.secs.map(it => [it.k, it.h, it.y]), [['shelf', 60, 0], ['shelf', 30, 60]], 'one room of 60 cm, the room over it where it stood');
  assert.equal(r.item, 0);
  assert.equal(r.note, undefined);
  const after = boards(applied(design, top(0), r));
  assert.deepEqual(after.map(key).sort(), before.filter(b => !('item' in b.owner && b.owner.item === 0)).map(key).sort(), 'every other board where it was');
});

test('where no use fits the joined room, it is left free and says the height that is set', () => {
  // Two rooms of folded clothes: together they are taller than a folded shelf may be.
  const design = piece([{ k: 'folded', h: 30, purpose: 'folded' }, { k: 'folded', h: 30, purpose: 'folded' }, { k: 'drawer', h: 22 }]);
  const most = rules(design).effectiveMax('folded');
  assert.ok(most < 60);
  const before = boards(design), r = removeShelfBoard(PLATFORM_STUDIO, design, top(0));
  assert.ok(r.ok, r.ok ? '' : r.reason);
  assert.deepEqual(r.secs.map(it => it.k), ['drawer'], 'the two rooms are free room now; the drawer stays');
  assert.equal(r.secs[0]!.y, 60, 'where it stood');
  assert.equal(r.item, -1);
  assert.match(r.note ?? '', new RegExp(`${most} cm at most`));
  const made = applied(design, top(0), r), after = boards(made);
  assert.equal(after.length, before.length - 1, 'only the one board is gone');
  assert.ok(!after.some(b => onLine(b, before.find(q => 'item' in q.owner && q.owner.item === 0)!)), 'nothing lies where it was');
  assert.ok(before.filter(b => !('item' in b.owner && b.owner.item === 0)).every(b => after.some(a => onLine(a, b))), 'the board the drawer stands on is still there');
  const [room] = interiorOf(PLATFORM_STUDIO, made)[0]!.openings.filter(o => o.y0 < 20);
  assert.ok(room && room.y1 - room.y0 > 55 && !room.uses.length, 'one free room of the two');
});

test('a board a drawer stands on stays, and the answer says so', () => {
  const design = piece([{ k: 'shelf', h: 30 }, { k: 'drawer', h: 22 }]), r = removeShelfBoard(PLATFORM_STUDIO, design, top(0));
  assert.ok(!r.ok);
  assert.match(r.reason, /Drawer stands on this shelf/);
});

test('under a rail the rail\'s room reaches down, as far as a rail\'s room may be', () => {
  const low = piece([{ k: 'shoe', h: 24 }, { k: 'short', h: 92 }]), r = removeShelfBoard(PLATFORM_STUDIO, low, top(0));
  assert.ok(r.ok, r.ok ? '' : r.reason);
  assert.deepEqual(r.secs.map(it => [it.k, it.h, it.y]), [['short', 116, 0]]);
  assert.ok(116 <= rules(low).effectiveMax('short'));
  const tall = piece([{ k: 'folded', h: 30, purpose: 'folded' }, { k: 'short', h: 106 }]), most = rules(tall).effectiveMax('short');
  assert.ok(136 > most);
  const t = removeShelfBoard(PLATFORM_STUDIO, tall, top(0));
  assert.ok(t.ok, t.ok ? '' : t.reason);
  assert.deepEqual(t.secs.map(it => [it.k, it.h, it.y]), [['short', 106, 30]], 'the rail keeps its height; the room under it is free');
  assert.match(t.note ?? '', new RegExp(`${most} cm at most`));
});

test('with free room over it, the room under the board takes it up to the next board', () => {
  const design = piece([{ k: 'shelf', h: 30 }], [{ i: 0, orientation: 'horizontal', x0: 0, x1: 100.4, y: horizontalDividerOrdinate(50) }]);
  const r = removeShelfBoard(PLATFORM_STUDIO, design, top(0));
  assert.ok(r.ok, r.ok ? '' : r.reason);
  assert.deepEqual(r.secs.map(it => [it.k, it.h]), [['shelf', 50]], 'up to the loose board, which is now the board over it');
  assert.deepEqual(boards(applied(design, top(0), r)).map(b => 'divider' in b.owner), [true]);
  // Nothing over it but the top of the piece: an open shelf room may not be that tall, so the room is left free.
  const open = piece([{ k: 'shelf', h: 30 }]), o = removeShelfBoard(PLATFORM_STUDIO, open, top(0));
  assert.ok(o.ok, o.ok ? '' : o.reason);
  assert.deepEqual(o.secs, []);
  assert.deepEqual(boards(applied(open, top(0), o)), []);
});

test('the board a room stands on comes out too: the room reaches down, or its other board stays as a board', () => {
  const design = piece([{ k: 'shelf', h: 30, y: 20 }]);
  const own = boards(design).filter(b => 'item' in b.owner).map(b => 'item' in b.owner ? b.owner.edge : '');
  assert.deepEqual(own.sort(), ['bottom', 'top']);
  const r = removeShelfBoard(PLATFORM_STUDIO, design, { bay: 0, item: 0, edge: 'bottom' });
  assert.ok(r.ok, r.ok ? '' : r.reason);
  assert.deepEqual(r.secs.map(it => [it.k, it.h, it.y]), [['shelf', 50, 0]]);
  // Too high over the base for one room: the room is left free and the board over it stays where it is.
  const high = piece([{ k: 'shelf', h: 30, y: 60 }]), lid = boards(high).find(b => 'item' in b.owner && b.owner.edge === 'top')!;
  const h = removeShelfBoard(PLATFORM_STUDIO, high, { bay: 0, item: 0, edge: 'bottom' });
  assert.ok(h.ok, h.ok ? '' : h.reason);
  assert.deepEqual(h.secs, []);
  const left = boards(applied(high, top(0), h));
  assert.deepEqual(left.map(key), [key(lid)], 'the same board, now one of its own');
  assert.ok('divider' in left[0]!.owner);
});

test('a tap finds an opening\'s board, and leaves a drawer\'s and a loose board to what they are', () => {
  const design = piece([{ k: 'shelf', h: 30 }, { k: 'drawer', h: 22 }], [{ i: 0, orientation: 'horizontal', x0: 0, x1: 100.4, y: horizontalDividerOrdinate(120) }]);
  const floor = rules(design).interiorFloor();
  assert.deepEqual(shelfBoardAt(PLATFORM_STUDIO, design, 0, 50, floor + 29), top(0), 'on the board');
  assert.deepEqual(shelfBoardAt(PLATFORM_STUDIO, design, 0, 50, floor + 27), top(0), 'a finger\'s width under it');
  assert.equal(shelfBoardAt(PLATFORM_STUDIO, design, 0, 50, floor + 15), null, 'in the room');
  assert.equal(shelfBoardAt(PLATFORM_STUDIO, design, 0, 50, floor + 31), null, 'a finger\'s width over it is the drawer standing on it');
  assert.equal(shelfBoardAt(PLATFORM_STUDIO, design, 0, 50, floor + 51), null, 'the board over the drawer is the drawer\'s');
  assert.equal(shelfBoardAt(PLATFORM_STUDIO, design, 0, 50, floor + 121), null, 'a loose board is chosen as a board already');
});

test('the Remove command joins the rooms in one undo step, chooses the joined room, and says why a board stays', () => {
  const platform = studioContext(platformCatalog());
  const edit = (secs: EditorItem[]) => {
    const state = Object.assign(piece(secs), { sel: 0, item: 0, divider: -1, space: null as { i: number; x: number; y: number } | null });
    const said: string[] = [], selected: unknown[] = [];
    let steps = 0;
    const commands = createDesignCommands(PLATFORM_STUDIO, () => state as never,
      { report: m => said.push(m), checkpoint: () => { steps++; }, selectionChanged: v => selected.push(v) }, { fittings: undefined, items: platform, limits: platform.limits });
    return { state, said, selected, commands, steps: () => steps };
  };
  const joined = edit([{ k: 'shelf', h: 30 }, { k: 'shelf', h: 30 }]);
  assert.equal(joined.commands.removeShelfBoard(top(0)), true);
  assert.deepEqual(joined.state.secs[0]!.map(it => [it.k, it.h]), [['shelf', 60]]);
  assert.equal(joined.state.item, 0, 'the joined room is the chosen fitting');
  assert.equal(joined.steps(), 1, 'one undo step');
  assert.deepEqual(joined.said, [], 'a removal that went through says nothing');
  const freed = edit([{ k: 'folded', h: 30, purpose: 'folded' }, { k: 'folded', h: 30, purpose: 'folded' }]);
  assert.equal(freed.commands.removeShelfBoard(top(0)), true);
  assert.deepEqual(freed.state.secs[0], []);
  assert.equal(freed.state.item, -1);
  assert.ok(freed.state.space && freed.state.space.i === 0, 'the free room is chosen');
  assert.deepEqual(freed.selected, [{ pillOn: true, deep: true }]);
  assert.match(freed.said[0]!, /^Folded shelf: \d+ cm at most, so the room is left free\.$/);
  const kept = edit([{ k: 'shelf', h: 30 }, { k: 'drawer', h: 22 }]), was = JSON.stringify(kept.state.secs);
  assert.equal(kept.commands.removeShelfBoard(top(0)), false);
  assert.equal(JSON.stringify(kept.state.secs), was);
  assert.equal(kept.steps(), 0, 'nothing to undo');
  assert.deepEqual(kept.said, ['Drawer stands on this shelf. Move or remove it first.']);
});

test('in every design the app builds, a board comes out alone and nothing passes a height that is set', () => {
  let out = 0, joined = 0, freed = 0, kept = 0;
  for (const [name, design] of everyDesign()) {
    if (isKitchen(design)) continue;
    interiorOf(PLATFORM_STUDIO, design).forEach((bay, i) => {
      const sec = design.secs[i] ?? [], g = createWardrobeGeometry(PLATFORM_STUDIO, () => ({ ...design, sel: i, item: -1, divider: -1, space: null }));
      const own = bay.boards.filter((b): b is InteriorBoard & { owner: { item: number; edge: 'top' | 'bottom' } } => 'item' in b.owner && hasTrait(sec[b.owner.item]!.k, 'opening'));
      for (const board of own) {
        const ref = { bay: i, item: board.owner.item, edge: board.owner.edge }, r = removeShelfBoard(PLATFORM_STUDIO, design, ref), at = `${name}, bay ${i + 1}, ${sec[ref.item]!.k} ${ref.edge}`;
        if (!r.ok) { assert.ok(r.reason.length > 10, at); kept++; continue; }
        out++; if (r.item >= 0) joined++; else freed++;
        const made = applied(design, ref, r), after = interiorOf(PLATFORM_STUDIO, made)[i]!.boards, rest = bay.boards.filter(b => b !== board);
        const alone = bay.boards.filter(b => 'item' in b.owner && b.owner.item === ref.item && b.owner.edge === ref.edge).length === 1;
        assert.ok(alone, at + ': a board in one stretch');
        assert.ok(rest.every(b => after.some(a => onLine(a, b))), at + ': every other board is still there');
        assert.ok(after.every(a => rest.some(b => onLine(a, b))), at + ': and no board is new');
        const rulesAfter = createWardrobeGeometry(PLATFORM_STUDIO, () => ({ ...made, sel: i, item: -1, divider: -1, space: null }));
        assert.ok(rulesAfter.sectionLayoutValid(i), at + ': the bay is still a valid one');
        // No fitting is taller than its most height unless it was already (a height it had is kept, never raised).
        const was = new Map(sec.map(it => [it.k + ' ' + it.h, true]));
        for (const it of r.secs) assert.ok(it.h <= g.effectiveMax(it.k) + .01 || was.has(it.k + ' ' + it.h), `${at}: ${it.k} ${it.h} cm is within ${g.effectiveMax(it.k)} cm`);
        // Other fittings stand where they stood.
        const lay = g.computeLayout(i), layAfter = rulesAfter.computeLayout(i);
        r.secs.forEach((it, j) => {
          const from = sec.findIndex(q => q.k === it.k && q.h === it.h && q.purpose === it.purpose && Math.abs(lay[sec.indexOf(q)]!.y0 - layAfter[j]!.y0) < .01);
          assert.ok(from >= 0 || j === r.item, `${at}: ${it.k} stands where it stood`);
        });
      }
    });
  }
  assert.ok(out > 60 && joined > 20 && freed > 20 && kept > 0, `boards out ${out} (rooms joined ${joined}, left free ${freed}), kept ${kept}`);
});
