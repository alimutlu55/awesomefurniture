import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { everyDesign } from './built-designs';
import { alone, wardrobe } from './rule-fixtures';
import { createDesignCommands } from '../../src/furniture/application/commands/design-commands';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { validateForManufacture } from '../../src/checks/domain/drawings/manufacturing-validation';
import { RULES } from '../../src/checks/domain/drawings/manufacturing-rules/index';
import { doorCover } from '../../src/checks/domain/drawings/manufacturing-rules/door-cover';
import { isKitchen } from '../../src/design/domain/furniture/furniture-traits';
import { horizontalDividerOrdinate } from '../../src/furniture/domain/wardrobe/carcass';
import { closedByOwnFront, doorContents, frontsBehindDoors, leastRoom } from '../../src/furniture/domain/wardrobe/door-contents';
import { drawerFronts } from '../../src/furniture/domain/drawings/drawer-fronts';
import { hardwareList } from '../../src/build/domain/drawings/hardware-list';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { HANDLE_ENTRY } from '../../src/catalogue/domain/hardware/handles-hardware';
import { pieceHardware } from '../../src/furniture/domain/hardware/piece-hardware';
import { makePiece as makeOf } from '../../src/build/domain/make-parts';
import { cabinetOpenings, cabinetDoors } from '../../src/furniture/domain/wardrobe/door-layout';
import { doorLayouts, doorOver, doorsEverywhere, layDoors, type DoorLayoutId } from '../../src/doors/domain/door-plans';
import { addDoor, doorsHung, openDoorSpaces, separateDoor, sizeProblem } from '../../src/furniture/domain/wardrobe/door-shaping';
import type { EditorDesign, EditorItem } from '../../src/design/domain/wardrobe/editor-design';
import { leafKey } from '../../src/furniture/domain/wardrobe/front-styles';
import { hingeStations } from '../../src/furniture/domain/wardrobe/hinges';
import { HINGE_LEAST_EDGE } from '../../src/furniture/domain/wardrobe/hinge-rules';
import { sectionWidths } from '../../src/furniture/domain/wardrobe/shape/wardrobe-shape';
import { slides } from '../../src/furniture/domain/wardrobe/sliding-doors';
import { sketchToDesign } from '../../src/furniture/domain/sketch/sketch-design';
import { sketchProblems } from '../../src/furniture/domain/sketch/sketch-rules';
import { newSketch, type Sketch } from '../../src/design/domain/sketch/sketch';
import { PLATFORM_OFFER } from './platform-offer';
const platform = studioContext(platformCatalog());

/** What a door closes (wardrobe/door-contents.ts): every opening is closed once, so a space that holds drawers alone
 * takes no door, a drawer no door covers is on show (its handle, its style), and no door is shorter than its two hinges need. Held on every path that hangs a door, and on every
 * piece the app builds itself, kitchen units included. */

const base = { w: 104, h: 220, d: 60, n: 1, wt: [1], doors: 'none' as const };
const board = (underside: number) => ({ i: 0, orientation: 'horizontal' as const, x0: 0, x1: 100.4, y: horizontalDividerOrdinate(underside) });
/** One bay with fixed boards whose undersides are at `boards` cm over the inside floor, holding `secs`. */
const piece = (secs: EditorItem[], boards: number[], over: Partial<EditorDesign> = {}) => wardrobe({ ...base, secs: [secs], dividers: boards.map(board), ...over });
const ws = (design: EditorDesign) => sectionWidths(PLATFORM_STUDIO, design);
const space = (design: EditorDesign, row: number) => cabinetOpenings(PLATFORM_STUDIO, design, ws(design)).find(a => a.bay === 0 && a.row === row)!;
const hung = (design: EditorDesign) => cabinetDoors(PLATFORM_STUDIO, design, ws(design)).filter(d => d.of > 0).map(d => d.openings.map(o => leafKey(o.bay, o.row)).join('+'));
const applied = (design: EditorDesign, r: ReturnType<typeof layDoors>): EditorDesign => {
  assert.ok(!('reason' in r), 'reason' in r ? r.reason : '');
  return { ...design, fronts: r.fronts, doors: r.doors };
};
const makePiece = (design: EditorDesign) => makeOf(PLATFORM_STUDIO, { pieces: [{ id: 7, name: 'W', x: 0, y: 0, z: 0, angle: 0, design }] }, 7)!;
const findings = (design: EditorDesign, prefix: string) => validateForManufacture(PLATFORM_STUDIO, alone(design)).findings.filter(f => f.id.startsWith(prefix));

/** A drawer that fills the bottom space, a shelf room in the middle space, free room in the top one. */
const chest = (over: Partial<EditorDesign> = {}) => piece([{ k: 'drawer', h: 22 }, { k: 'shelf', h: 30, y: 60 }], [22, 120], over);

test('a space is read for what a door would close: a drawer\'s own front, other fittings, room to reach into', () => {
  const design = chest();
  assert.deepEqual(doorContents(PLATFORM_STUDIO, design, ws(design), [space(design, 0)]), { ownFronts: [[0, 0]], others: 0, pullouts: [[0, 0]], room: false });
  assert.deepEqual(doorContents(PLATFORM_STUDIO, design, ws(design), [space(design, 1)]), { ownFronts: [], others: 0, pullouts: [], room: true });
  assert.deepEqual(doorContents(PLATFORM_STUDIO, design, ws(design), [space(design, 0), space(design, 1)]), { ownFronts: [[0, 0]], others: 0, pullouts: [[0, 0]], room: true });
  // A rail has a body and no front of its own: with a drawer it makes a compartment.
  const rail = piece([{ k: 'drawer', h: 22 }, { k: 'short', h: 100 }], [124]);
  assert.deepEqual(doorContents(PLATFORM_STUDIO, rail, ws(rail), [space(rail, 0)]), { ownFronts: [[0, 0]], others: 1, pullouts: [[0, 0]], room: false });
});

test('a space of drawers alone, one or several, is closed by their own fronts; with room or a rail it is a compartment', () => {
  const closed = (design: EditorDesign, row = 0) => closedByOwnFront(doorContents(PLATFORM_STUDIO, design, ws(design), [space(design, row)]));
  assert.equal(closed(chest()), true, 'one drawer between two boards');
  assert.equal(closed(piece([{ k: 'drawer', h: 22 }, { k: 'drawer', h: 22 }], [44])), true, 'two drawers: their fronts close the space as one does');
  assert.equal(closed(piece([{ k: 'drawer', h: 22 }, { k: 'sdrawer', h: 12 }, { k: 'drawer', h: 22 }], [56])), true, 'a stack of three');
  assert.equal(closed(piece([{ k: 'drawer', h: 22 }, { k: 'shelf', h: 30 }], [52])), false, 'a drawer with a shelf room over it');
  assert.equal(closed(piece([{ k: 'drawer', h: 22 }, { k: 'short', h: 100 }], [140])), false, 'a drawer under a rail');
  assert.equal(closed(piece([{ k: 'basket', h: 32 }], [32])), false, 'a basket has no front of its own: the door is its front');
  assert.equal(closed(piece([], [40])), false, 'an empty space');
  // Free room over the drawer counts once a use that keeps things fits in it: the piece's own least height says when.
  const least = leastRoom(PLATFORM_STUDIO, chest());
  assert.equal(closed(piece([{ k: 'drawer', h: 22 }], [22 + least - 1])), true, 'a gap too low to use is not a compartment');
  assert.equal(closed(piece([{ k: 'drawer', h: 22 }], [22 + least + 1])), false, 'room a shelf fits in is');
});

test('what counts as room follows the heights set for the piece, never a number of its own', () => {
  const plain = chest(), higher = chest({ construction: { fittingHeightsMm: { shelf: { min: 200 } } } as EditorDesign['construction'] });
  assert.ok(leastRoom(PLATFORM_STUDIO, higher) > leastRoom(PLATFORM_STUDIO, plain), `a piece whose least shelf room is set higher: ${leastRoom(PLATFORM_STUDIO, higher)} against ${leastRoom(PLATFORM_STUDIO, plain)}`);
  // A gap between the two: room on the plain piece, not on the other.
  const gap = (leastRoom(PLATFORM_STUDIO, plain) + leastRoom(PLATFORM_STUDIO, higher)) / 2;
  const closed = (over: Partial<EditorDesign>) => { const d = piece([{ k: 'drawer', h: 22 }], [22 + gap], over); return closedByOwnFront(doorContents(PLATFORM_STUDIO, d, ws(d), [space(d, 0)])); };
  assert.deepEqual([closed({}), closed({ construction: higher.construction })], [false, true]);
});

test('no layout hangs a door over a single drawer, and a layout that then matches another is not offered twice', () => {
  const design = chest(), offered = doorLayouts(PLATFORM_STUDIO, design, ws(design));
  for (const option of offered) {
    const made = applied(design, layDoors(PLATFORM_STUDIO, design, ws(design), option.id));
    assert.ok(!hung(made).some(group => group.split('+').includes('0.0')), `${option.id}: ${hung(made)}`);
    assert.deepEqual(findings(made, 'door-cover'), [], option.id);
  }
  const each = applied(design, layDoors(PLATFORM_STUDIO, design, ws(design), 'space'));
  assert.deepEqual(hung(each), ['0.1', '0.2'], 'one per space: the drawer\'s space is left to its front');
  assert.equal(each.fronts?.leaves?.['0.0']?.leaves, undefined, 'and nothing is written on it: spaces start open');
  // A low piece that is all drawers, one to a space: no layout but No doors is left to offer.
  const drawers = piece([{ k: 'drawer', h: 22 }, { k: 'drawer', h: 22, y: 23.8 }], [22], { h: 60 });
  const ids = (d: EditorDesign) => doorLayouts(PLATFORM_STUDIO, d, ws(d)).map(o => o.id);
  assert.deepEqual(ids(drawers).filter(id => id === 'space' || id === 'lower'), [], `${ids(drawers)}`);
});

test('a tap, a drag and Separate doors leave drawers alone without a door, with the reason said', () => {
  const design = chest(), put = addDoor(PLATFORM_STUDIO, design, ws(design), '0.0');
  assert.ok('reason' in put && /A drawer alone takes no door: its own front closes the space/.test(put.reason), JSON.stringify(put));
  // Two drawers, each in its own space or both in one: no door on either space, nor over both.
  const stack = piece([{ k: 'drawer', h: 22 }, { k: 'drawer', h: 22 }, { k: 'drawer', h: 22, y: 45.8 }], [44, 68]);
  const two = addDoor(PLATFORM_STUDIO, stack, ws(stack), '0.0'), over = doorOver(PLATFORM_STUDIO, stack, ws(stack), '0.0', '0.1');
  assert.ok('reason' in two && /Drawers alone take no door: their own fronts close the space/.test(two.reason), JSON.stringify(two));
  assert.ok('reason' in over && /Drawers alone take no door/.test(over.reason), JSON.stringify(over));
  assert.ok(!('reason' in addDoor(PLATFORM_STUDIO, design, ws(design), '0.1')), 'the shelf room takes one');
  const dragged = doorOver(PLATFORM_STUDIO, design, ws(design), '0.0', '0.0');
  assert.ok('reason' in dragged && /own front closes the space/.test(dragged.reason));
  // Over the drawer and the room above it together it is one compartment with an inner drawer.
  const both = applied(design, doorOver(PLATFORM_STUDIO, design, ws(design), '0.0', '0.1'));
  assert.deepEqual(hung(both), ['0.0+0.1']);
  const apart = applied(both, separateDoor(PLATFORM_STUDIO, both, ws(both), '0.0.0'));
  assert.deepEqual(hung(apart), ['0.1'], 'separated, the drawer\'s space is left open');
  // A drag that takes part of a door: what is left of it hangs only where a door goes.
  const top = applied(both, doorOver(PLATFORM_STUDIO, both, ws(both), '0.1', '0.2'));
  assert.deepEqual(hung(top), ['0.1+0.2']);
});

test('Hinged and Glass on a piece without doors hang one door over each opening that takes one, in one undo step', () => {
  const s = chest() as never as Parameters<typeof createDesignCommands>[1] extends () => infer S ? S : never;
  const c = createDesignCommands(PLATFORM_STUDIO, () => s, {}, { fittings: undefined, items: platform, limits: platform.limits });
  c.setDoors('hinged');
  assert.equal(s.doors, 'hinged');
  assert.deepEqual(hung(s), ['0.1+0.2'], 'one door over the shelf; the drawer\'s space stays open');
  assert.deepEqual(findings(s, 'door-cover'), []);
  assert.deepEqual(openDoorSpaces(PLATFORM_STUDIO, s, ws(s)).map(d => leafKey(d.bay, d.row)), [], 'and it is not offered as an open space');
  const plain = piece([{ k: 'shelf', h: 30 }], [60]);
  assert.deepEqual(hung(applied(plain, doorsEverywhere(PLATFORM_STUDIO, plain, ws(plain), 'glass'))), ['0.0+0.1']);
});

test('a door a design already has over a single drawer stays, and Design check says so', () => {
  const old = chest({ doors: 'hinged' });
  assert.deepEqual(hung(old), ['0.0', '0.1', '0.2'], 'a saved piece keeps one door per space');
  const found = findings(old, 'door-cover');
  assert.equal(found.length, 1, JSON.stringify(found));
  assert.equal(found[0]!.severity, 'warning');
  assert.equal(found[0]!.fix, 'Take the door off');
  assert.equal(found[0]!.at?.mark, 'W1');
  assert.equal(typeof found[0]!.at?.board, 'number');
  assert.match(found[0]!.message, /a door closes a space that holds drawers alone/);
  assert.ok(RULES.includes(doorCover));
});

test('a drawer no door covers is on show, drawer by drawer: its handle in Make, the hardware list and the piece\'s hardware', () => {
  // Hinged on the chest: doors on the shelf room and the top; the drawer's space stays open.
  const open = chest(), mixed = applied(open, doorsEverywhere(PLATFORM_STUDIO, open, ws(open), 'hinged'));
  assert.deepEqual(hung(mixed), ['0.1+0.2']);
  assert.deepEqual([...frontsBehindDoors(PLATFORM_STUDIO, mixed, ws(mixed)).keys()], [], 'no drawer stands behind a door');
  const fronts = drawerFronts(PLATFORM_STUDIO, mixed);
  assert.deepEqual(fronts.map(b => [b.behindDoor, b.note]), [[false, undefined]], 'cut as a front on show, no finger grip');
  const made = makePiece(mixed), handles = made.fittings.filter(f => f.kind === 'handle');
  const drawer = made.boards.findIndex(b => b.name === 'Drawer front');
  assert.ok(handles.some(h => h.boards.includes(drawer)), 'Make sets a handle on the drawer front');
  const doorBoards = made.boards.flatMap((b, i) => b.stock === 'door' ? [i] : []);
  assert.equal(handles.length, doorBoards.length + 1, 'a handle on each door leaf and on the drawer');
  const bought = (design: EditorDesign) => makePiece(design).buy.filter(l => l.kind === 'handle').reduce((n, l) => n + l.qty, 0);
  const listed = (design: EditorDesign) => hardwareList(PLATFORM_STUDIO, placePieces(PLATFORM_STUDIO, { pieces: [{ id: 7, name: 'W', x: 0, y: 0, z: 0, angle: 0, design }] }))
    .flatMap(t => t.rows).filter(r => r[0] === 'Handle').reduce((n, r) => n + Number(r[2]), 0);
  assert.equal(bought(mixed), handles.length);
  assert.equal(listed(mixed), handles.length, 'the hardware list buys the same');
  // A door over the drawer and the shelf room together: now the drawer stands behind it, and loses its handle.
  const covered = applied(open, doorOver(PLATFORM_STUDIO, open, ws(open), '0.0', '0.1'));
  assert.deepEqual([...frontsBehindDoors(PLATFORM_STUDIO, covered, ws(covered))], [['0.0', '0.0']], 'told with the door over it');
  assert.deepEqual(drawerFronts(PLATFORM_STUDIO, covered).map(b => [b.behindDoor, b.note]), [[true, 'finger grip']]);
  const inner = makePiece(covered), innerDrawer = inner.boards.findIndex(b => b.name === 'Drawer front');
  assert.ok(!inner.fittings.some(f => f.kind === 'handle' && f.boards.includes(innerDrawer)), 'no handle through the door');
  assert.equal(listed(covered), bought(covered));
  // A piece whose only door is elsewhere still buys handles for its open drawers (piece-hardware.ts).
  assert.ok(pieceHardware(PLATFORM_STUDIO, mixed).includes(HANDLE_ENTRY));
  // Sliding doors run across the whole front: every drawer is behind them.
  const two = piece([{ k: 'drawer', h: 22 }, { k: 'drawer', h: 22 }], [44]);
  assert.deepEqual([...frontsBehindDoors(PLATFORM_STUDIO, { ...two, doors: 'hinged', fronts: { sliding: {} } } as EditorDesign, ws(two)).keys()], ['0.0', '0.1']);
});

test('no door is shorter than its two hinges need: the least comes from the hinge\'s own insets', () => {
  assert.equal(HINGE_LEAST_EDGE, 22);
  for (const length of [22, 24, 27.9]) {
    const [a, b] = hingeStations(length) as [number, number];
    assert.ok(a >= 7 - 1e-9 && length - b >= 7 - 1e-9 && b - a >= 8 - 1e-9, `${length}: ${a}, ${b}`);
  }
  assert.deepEqual(hingeStations(28), [10, 18], 'from 28 cm the usual 10 cm from each end');
  assert.deepEqual(hingeStations(72), [10, 62]);
  // A space 18 cm high between two boards: no door by tap, drag or layout; an old one is advice.
  const low = piece([], [18, 80]);
  assert.match(sizeProblem(PLATFORM_STUDIO, low, [space(low, 0)]) ?? '', /too short for its two hinges: the least is 22 cm/);
  const put = addDoor(PLATFORM_STUDIO, low, ws(low), '0.0');
  assert.ok('reason' in put && /too short/.test(put.reason));
  for (const id of ['bay', 'split', 'lower', 'space'] as DoorLayoutId[]) {
    const made = applied(low, layDoors(PLATFORM_STUDIO, low, ws(low), id));
    assert.deepEqual(findings(made, 'leaf-short'), [], id);
  }
  assert.ok(!hung(applied(low, layDoors(PLATFORM_STUDIO, low, ws(low), 'space'))).includes('0.0'));
  assert.ok(hung(applied(low, layDoors(PLATFORM_STUDIO, low, ws(low), 'bay'))).some(k => k.startsWith('0.0+')), 'joined with the space over it, it is a door');
  const old = findings({ ...low, doors: 'hinged' }, 'leaf-short');
  assert.deepEqual(old.map(f => [f.severity, f.limit, f.measured! < 220]), [['warning', 220, true], ['warning', 220, true]], 'both leaves of the old door over it');
});

test('a sketch with a door drawn over a single drawer says so on that space; left open it passes', () => {
  const materials = platform.offered('materials').map(entry => entry.item);
  const drawn = (front: 'door' | 'open'): Sketch => ({ ...newSketch(60, 220, 60), root: { axis: 'h', at: 26,
    a: { fill: 'drawers', count: 1, front }, b: { fill: 'shelves', count: 3, front: 'door' } } });
  const problems = (s: Sketch) => { const { design, leaves } = sketchToDesign(PLATFORM_STUDIO, s, PLATFORM_OFFER.offersFitting, undefined, materials); return sketchProblems(PLATFORM_STUDIO, s, design, PLATFORM_OFFER.offersFitting, leaves); };
  const found = problems(drawn('door'));
  assert.equal(found.length, 1, JSON.stringify(found));
  assert.match(found[0]!.message, /A drawer alone takes no door: its own front closes the space\. Leave this space open\./);
  assert.deepEqual(problems(drawn('open')), []);
});

test('every piece the app builds itself: no door over a single drawer, none too short, however its doors are put on', () => {
  let pieces = 0, doors = 0, kitchens = 0;
  const clean = (name: string, design: EditorDesign) => {
    const found = validateForManufacture(PLATFORM_STUDIO, alone(design)).findings.filter(f => f.id.startsWith('door-cover') || f.id.startsWith('leaf-short'));
    assert.deepEqual(found.map(f => f.message), [], name);
  };
  for (const [name, design] of everyDesign()) {
    pieces++;
    clean(name, design);
    if (isKitchen(design)) { kitchens++; continue; }
    if (slides(design)) continue;
    // Doors on every space (the Hinged button), then each layout.
    const kind = doorsHung(PLATFORM_STUDIO, design) as 'hinged' | 'glass', all = doorsEverywhere(PLATFORM_STUDIO, { ...design, doors: 'none' }, ws(design), kind);
    if (!('reason' in all)) {
      clean(name + ', doors everywhere', applied(design, all));
      doors += hung(applied(design, all)).length;
    }
    for (const option of doorLayouts(PLATFORM_STUDIO, design, ws(design))) clean(`${name}, ${option.id}`, applied(design, layDoors(PLATFORM_STUDIO, design, ws(design), option.id)));
  }
  assert.ok(pieces > 40 && kitchens > 10 && doors > 60, `${pieces} pieces, ${kitchens} kitchen units, ${doors} doors`);
});
