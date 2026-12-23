// Kitchen units hang doors from the one door system (doors.md): a door is separate from what is inside, laid out, taken
// off and put back as on a wardrobe; fittings that show their own front keep it. A unit starts open: these start from one
// with its doors put on, as Fronts puts them on (closedKitchen).
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closedKitchen } from '../helpers/closed-kitchen';
import { cabinetDoorLeaves, cabinetDoors } from '../../src/furniture/domain/wardrobe/door-layout';
import { makePiece } from '../../src/build/domain/make-parts';
import { sectionWidths } from '../../src/furniture/domain/wardrobe/shape/wardrobe-shape';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';

const leaves = (d: EditorDesign) => cabinetDoorLeaves(PLATFORM_STUDIO, d, sectionWidths(PLATFORM_STUDIO, d));
const make = (design: EditorDesign) => makePiece(PLATFORM_STUDIO, { pieces: [{ id: 1, name: 'K', x: 0, y: 0, z: 0, angle: 0, design }] }, 1)!;

test('a base cabinet hangs one door at 60 cm and a pair at 100 cm; a tall cabinet as the door limits say', () => {
  const base = closedKitchen('base', PLATFORM_STUDIO);
  assert.equal(leaves(base).length, 1);
  assert.equal(leaves({ ...base, w: 100 }).length, 2);
  const tall = closedKitchen('tall', PLATFORM_STUDIO), doors = cabinetDoors(PLATFORM_STUDIO, tall, sectionWidths(PLATFORM_STUDIO, tall)).filter(d => d.of > 0);
  assert.equal(doors.length, 1, 'one door up the tall unit: within the hinged door height');
  assert.equal(doors[0]!.of, 1);
});

test('a drawer unit has no door and its drawers keep their handles; an oven tower has one door; a sink unit an ordinary door', () => {
  const drawers = closedKitchen('base', PLATFORM_STUDIO, 'drawers');
  assert.equal(leaves(drawers).length, 0, 'no door');
  const piece = make(drawers), fronts = piece.boards.flatMap((b, i) => b.stock === 'front' ? [i] : []);
  assert.equal(fronts.length, 3);
  for (const i of fronts) assert.ok(piece.fittings.some(f => f.kind === 'handle' && f.boards[0] === i), 'each drawer keeps its handle');
  const tower = closedKitchen('tall', PLATFORM_STUDIO, 'oven-tower');
  assert.equal(cabinetDoors(PLATFORM_STUDIO, tower, sectionWidths(PLATFORM_STUDIO, tower)).filter(d => d.of > 0).length, 1,
    'one door, over the microwave: under the oven are two pan drawers, not a cupboard at knee height (the designer review)');
  const sink = { ...closedKitchen('base', PLATFORM_STUDIO), secs: [[{ k: 'sink' as const, h: 74.4, purpose: 'cleaning' as const }], [], [], [], [], []] };
  assert.equal(leaves(sink).length, 1);
  const made = make(sink), door = made.boards.findIndex(b => (b as { role?: string }).role === 'door');
  assert.ok(door >= 0, 'the door is cut as a door');
  assert.ok(made.fittings.some(f => f.kind === 'hinge' && f.boards.includes(door)), 'on hinges');
  assert.equal(made.motions[door]?.kind, 'swing', 'it swings');
  assert.ok(!made.fittings.some(f => f.kind === 'applianceKit'), 'no appliance kit');
});

