// Kitchen units hang doors from the one door system (doors.md): a door is separate from what is inside, laid out, taken
// off and put back as on a wardrobe; fittings that show their own front keep it.
import '../helpers/install-platform';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { cabinetDoorLeaves, cabinetDoors } from '../../src/domain/wardrobe/door-layout';
import { cabinetBoards } from '../../src/domain/drawings/cabinet-boards';
import { makePiece } from '../../src/domain/make/make-parts';
import { sectionWidths } from '../../src/domain/wardrobe/shape/wardrobe-shape';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import type { EditorState } from '../../src/application/projects/editor-scene';

const platform = catalogPort(platformCatalog());
const editing = (design: EditorDesign): EditorState => ({ ...structuredClone(design), sel: 0, item: -1, divider: -1, space: null, open: false });
const commands = (state: EditorState) => createDesignCommands(() => state, {}, { fittings: undefined, items: platform, limits: platform.limits });
const leaves = (d: EditorDesign) => cabinetDoorLeaves(d, sectionWidths(d));
const shelfBoards = (d: EditorDesign) => cabinetBoards(d).filter(b => b.name === 'Shelf').map(b => [b.x0, b.x1, b.y0, b.y1, b.z0, b.z1].map(v => Math.round(v * 100) / 100));
const doorBoards = (d: EditorDesign) => cabinetBoards(d).filter(b => b.role === 'door');
const make = (design: EditorDesign) => makePiece({ pieces: [{ id: 1, name: 'K', x: 0, y: 0, z: 0, angle: 0, design }] }, 1)!;

test('a wall cabinet is Shelves behind one door; the door comes off and goes back on, the Shelves stay', () => {
  const state = editing(createKitchenDesign('upper'));
  assert.deepEqual([state.w, state.h], [60, 70]);
  assert.deepEqual(state.secs[0]!.map(it => it.k), ['cupboard'], 'a Shelves item');
  assert.equal(leaves(state).length, 1, 'one door, one leaf');
  const shelves = shelfBoards(state);
  assert.ok(shelves.length > 0, 'its shelves are cut');
  const cmd = commands(state);
  assert.ok(cmd.takeDoorOff('0.0.0'));
  assert.equal(leaves(state).length, 0);
  assert.deepEqual(state.secs[0]!.map(it => it.k), ['cupboard'], 'the Shelves stay');
  assert.deepEqual(shelfBoards(state), shelves, 'the same shelf boards');
  assert.equal(doorBoards(state).length, 0, 'no door board');
  assert.ok(cmd.putDoorOn('0.0'));
  assert.equal(leaves(state).length, 1, 'the door is back');
  assert.equal(doorBoards(state).length, 1);
  // Removing the Shelves keeps the door.
  state.item = 0; cmd.deleteItem(0, 0);
  assert.equal(state.secs[0]!.length, 0);
  assert.equal(leaves(state).length, 1, 'the door stays on the empty unit');
});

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

test('a business that does not offer Shelves still offers the plain units: they start empty, behind their door', async () => {
  const { kitchenPresetOffered, offeredContents } = await import('../../src/domain/kitchen/kitchen-preset-offer');
  const { kitchenPreset } = await import('../../src/domain/kitchen/kitchen-design');
  const all = { presets: () => true, units: () => true, appliance: () => undefined };
  const noShelves = (kind: string) => kind !== 'cupboard';
  assert.ok(kitchenPresetOffered(kitchenPreset('base')!, { ...all, fittings: noShelves }), 'the base preset is offered');
  assert.ok(!kitchenPresetOffered(kitchenPreset('drawers')!, { ...all, fittings: k => k !== 'drawer' }), 'a preset whose drawers are not offered is not');
  const empty = offeredContents(createKitchenDesign('base', 'base'), noShelves);
  assert.deepEqual(empty.secs[0], []);
  assert.equal(leaves(empty).length, 1, 'its door hangs over the empty unit');
  assert.deepEqual(offeredContents(createKitchenDesign('base', 'base'), () => true).secs[0]!.map(it => it.k), ['cupboard']);
});
