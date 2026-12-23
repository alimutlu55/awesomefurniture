import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alone } from './rule-fixtures';
import { FITTINGS, fitting, hasTrait, type FittingDef } from '../../src/design/domain/wardrobe/fittings';
import { NATURES, type Nature } from '../../src/design/domain/wardrobe/part-natures';
import { natureOf, nextStanding, settledItem, standsAlone } from '../../src/design/domain/interior/chosen-part';
import { fittingFit } from '../../src/furniture/domain/fitting-fit';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { makePiece } from '../../src/build/domain/make-parts';
import type { EditorDesign, EditorItem } from '../../src/design/domain/wardrobe/editor-design';
import { nothingChosen, type EditorCabinet, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { selectionOf } from '../helpers/selection';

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
 * never add one.
 */
const DEBT = {
  /** Spaces still saved as a fitting kind: free space keeps a stack's fittings apart. It is not a thing to the person: a
   * space by nature, so nothing chooses, sizes or lists it as one. Taking it out of the saved design is the one-model work. */
  savedSpaces: ['void'],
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
const state = (design: EditorDesign): EditorDesign => ({ ...structuredClone(design) }) as EditorDesign;

/** A piece `kind` goes in, emptied: the first kitchen unit that takes it, as wide as the kind is made, else a wardrobe. */
function pieceFor(def: FittingDef): EditorDesign {
  for (const unit of ['base', 'tall', 'upper'] as const) {
    const base = createKitchenDesign(PLATFORM_STUDIO, unit), w = Math.max(Math.min(base.w, def.fits.maxWidth ?? Infinity), def.fits.minWidth + 4);
    const design = { ...base, w, doors: 'none' as const, secs: base.secs.map(() => []) };
    if (def.kitchen && !def.kitchen.inWardrobes && fittingFit(PLATFORM_STUDIO, design, def.key).ok) return state(design);
  }
  const base = createInitialDesign();
  return state({ ...base, w: 120, n: 2, wt: [1, 1, 1, 1, 1, 1], doors: 'none', secs: base.secs.map(() => []), profile: { ...base.profile, allowLift: true } });
}
/** One fitting of the kind as Add item starts it. */
const one = (def: FittingDef): EditorItem => ({ k: def.key, h: def.height }) as EditorItem;
/** What Make sets out for a piece: every board cut (by name and size), and the hardware placed and bought (by kind). */
function setOut(design: EditorDesign): { boards: string[]; hardware: string[] } {
  const mp = makePiece(PLATFORM_STUDIO, alone(design), 1);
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

test('part natures · only a thing is chosen: the selection, the keyboard and a chosen board', () => {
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
  // The selection's owner (selection.ts) holds every choice to it, in a real piece.
  for (const def of defs) {
    const design = pieceFor(def);
    design.secs[0] = [one(def)];
    const piece = { id: 1, state: design, chosen: nothingChosen() } as EditorCabinet, scene = { wardrobes: [piece], activeWardrobe: 1 } as EditorScene;
    const selection = selectionOf({ scene, activeCabinet: () => piece }, { focusOn: true, deep: true, inside: { item: 0 } });
    assert.equal(piece.chosen.item, NATURES[def.nature].chosen ? 0 : -1, `${def.key}: what is left chosen`);
    selection.change({ inside: { item: 0 }, board: { wardrobe: 1, bay: 0, item: 0, edge: 'top' } });
    assert.equal(piece.chosen.item, 0, `${def.key}: kept under a chosen board`);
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
