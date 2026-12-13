// Kitchen units hang doors from the one door system (doors.md): a door is separate from what is inside, laid out, taken
// off and put back as on a wardrobe; fittings that show their own front keep it.
import '../helpers/install-platform';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { cabinetDoorLeaves, cabinetDoors } from '../../src/domain/wardrobe/door-layout';
import { makePiece } from '../../src/domain/make/make-parts';
import { sectionWidths } from '../../src/domain/wardrobe/shape/wardrobe-shape';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';

const leaves = (d: EditorDesign) => cabinetDoorLeaves(d, sectionWidths(d));
const make = (design: EditorDesign) => makePiece({ pieces: [{ id: 1, name: 'K', x: 0, y: 0, z: 0, angle: 0, design }] }, 1)!;

test('a base cabinet hangs one door at 60 cm and a pair at 100 cm; a tall cabinet as the door limits say', () => {
  const base = createKitchenDesign('base');
  assert.equal(leaves(base).length, 1);
  assert.equal(leaves({ ...base, w: 100 }).length, 2);
  const tall = createKitchenDesign('tall'), doors = cabinetDoors(tall, sectionWidths(tall)).filter(d => d.of > 0);
  assert.equal(doors.length, 1, 'one door up the tall unit: within the hinged door height');
  assert.equal(doors[0]!.of, 1);
});

test('a drawer unit has no door and its drawers keep their handles; an oven tower has two doors; a sink unit an ordinary door', () => {
  const drawers = createKitchenDesign('base', 'drawers');
  assert.equal(leaves(drawers).length, 0, 'no door');
  const piece = make(drawers), fronts = piece.boards.flatMap((b, i) => b.stock === 'front' ? [i] : []);
  assert.equal(fronts.length, 3);
  for (const i of fronts) assert.ok(piece.fittings.some(f => f.kind === 'handle' && f.boards[0] === i), 'each drawer keeps its handle');
  const tower = createKitchenDesign('tall', 'oven-tower');
  assert.equal(cabinetDoors(tower, sectionWidths(tower)).filter(d => d.of > 0).length, 2, 'two doors over its two Shelves');
  const sink = { ...createKitchenDesign('base'), secs: [[{ k: 'sink' as const, h: 74.4, purpose: 'cleaning' as const }], [], [], [], [], []] };
  assert.equal(leaves(sink).length, 1);
  const made = make(sink), door = made.boards.findIndex(b => (b as { role?: string }).role === 'door');
  assert.ok(door >= 0, 'the door is cut as a door');
  assert.ok(made.fittings.some(f => f.kind === 'hinge' && f.boards.includes(door)), 'on hinges');
  assert.equal(made.motions[door]?.kind, 'swing', 'it swings');
  assert.ok(!made.fittings.some(f => f.kind === 'applianceKit'), 'no appliance kit');
});

