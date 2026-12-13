import '../helpers/install-platform';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alone } from './rule-fixtures';
import { editorOn } from './fitting-heights-probe';
import { FITTINGS, fitting, hasTrait, type FittingDef } from '../../src/domain/wardrobe/fittings';
import { NATURES, type Nature } from '../../src/domain/wardrobe/part-natures';
import { natureOf, nextStanding, settledItem, standsAlone } from '../../src/domain/interior/chosen-part';
import { fittingFit } from '../../src/domain/furniture/fitting-fit';
import { createInitialDesign } from '../../src/domain/wardrobe/default-design';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { holdsShelves } from '../../src/domain/kitchen/cupboard-shelves';
import { makePiece } from '../../src/domain/make/make-parts';
import type { EditorDesign, EditorItem } from '../../src/domain/wardrobe/editor-design';
import type { EditorState } from '../../src/application/projects/editor-scene';

/**
 * Part natures (part-natures.ts): every fitting kind says what it is, physically, and keeps what that promises, in a piece
 * it goes in. A new kind that breaks a promise fails here with the promise named.
 *
 *   1. Only a thing is chosen. A space is never the selection, on any route (the one normaliser, the keyboard).
 *   2. A thing is made. Make sets something out for every part, assembly and room; for a space only the shelf boards
 *      that close it and what joins boards: no hardware of its own, nothing bought for it.
 *   3. A space is not a kind. It is the room boards leave (interiorOf), not something saved.
 *   4. A thing is chosen as its body. What is outlined and sized when it is chosen is what it draws.
 *
 * What the code does not keep yet is listed in DEBT. A list there may only shrink: fix the code and take the entry out;
 * never add one. That a tap chooses only what is drawn is checked in a browser (scripts/check-empty-space-selection.cjs,
 * scripts/check-fitting-tools.cjs).
 */
const DEBT = {
  /** Spaces still saved as a fitting kind: free space keeps a stack's fittings apart, and a Shelves fitting keeps its
   * shelves. Neither is a thing to the person: both are spaces by nature, so nothing chooses, sizes or lists them as one.
   * Taking them out of the saved design is the one-model work (docs/cabinet-standard-tasks.md, C2). */
  savedSpaces: ['void', 'cupboard'],
  /** Things Make sets nothing out for: the piece is cut, drilled and bought the same with or without them. An appliance
   * that stands in its housing with no line to buy, nothing that fixes it and no cut-out for it (a sink's basin, a hood). */
  nothingMade: ['sink', 'oven', 'microwave', 'washer', 'dryer', 'hood'],
  /** Things whose body is drawn outside the room they are saved in (a basin and tap in the worktop, nothing in the cabinet
   * under them): chosen, their outline, sizes and handles are drawn round that empty room, which is the space they keep
   * clear, not their body. */
  bodyElsewhere: ['sink'],
};

const defs = FITTINGS as readonly FittingDef[];
const natures = Object.keys(NATURES) as Nature[];
const state = (design: EditorDesign): EditorState => ({ ...structuredClone(design), sel: 0, item: -1, divider: -1, space: null }) as EditorState;

/** A piece `kind` goes in, emptied: the first kitchen unit that takes it, as wide as the kind is made, else a wardrobe. */
function pieceFor(def: FittingDef): EditorState {
  for (const unit of ['base', 'tall', 'upper'] as const) {
    const base = createKitchenDesign(unit), w = Math.max(Math.min(base.w, def.fits.maxWidth ?? Infinity), def.fits.minWidth + 4);
    const design = { ...base, w, doors: 'none' as const, secs: base.secs.map(() => []) };
    if (def.kitchen && !def.kitchen.inWardrobes && fittingFit(design, def.key).ok) return state(design);
  }
  const base = createInitialDesign();
  return state({ ...base, w: 120, n: 2, wt: [1, 1, 1, 1, 1, 1], doors: 'none', secs: base.secs.map(() => []), profile: { ...base.profile, allowLift: true } });
}
/** One fitting of the kind as Add item starts it; a fitting that holds shelves with none (the space alone). */
const one = (def: FittingDef): EditorItem => ({ k: def.key, h: def.height, ...(holdsShelves(def.key) ? { shelves: [] } : {}) }) as EditorItem;
/** What Make sets out for a piece: every board cut (by name and size), and the hardware placed and bought (by kind). */
function setOut(design: EditorDesign): { boards: string[]; hardware: string[] } {
  const mp = makePiece(alone(design), 1);
  assert.ok(mp, 'Make sets the piece out');
  return { boards: mp.boards.map(b => `${b.name} ${b.cut.length}x${b.cut.width}x${b.cut.thickness}`).sort(),
    hardware: [...mp.fittings.map(f => `${f.kind} ${f.size ?? ''} ${f.item ?? ''}`), ...mp.buy.map(l => `buy ${l.kind} ${l.size ?? ''} ${l.item ?? ''} x${l.qty}`)].sort() };
}
const hardwareKind = (line: string) => line.replace(/^buy /, '').split(' ')[0]!;

test('part natures · every kind says what it is, and a room is an opening with a use', () => {
  for (const def of defs) {
    assert.ok(natures.includes(def.nature), `${def.key}: nature is one of ${natures.join(', ')}`);
    assert.equal(natureOf(def.key), def.nature);
    // The trait rules read (interior.ts, shelf-boards.ts) and the nature say the same thing.
    if (def.nature === 'room') assert.ok(hasTrait(def.key, 'opening'), `${def.key}: a room is open room between boards (trait opening)`);
    if (hasTrait(def.key, 'opening')) assert.ok(def.nature === 'room' || def.nature === 'space', `${def.key}: open room between boards is a room or a space, not a ${def.nature}`);
    // A space is not sold, added by name as a thing, or given a front.
    if (def.nature === 'space') {
      assert.equal(def.opens, undefined, `${def.key}: a space has no front`);
      assert.ok(!hasTrait(def.key, 'front') && !hasTrait(def.key, 'appliance') && !hasTrait(def.key, 'pullout'), `${def.key}: a space has no body`);
    }
  }
  for (const nature of natures) assert.ok(NATURES[nature].name && NATURES[nature].text.length > 40, `${nature}: named and explained`);
});

test('part natures · only a thing is chosen: the normaliser, the keyboard and a chosen board', () => {
  const things = defs.filter(d => NATURES[d.nature].chosen), spaces = defs.filter(d => !NATURES[d.nature].chosen);
  assert.ok(things.length && spaces.length);
  for (const def of defs) {
    const items = [{ k: 'drawer' }, { k: def.key }, { k: 'drawer' }];
    assert.equal(standsAlone(def.key), NATURES[def.nature].chosen, def.key);
    // Chosen as itself only when it is a thing; a space's fitting stays the selection's only under one of its boards.
    assert.equal(settledItem(items, 1, false), NATURES[def.nature].chosen ? 1 : -1, `${def.key}: chosen as itself`);
    assert.equal(settledItem(items, 1, true), 1, `${def.key}: kept while its board is the thing chosen`);
    assert.equal(settledItem(items, 3, true), -1, `${def.key}: nothing chosen past the bay's end`);
    // Up and down the bay steps over a space, and stays put where only spaces are left that way.
    assert.equal(nextStanding(items, 0, 1), NATURES[def.nature].chosen ? 1 : 2, `${def.key}: arrow up from the lowest`);
    assert.equal(nextStanding(items, 2, -1), NATURES[def.nature].chosen ? 1 : 0, `${def.key}: arrow down from the highest`);
    assert.equal(nextStanding([{ k: 'drawer' }, { k: def.key }], 0, 1), NATURES[def.nature].chosen ? 1 : 0, `${def.key}: arrow up with nothing else above`);
    assert.equal(nextStanding([{ k: def.key }], -1, 1), NATURES[def.nature].chosen ? 0 : -1, `${def.key}: arrow into a bay`);
  }
  // The editor's one normaliser (every selection change passes it: inspector-presenter.js update), in a real piece.
  for (const def of defs) {
    const piece = pieceFor(def);
    piece.secs[0] = [one(def)];
    Object.assign(piece, { sel: 0, item: 0 });
    const { commands } = editorOn(piece);
    commands.normalizeSelection();
    assert.equal(piece.item, NATURES[def.nature].chosen ? 0 : -1, `${def.key}: left chosen by the normaliser`);
    Object.assign(piece, { item: 0 });
    commands.normalizeSelection(true);
    assert.equal(piece.item, 0, `${def.key}: kept under a chosen board`);
  }
});

test('part natures · a thing is made, a space is not: what Make sets out with and without each kind', () => {
  const nothing: string[] = [];
  for (const def of defs) {
    const piece = pieceFor(def), empty = setOut(piece);
    piece.secs[0] = [one(def)];
    const withIt = setOut(piece), same = JSON.stringify(withIt) === JSON.stringify(empty);
    if (NATURES[def.nature].made) { if (same) nothing.push(def.key); continue; }
    // A space: the boards that close it are shelf boards, joined as the carcass is joined; nothing else.
    const boards = withIt.boards.filter(b => !empty.boards.includes(b)), joints = new Set(empty.hardware.map(hardwareKind));
    assert.deepEqual(boards.filter(b => !b.startsWith('Shelf ')), [], `${def.key}: a space brings only shelf boards`);
    assert.deepEqual(withIt.hardware.filter(l => !joints.has(hardwareKind(l))), [], `${def.key}: a space has no hardware of its own`);
  }
  assert.deepEqual(nothing, DEBT.nothingMade, 'things Make sets nothing out for (a new one is a defect; one fixed leaves the list)');
});

test('part natures · a space is not a kind: no new one is saved', () => {
  assert.deepEqual(defs.filter(d => d.nature === 'space').map(d => d.key), DEBT.savedSpaces,
    'a space is the room boards leave (interiorOf), not a fitting to save: do not add a kind for one');
  for (const key of [...DEBT.savedSpaces, ...DEBT.nothingMade, ...DEBT.bodyElsewhere]) assert.ok(fitting(key), `${key}: listed debt names a kind`);
});

test('part natures · a thing is chosen as its body: none is drawn only outside its own room', () => {
  // A kind that sits in the worktop and shows no front of its own draws nothing in the room it is saved in.
  assert.deepEqual(defs.filter(d => NATURES[d.nature].chosen && hasTrait(d.key, 'worktop') && !hasTrait(d.key, 'front')).map(d => d.key), DEBT.bodyElsewhere,
    'a thing drawn only outside its own room is outlined round empty space when chosen: draw its outline on its body');
});
