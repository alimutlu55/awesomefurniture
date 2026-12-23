// A door's Type (C4): each front hung on the carcass, built on each kind of piece. Whether a type fits an opening is the
// hardware that would hang it (front-type-fit.ts); the drawings, Make (its hardware and holes), the 3D motions and the
// buildability proof follow the type set on the opening.
import { frontCapabilities } from '../../src/doors/domain/front-capabilities';
import { JOINT_SYSTEMS } from '../../src/catalogue/domain/construction/joint-methods';
import type { FrontTypeKey } from '../../src/design/domain/wardrobe/front-settings';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { closedKitchen } from '../helpers/closed-kitchen';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createFrontCommands } from '../../src/doors/application/commands/front-commands';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { PIECE_PRESETS } from '../../src/furniture/domain/piece-presets';
import { cabinetDoorLeaves } from '../../src/furniture/domain/wardrobe/door-layout';
import { HUNG_FRONT_TYPES } from '../../src/furniture/domain/wardrobe/front-type-fit';
import { FRONT_TYPES, frontHangsOn } from '../../src/furniture/domain/wardrobe/front-types';
import { leafFrontTypeSection, createLeafFrontTypes } from '../../src/doors/presentation/leaf-front-types';
import { frontMotionKind, piecefronts } from '../../src/furniture/domain/drawings/fronts';
import { leafKey } from '../../src/furniture/domain/wardrobe/front-styles';
import { makePiece } from '../../src/build/domain/make-parts';
import { resolveHinge } from '../../src/furniture/domain/wardrobe/hinges';
import { verifyPiece } from '../../src/build/domain/make-verify';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import type { EditorState } from '../../src/editing/application/projects/editor-scene';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { studioContext } from '../../src/catalogue/domain/studio-context';
const platform = studioContext(platformCatalog());
import { alone, goldenWardrobes } from './rule-fixtures';
const { leafFrontTypes } = createLeafFrontTypes({ studioCtx: PLATFORM_STUDIO });

const widths = (d: EditorDesign) => createWardrobeGeometry(PLATFORM_STUDIO, () => ({ ...d, sel: 0, item: -1, divider: -1, space: null }) as never).widths() as number[];
const withType = (d: EditorDesign, key: string, type: FrontTypeKey): EditorDesign => {
  const [bay, row] = key.split('.').map(Number) as [number, number];
  return { ...d, fronts: { ...d.fronts, leaves: { ...d.fronts?.leaves, [leafKey(bay, row)]: { ...d.fronts?.leaves?.[leafKey(bay, row)], type } } } };
};
const make = (d: EditorDesign) => makePiece(PLATFORM_STUDIO, alone(d), 1)!;

/** A wardrobe whose first bay has a top box about 30 cm high over a tall door (a fixed shelf across it). */
const topBox = (): EditorDesign => {
  const [, d] = goldenWardrobes()[0]!;
  return { ...d, doors: 'hinged', dividers: [...d.dividers, { i: 0, orientation: 'horizontal', x0: 0, x1: widths(d)[0]!, y: 190 }] };
};
const shortWall = (): EditorDesign => ({ ...closedKitchen('upper', PLATFORM_STUDIO, 'upper'), h: 60 });
const pieces = (): [string, EditorDesign][] => [
  ['wardrobe with a top box', topBox()],
  ...PIECE_PRESETS.filter(p => p.category !== 'dressings').slice(0, 2).map(p => [p.id, { ...createEditorState(platform), piecePreset: p.id, w: p.size.w, h: p.size.h, d: p.size.d, doors: 'hinged' } as EditorDesign] as [string, EditorDesign]),
  ['kitchen base', closedKitchen('base', PLATFORM_STUDIO, 'base')],
  ['kitchen wall', closedKitchen('upper', PLATFORM_STUDIO, 'upper')],
  // A wall cabinet sized to 60 cm: its door is within the lift fitting's own limit (60 cm high at most).
  ['kitchen wall 60 cm', shortWall()],
  ['kitchen tall', closedKitchen('tall', PLATFORM_STUDIO, 'tall')],
];

test('every hung type of door on every kind: built where its opening fits it, said why where not, and buildable', () => {
  const built = new Map<FrontTypeKey, Set<string>>();
  for (const [name, design] of pieces()) {
    const doors = cabinetDoorLeaves(PLATFORM_STUDIO, design, widths(design)).filter(l => l.leaf === 0);
    assert.ok(doors.length, `${name}: has doors`);
    for (const door of doors) for (const type of HUNG_FRONT_TYPES) {
      const key = leafKey(door.bay, door.row, 0), can = frontCapabilities(PLATFORM_STUDIO, design, key)[`type-${type}`];
      assert.ok(can, `${name} ${key}: Type offers ${type}`);
      if (can !== true) { assert.match(can.blocked, /\S/, `${name} ${key} ${type}: says why`); continue; }
      const next = withType(design, key, type), front = piecefronts(PLATFORM_STUDIO, next).fronts.find(f => f.leaf === key)!;
      assert.equal(front.type, type, `${name} ${key}: the door is ${type}`);
      assert.equal(frontMotionKind(front), FRONT_TYPES[type].motion, `${name} ${key}: ${type} moves as its type does`);
      if (type !== 'hinged') assert.equal(piecefronts(PLATFORM_STUDIO, next).fronts.filter(f => f.leaf?.startsWith(leafKey(door.bay, door.row) + '.')).length, 1, `${name} ${key}: one leaf`);
      const mp = make(next), on = (kind: string) => mp.fittings.filter(f => f.kind === kind).length;
      if (type === 'lift-up') assert.ok(on('liftFitting') >= 1, `${name} ${key}: a lift fitting hangs it`);
      if (type === 'lift-up') assert.ok(mp.holes.some(h => h.kind === 'screw' && mp.fittings[h.of!]?.kind === 'liftFitting'), `${name} ${key}: drilled for its lift fitting`);
      for (const joints of JOINT_SYSTEMS) assert.deepEqual(verifyPiece(PLATFORM_STUDIO, make({ ...next, construction: { back: 'nailed', ...next.construction, joints } })).map(d => d.kind + ': ' + d.what), [], `${name} ${key} ${type} ${joints}`);
      (built.get(type) ?? built.set(type, new Set()).get(type)!).add(name);
    }
  }
  assert.ok(built.get('lift-up')?.has('wardrobe with a top box'), 'a wardrobe top box takes a lift-up front');
  assert.ok(built.get('lift-up')?.has('kitchen wall 60 cm'), 'a 60 cm wall cabinet takes a lift-up front');
  // A standard 70 cm wall door is past the registry's lift fitting: a business adds its own lift fitting for it.
  const tall = closedKitchen('upper', PLATFORM_STUDIO, 'upper'), door = cabinetDoorLeaves(PLATFORM_STUDIO, tall, widths(tall))[0]!;
  const no = frontCapabilities(PLATFORM_STUDIO, tall, leafKey(door.bay, door.row, 0))['type-lift-up'];
  assert.ok(no !== true && /60 cm high at most/.test(no!.blocked), JSON.stringify(no));
  for (const name of pieces().map(([n]) => n)) assert.ok(built.get('fixed')?.has(name) && built.get('hinged')?.has(name), `${name}: hinged and fixed`);
});

test('a wardrobe opening 40 cm high takes a lift-up front; one 120 cm high cannot, and says why', () => {
  // The first bay parted by fixed shelves into a door 120 cm high at the bottom and one 40 cm high at the top.
  const [, g] = goldenWardrobes()[0]!, w = widths(g)[0]!, base: EditorDesign = { ...g, doors: 'hinged' };
  const at = (y: number) => ({ i: 0, orientation: 'horizontal' as const, x0: 0, x1: w, y });
  const probe = (d: EditorDesign) => cabinetDoorLeaves(PLATFORM_STUDIO, d, widths(d)).filter(l => l.bay === 0 && l.leaf === 0);
  // Place the shelves so the doors as hung (with their overlay) are 120 and 40 cm high.
  const first = probe({ ...base, dividers: [...g.dividers, at(120), at(g.h - 40)] });
  const low0 = first[0]!, top0 = first[first.length - 1]!, lowShift = 120 - (low0.y1 - low0.y0), topShift = 40 - (Math.min(top0.y1, g.h) - top0.y0);
  const d = { ...base, dividers: [...g.dividers, at(120 + lowShift), at(g.h - 40 - topShift)] }, leaves = probe(d);
  const tall = leaves[0]!, low = leaves[leaves.length - 1]!;
  assert.ok(Math.abs(tall.y1 - tall.y0 - 120) < .6 && Math.abs(Math.min(low.y1, d.h) - low.y0 - 40) < .6, JSON.stringify(leaves));
  assert.equal(frontCapabilities(PLATFORM_STUDIO, d, leafKey(low.bay, low.row, 0))['type-lift-up'], true);
  const no = frontCapabilities(PLATFORM_STUDIO, d, leafKey(tall.bay, tall.row, 0))['type-lift-up'];
  assert.ok(no !== true && /60 cm high at most/.test(no!.blocked), JSON.stringify(no));
});

test('a 60 cm wall cabinet door made lift-up: one undo step, it tilts up, the lift fitting is listed instead of hinges; a fixed panel has no handle or motion', () => {
  const state = shortWall() as EditorState;
  const key = piecefronts(PLATFORM_STUDIO, state).fronts.find(f => f.leaf && !f.item)!.leaf!;
  let steps = 0;
  const commands = createFrontCommands({ studioCtx: PLATFORM_STUDIO, getDesign: () => state, widths: () => widths(state), run: (fn: () => void) => { steps++; fn(); }, report: (m: string) => assert.fail(m), items: platform, limits: platform.limits } as never);
  assert.equal(commands.setFrontType(key, 'lift-up'), leafKey(+key.split('.')[0]!, +key.split('.')[1]!, 0));
  assert.equal(steps, 1);
  const front = piecefronts(PLATFORM_STUDIO, state).fronts.find(f => f.leaf === key)!;
  assert.equal(frontMotionKind(front), 'tilt-top');
  const mp = make(state);
  assert.equal(mp.fittings.filter(f => f.kind === 'hinge').length, 0, 'no hinges');
  assert.equal(mp.fittings.filter(f => f.kind === 'liftFitting').length, 1, 'one lift fitting pair');
  assert.equal(commands.setFrontType(key, 'fixed'), key);
  const panel = piecefronts(PLATFORM_STUDIO, state).fronts.find(f => f.leaf === key)!;
  assert.equal(frontMotionKind(panel), null);
  assert.equal(FRONT_TYPES[panel.type!].handle, 'none');
  assert.equal(make(state).fittings.filter(f => f.kind === 'handle').length, 0, 'no handle drilled');
  assert.deepEqual(Object.keys(frontCapabilities(PLATFORM_STUDIO, state, key)).filter(k => k === 'handle' || k === 'hingeSide'), [], 'no Handle or Hinge side');
  assert.deepEqual(frontCapabilities(PLATFORM_STUDIO, state, key).open, { blocked: 'A fixed panel does not open' }, 'Open is on its bar as on every front, blocked with why');
});

test('a chosen door\'s Style panel offers how it opens: the ways the carcass\'s hardware hangs, the one it is now, and why one does not fit', () => {
  const offered = (d: EditorDesign) => { const key = piecefronts(PLATFORM_STUDIO, d).fronts.find(f => f.leaf && !f.item)!.leaf!; return leafFrontTypes(d, key); };
  const short = offered(shortWall());
  assert.deepEqual(short.map(t => t.key), HUNG_FRONT_TYPES.filter(t => frontHangsOn(t, false)), 'a drop-down door hangs only on an appliance: not offered');
  assert.deepEqual(short.map(t => t.key), ['hinged', 'lift-up', 'fixed']);
  assert.deepEqual(short.filter(t => t.on).map(t => t.key), ['hinged'], 'the door is hinged now');
  assert.ok(short.every(t => !t.blocked), 'a 60 cm wall door takes each of them');
  const tall = offered(closedKitchen('upper', PLATFORM_STUDIO, 'upper'));
  assert.match(tall.find(t => t.key === 'lift-up')!.blocked ?? '', /60 cm high at most/, 'a 70 cm wall door takes no lift-up front, and says why');
  const html = leafFrontTypeSection(tall);
  assert.match(html, /data-front-type="lift-up" aria-pressed="false" disabled/);
  assert.match(html, /data-front-type-why="lift-up">Lift-up flap fitting: 60 cm high at most/, 'the reason is written, not only a title');
  assert.equal(leafFrontTypeSection(tall.slice(0, 1)), '', 'no choice, no section');
  const fridge = closedKitchen('tall', PLATFORM_STUDIO, 'fridge'), fridgeDoor = piecefronts(PLATFORM_STUDIO, fridge).fronts.find(f => f.leaf && f.item)!;
  assert.deepEqual(leafFrontTypes(fridge, fridgeDoor.leaf!), [], 'a fridge\'s door keeps its fitting\'s type: no choice offered');
});

test('a kitchen wall cabinet\'s door made glass with the tool a wardrobe door uses: one undo step, hinges still by resolveHinge', () => {
  const state = closedKitchen('upper', PLATFORM_STUDIO, 'upper') as EditorState;
  const key = piecefronts(PLATFORM_STUDIO, state).fronts.find(f => f.leaf && !f.item)!.leaf!, glass = 'agc-glass-planibel-grey-float';
  let steps = 0;
  const commands = createFrontCommands({ studioCtx: PLATFORM_STUDIO, getDesign: () => state, widths: () => widths(state), run: (fn: () => void) => { steps++; fn(); }, report: (m: string) => assert.fail(m), items: platform, limits: platform.limits } as never);
  const before = make(state).fittings.filter(f => f.kind === 'hinge').map(f => f.item);
  assert.ok(commands.setLeafDecor(key, glass), 'the door takes a glass material');
  assert.equal(steps, 1, 'one undo step');
  assert.equal(state.fronts?.leaves?.[key]?.decor, glass);
  const front = piecefronts(PLATFORM_STUDIO, state).fronts.find(f => f.leaf === key)!, hinges = make(state).fittings.filter(f => f.kind === 'hinge');
  assert.ok(front.glass, 'the drawings call it a glass door');
  assert.ok(hinges.length >= before.length, `a glass door is heavier: at least as many hinges (${before.length} → ${hinges.length})`);
  const chosen = resolveHinge(PLATFORM_STUDIO, front, state, true);
  assert.ok(hinges.every(h => h.item === chosen.key), `every hinge is resolveHinge's for a glass door (${chosen.key}): ${hinges.map(h => h.item)}`);
  assert.notDeepEqual(hinges.map(h => h.item), before, 'a glass door hangs on its own hinge, not the wood door\'s');
});
