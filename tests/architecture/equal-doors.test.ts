// Doors of equal width: a workshop sets out the leaves first, equal across the whole front, and stands the partitions where
// they meet (wardrobe/equal-doors.ts). Read from the fronts as they are cut (piecefronts), never from the rule itself.
import type { FrontOverlay, LeafSettings } from '../../src/design/domain/wardrobe/front-settings';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createMakeCommands } from '../../src/build/application/commands/make-commands';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { chooseInside, startingScene } from '../../src/editing/application/projects/editor-scene';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { createPieceDescriber } from '../../src/spec/application/describe-piece';
import { piecefronts } from '../../src/furniture/domain/drawings/fronts';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { layDoors } from '../../src/doors/domain/door-plans';
import type { EditorDesign, EditorDivider, EditorItem } from '../../src/design/domain/wardrobe/editor-design';
import { doorsEqual, equalDoors } from '../../src/furniture/domain/wardrobe/equal-doors';
import { frontsKept } from '../../src/furniture/domain/wardrobe/fronts-kept';
import { sectionWidths } from '../../src/furniture/domain/wardrobe/shape/wardrobe-shape';
import { createEqualDoorsOffer } from '../../src/furniture/presentation/equal-doors-offer';
import { createDesignSpecCodec } from '../../src/spec/infrastructure/serialization/design-spec-codec';
import { PLATFORM_OFFER } from './platform-offer';
import { alone, wardrobe } from './rule-fixtures';
import { worked } from '../helpers/worked';

const S = PLATFORM_STUDIO;
const mm = (cm: number) => Math.round(cm * 1000) / 100;
const total = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);
const spread = (list: readonly number[]) => Math.max(...list) - Math.min(...list);
const bays = (design: EditorDesign) => sectionWidths(S, design);
/** The hinged leaves a line across the front at `y` meets, left to right, as cut: millimetres. */
const leavesAt = (design: EditorDesign, y = design.h / 2) => piecefronts(S, design).fronts
  .filter(f => f.type === 'hinged' && f.y0 < y && f.y1 > y).sort((a, b) => a.x0 - b.x0).map(f => mm(f.x1 - f.x0));

interface Piece extends Partial<EditorDesign> { readonly overlay?: FrontOverlay; readonly gap?: number; readonly board?: number; readonly leaves?: Record<string, LeafSettings>; readonly openByDefault?: boolean }
/** A wardrobe with these bays and doors; closed throughout unless its leaves say otherwise. */
function closed({ overlay = 'full', gap = 2, board = 18, leaves = {}, openByDefault = false, ...over }: Piece): EditorDesign {
  const secs = over.secs ?? [];
  const design = wardrobe({ h: 220, doors: 'hinged', fronts: { overlay, reveal: gap, leaves, openByDefault }, ...over,
    secs: [...secs, [], [], [], [], [], []].slice(0, 6), wt: [...over.wt ?? [], 100, 100, 100, 100, 100, 100].slice(0, 6) });
  return board === 18 ? design : { ...design, construction: { panelThicknessMm: board } as never };
}
/** The piece as the rule makes it, its doors checked: every leaf within a millimetre, the bays whole millimetres that add
 * up to what they did. */
function made(design: EditorDesign, label = ''): EditorDesign {
  const result = equalDoors(S, design);
  assert.ok(result, `${label}: no doors side by side`);
  assert.ok(!('refused' in result), `${label}: ${'refused' in result ? result.refused : ''}`);
  const after = result.equal ? design : { ...design, ...result.placed }, before = bays(design), widths = bays(after);
  assert.ok(Math.abs(total(widths) - total(before)) < 1e-6, `${label}: ${before} became ${widths}`);
  for (const w of widths.slice(0, -1)) assert.ok(Math.abs(w * 10 - Math.round(w * 10)) < 1e-6, `${label}: a bay of ${w} cm`);
  assert.equal(doorsEqual(S, after), true, label);
  return after;
}
const found = (design: EditorDesign) => new Set(verifyPiece(S, makePiece(S, alone(design), 1)!).map(d => `${d.kind} ${d.what}`));

test('equal doors · four bays alike at 220 cm show four doors not alike; the partitions stand where equal doors meet', () => {
  const design = closed({ w: 220, n: 4 });
  assert.deepEqual(leavesAt(design), [553, 544, 543, 552]);
  assert.equal(doorsEqual(S, design), false);
  const after = made(design);
  assert.deepEqual(leavesAt(after), [548, 548, 548, 548]);
  assert.deepEqual(bays(after).map(mm), [523, 532, 532, 523]);
  const result = equalDoors(S, design)!;
  assert.ok(!('refused' in result) && !result.equal && result.leaves === 4 && Math.abs(result.width - 54.8) < .001);
  assert.deepEqual(equalDoors(S, after), { equal: true }, 'nothing more to do');
});

test('equal doors · one to six bays, single and double leaves, joined doors, every overlay, gap and board: every leaf within a millimetre', () => {
  let checked = 0;
  const layouts: readonly { readonly name: string; readonly leaves: (n: number) => Record<string, LeafSettings> }[] = [
    { name: 'one door a bay', leaves: n => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${i}.0`, { leaves: 1 }])) },
    { name: 'pairs and single doors', leaves: n => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${i}.0`, { leaves: i % 2 ? 2 : 1 }])) },
    { name: 'pairs', leaves: n => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${i}.0`, { leaves: 2 }])) },
    { name: 'the first two bays behind one pair', leaves: n => ({ ...Object.fromEntries(Array.from({ length: n }, (_, i) => [`${i}.0`, { leaves: 1 }])), ...(n > 1 ? { '0.0': { leaves: 2, join: ['right'] }, '1.0': {} } : {}) }) },
  ];
  for (let n = 1; n <= 6; n++) for (const { name, leaves } of layouts) for (const overlay of ['full', 'half', 'inset'] as const)
    for (const gap of [2, 3, 4]) for (const board of [16, 18, 25]) for (const w of [n * 45 + 7.3, n * 52]) {
      // A bay narrower than its neighbours, so there is something to move whatever the overlay.
      const design = closed({ w, n, overlay, gap, board, leaves: leaves(n), wt: [90] }), label = `${n} bays, ${name}, ${overlay}, ${gap} mm, ${board} mm, ${w} cm`;
      const doors = leavesAt(design);
      if (n === 1 || n === 2 && name.startsWith('the first two')) { assert.equal(equalDoors(S, design), null, label); continue; }
      const after = made(design, label), cut = leavesAt(after);
      assert.equal(cut.length, doors.length, label);
      assert.ok(spread(cut) <= 1.001, `${label}: ${cut}`);
      checked++;
    }
  assert.ok(checked > 1000, `${checked} pieces`);
});

test('equal doors · leaves the piece counts itself are counted again, and the bays move the least way', () => {
  // Bays just either side of what one leaf may be wide: one door is a pair and the next is not.
  const design = closed({ w: 240.4, n: 4 });
  assert.equal(leavesAt(design).length, 6);
  const after = made(design);
  assert.ok(spread(bays(design).map((w, i) => w - bays(after)[i]!)) < 2, `${bays(design)} became ${bays(after)}`);
  assert.ok([4, 8].includes(leavesAt(after).length));
});

test('equal doors · three bays of 60 cm laid out as pair, door, pair come to three doors, as many leaves each', () => {
  const blank = closed({ w: 180, n: 3, doors: 'none' }), laid = layDoors(S, blank, bays(blank), 'bay');
  assert.ok('fronts' in laid);
  const design = { ...blank, fronts: { ...laid.fronts, leaves: { ...laid.fronts!.leaves, '0.0.1': { hinge: 'right' as const } } }, doors: laid.doors };
  assert.equal(leavesAt(design).length, 5, 'the end doors are a little wider than a leaf may be');
  const after = made(design);
  assert.deepEqual(leavesAt(after).map(Math.round), [598, 598, 598]);
  assert.deepEqual(Object.keys(after.fronts!.leaves!), ['0.0', '1.0', '2.0'], 'the second leaf is gone with its settings');
  assert.deepEqual(leavesAt(design).length, 5, 'the piece it was given is as it was');
  // A wide bay each side of a narrow one is a pair by need: one leaf there would be wider than a door hangs.
  const wide = closed({ w: 250, n: 3, wt: [100, 50, 100], leaves: { '0.0': { leaves: 2 }, '1.0': { leaves: 1 }, '2.0': { leaves: 2 } } });
  assert.equal(leavesAt(made(wide)).length, 5);
  // A pair a person put on a bay one door would close stays a pair.
  assert.equal(leavesAt(made(closed({ w: 170, n: 3, leaves: { '0.0': { leaves: 2 }, '1.0': { leaves: 1 }, '2.0': { leaves: 1 } } }))).length, 4);
});

test('equal doors · a wardrobe made wider keeps the leaves its doors have', () => {
  const { state, commands, design } = inRoom(180, 3);
  assert.equal(leavesAt(state).length, 5);
  assert.equal(design.makeDoorsEqual(), true);
  assert.equal(leavesAt(state).length, 3);
  for (const w of [170, 176.4, 180]) {
    commands.setCabinetSize('w', w);
    assert.equal(leavesAt(state).length, 3);
    assert.ok(spread(leavesAt(state)) <= 1.001, `${w}: ${leavesAt(state)}`);
  }
});

test('equal doors · an open bay and one behind a fixed panel keep their width; sliding doors have none to set out', () => {
  const open = closed({ w: 220, n: 4, leaves: { '1.0': { leaves: 0 } } }), after = made(open);
  assert.equal(bays(after)[1], bays(open)[1]);
  assert.ok(spread(leavesAt(after)) <= 1.001 && leavesAt(after).length === 3);
  const fixed = closed({ w: 220, n: 4, leaves: { '2.0': { type: 'fixed' } } });
  assert.equal(bays(made(fixed))[2], bays(fixed)[2]);
  assert.equal(equalDoors(S, closed({ w: 220, n: 4, openByDefault: true })), null);
  assert.equal(equalDoors(S, { ...open, doors: 'none' }), null);
  assert.equal(equalDoors(S, closed({ w: 220, n: 4, fronts: { sliding: {} } as never })), null);
});

const shelf = (i: number, y: number, x1: number, x0 = 0): EditorDivider => ({ i, orientation: 'horizontal', x0, x1, y });
const upright = (i: number, x: number, y1 = 214): EditorDivider => ({ i, orientation: 'vertical', x, y0: 0, y1 });
/** The piece with these boards put in behind the doors it has: an upright parts the doors only where it was there before them. */
const behind = (design: EditorDesign, ...dividers: EditorDivider[]): EditorDesign => frontsKept(S, design, { ...design, dividers: [...design.dividers, ...dividers] });

test('equal doors · doors over and under a shelf keep to one line across the front, and the shelf follows its bay', () => {
  const [a, , , d] = bays(closed({ w: 220, n: 4 })), design = closed({ w: 220, n: 4, dividers: [shelf(0, 60, a!), shelf(3, 60, d!)] });
  assert.equal(leavesAt(design, 30).length, 4);
  const after = made(design);
  for (const y of [30, 150]) assert.ok(spread(leavesAt(after, y)) <= 1.001, `${leavesAt(after, y)}`);
  assert.deepEqual(after.dividers.map(q => mm(q.x1!)), [523, 523]);
  // One wide door low down over two bays, single doors above it all along: the longest doors are the line taken.
  const wide = closed({ w: 220, n: 4, dividers: [shelf(0, 60, a!), shelf(1, 60, bays(design)[1]!)], leaves: { '0.0': { leaves: 2, join: ['right'] } } });
  assert.ok(spread(leavesAt(made(wide), 150)) <= 1.001);
});

test('equal doors · a loose upright two doors meet on moves with them; one behind a door stands where it did', () => {
  const design = closed({ w: 160, n: 2, wt: [105, 50], dividers: [upright(0, 52)] });
  assert.equal(leavesAt(design).length, 3);
  const after = made(design);
  assert.ok(spread(leavesAt(after)) <= 1.001, `${leavesAt(after)}`);
  assert.notEqual(after.dividers[0]!.x, 52);
  const low = behind(closed({ w: 220, n: 3 }), upright(0, 30, 80));
  assert.equal(leavesAt(low, 40).length, leavesAt(low, 150).length);
  assert.equal(made(low).dividers[0]!.x, 30);
});

const rail = (over: Partial<EditorItem> = {}): EditorItem => ({ k: 'short', h: 100, purpose: 'shirts', ...over } as EditorItem);

test('equal doors · what stands in a bay takes its new width; one that would be too narrow or too wide is named and nothing moves', () => {
  const at = (w: number, items: EditorItem[], bay = 0, over: Piece = {}) => closed({ w, n: 4, secs: Array.from({ length: 4 }, (_, i) => i === bay ? items : []), ...over });
  const pinned = at(220, [rail({ x: 0, w: bays(closed({ w: 220, n: 4 }))[0]!, y: 0 })]);
  assert.equal(made(pinned).secs[0]![0]!.w, 52.3, 'a fitting as wide as its bay');
  // A rail facing the front needs 55 cm. Its end bay gives 8 to 9 mm to the middle ones.
  const facing = (w: number) => at(w, [rail({ front: true })], 0, { d: 40 });
  const fits: number[] = [], not: number[] = [];
  for (let w = 228; w <= 236; w = Math.round((w + .1) * 10) / 10) {
    const design = facing(w), result = equalDoors(S, design)!;
    if (bays(design)[0]! < 55) continue;
    if ('refused' in result) assert.match(result.refused, /^Equal doors do not fit here: Front-facing short hang would be 54\.\d cm wide, and at least 55 cm is needed\.$/);
    else assert.ok(bays(made(design))[0]! >= 55);
    ('refused' in result ? not : fits).push(w);
  }
  assert.ok(not.length > 10 && fits.length > 10, `${fits.length} fit, ${not.length} do not`);
  assert.ok(Math.max(...not) < Math.min(...fits), 'a rail that just fits is kept, one a millimetre short is not');
  // A middle bay takes 8 to 9 mm. A built-in fridge is made for one up to 57 cm.
  const fridge = (w: number) => at(w, [{ k: 'fridge', h: 178, y: 0, purpose: 'food' } as EditorItem], 1);
  assert.ok(bays(made(fridge(235)))[1]! <= 57);
  assert.match((equalDoors(S, fridge(237)) as { refused: string }).refused, /^Equal doors do not fit here: Integrated fridge would be 57\.\d cm wide, and at most 57 cm is allowed\.$/);
});

test('equal doors · what the rule makes is built as well as what it was given', () => {
  const design = (board: number, overlay: FrontOverlay): EditorDesign => {
    const blank = closed({ w: 226.4, n: 4, board, overlay }), w = bays(blank);
    return { ...behind(blank, shelf(0, 100, w[0]!), shelf(2, 60, w[2]!), shelf(2, 130, w[2]!), upright(1, 25, 90)),
      secs: [[rail({ y: 104 })], [], [{ k: 'drawer', h: 20, y: 0, purpose: 'folded' } as EditorItem, { k: 'drawer', h: 20, y: 20, purpose: 'folded' } as EditorItem], [rail({ y: 0, x: 0, w: w[3]! })], [], []] };
  };
  for (const board of [16, 18, 25]) for (const overlay of ['full', 'half', 'inset'] as const) {
    const before = design(board, overlay), was = found(before);
    const after = made(before, `${board} ${overlay}`);
    assert.deepEqual([...found(after)].filter(d => !was.has(d)), [], `${board} ${overlay}`);
  }
});

test('equal doors · a layout of one door a bay keeps its doors', () => {
  const blank = closed({ w: 220, n: 4, doors: 'none' }), laid = layDoors(S, blank, bays(blank), 'bay');
  assert.ok('fronts' in laid, JSON.stringify(laid));
  const after = made({ ...blank, fronts: laid.fronts, doors: laid.doors });
  assert.deepEqual(after.fronts, laid.fronts);
  assert.deepEqual(leavesAt(after), [548, 548, 548, 548]);
});

/** A wardrobe in a room with its commands, as the editor has it; `steps` counts what one Undo takes back. */
function inRoom(w: number, n: number, over: Partial<EditorDesign> = {}) {
  const scene = startingScene(), said: string[] = [];
  let steps = 0;
  const effects = { report: (m: string) => { said.push(m); }, checkpoint: () => { steps++; } };
  const commands = createSceneCommands(() => scene, { studioCtx: S, ...effects });
  const cabinet = commands.addCabinet(false, 'regular', undefined, { w, h: 220 })!, state = cabinet.state as EditorDesign;
  const design = createDesignCommands(S, () => cabinet, effects, { fittings: undefined, items: S, limits: S.limits });
  const make = createMakeCommands(S, () => scene, { checkpoint: effects.checkpoint, limits: S.limits, report: effects.report, materials: S.offered('materials').map(e => e.item), methods: S });
  for (let k = 1; k < n; k++) design.changeSections(1);
  Object.assign(state, over);
  assert.equal(state.n, n);
  assert.ok(design.layOutDoors(over.dividers ? 'space' : 'bay') !== null, said.join());
  return { state, said, commands, design, make, id: cabinet.id, chooseBay: (bay: number) => chooseInside(cabinet, { bay }), step: (act: () => void) => { const was = steps; act(); return steps - was; } };
}

test('equal doors · one tap makes them equal in one step, once; a wardrobe with no two doors side by side says so', () => {
  const { state, design, step, said } = inRoom(220, 4);
  assert.ok(spread(leavesAt(state)) > 9);
  assert.equal(step(() => assert.equal(design.makeDoorsEqual(), true)), 1);
  assert.deepEqual(leavesAt(state), [548, 548, 548, 548]);
  assert.equal(step(() => assert.equal(design.makeDoorsEqual(), false)), 0, 'nothing left to do');
  assert.deepEqual(said, []);
  const one = inRoom(100, 1);
  assert.equal(one.step(() => assert.equal(one.design.makeDoorsEqual(), false)), 0);
  assert.deepEqual(one.said, ['No two hinged doors stand side by side here.']);
});

test('equal doors · once equal they stay so as the wardrobe is made wider and narrower, typed or dragged, over the edges or between', () => {
  for (const overlay of ['full', 'half', 'inset'] as const) {
    const { state, commands, design, step } = inRoom(220, 4);
    if (overlay !== 'full') design.setFrontOverlay(overlay);
    design.makeDoorsEqual();
    for (const w of [201.3, 220, 178.9, 263.7, 300, 219.9]) {
      assert.equal(step(() => assert.equal(commands.setCabinetSize('w', w), true)), 1, `${overlay} ${w}`);
      assert.equal(state.w, w);
      assert.ok(spread(leavesAt(state)) <= 1.001, `${overlay} ${w}: ${leavesAt(state)}`);
    }
    // The slider and the side's handle set the width again and again without a step of their own.
    for (let w = 220; w > 200; w = Math.round((w - .3) * 10) / 10) {
      commands.setCabinetSize('w', w, false);
      assert.ok(spread(leavesAt(state)) <= 1.001, `${overlay} dragged to ${w}: ${leavesAt(state)}`);
    }
  }
});

test('equal doors · the shelves and uprights behind equal doors go with them, wider or narrower', () => {
  const blank = inRoom(220, 3).state, [a, b] = bays(blank), h = 215;
  const { state, commands, design, said } = inRoom(220, 3, { dividers: [shelf(0, 90, a!), upright(1, b! / 2, h), shelf(2, 90, bays(blank)[2]!)] });
  assert.equal(design.makeDoorsEqual(), true, said.join());
  const doors = leavesAt(state, 150).length;
  for (const w of [201.3, 250.4, 220]) {
    assert.equal(commands.setCabinetSize('w', w), true, `${w}: ${said.join()}`);
    assert.equal(leavesAt(state, 150).length, doors);
    for (const y of [40, 150]) assert.ok(spread(leavesAt(state, y)) <= 1.001, `${w}: ${leavesAt(state, y)}`);
    assert.equal(mm(state.dividers[0]!.x1!), mm(bays(state)[0]!));
    assert.equal(mm(state.dividers[2]!.x1!), mm(bays(state)[2]!));
  }
});

test('equal doors · an upright between two doors of one bay goes to where they meet; a board put in behind equal doors leaves them so', () => {
  const { state, design, said, chooseBay } = inRoom(160, 2, { wt: [105, 50, 100, 100, 100, 100], dividers: [upright(0, 52, 215)] });
  assert.equal(design.makeDoorsEqual(), true, said.join());
  const doors = leavesAt(state), x = state.dividers[0]!.x!;
  assert.ok(doors.length === 3 && spread(doors) <= 1.001 && x !== 52, `${doors} at ${x}`);
  chooseBay(1);
  design.addShelfBoard();
  assert.deepEqual(leavesAt(state, 30), doors);
  assert.deepEqual(leavesAt(state, 150), doors);
});

test('equal doors · another overlay, gap or board keeps them equal; doors a person left unequal stay as they are', () => {
  const { state, design, make, id, step } = inRoom(231.3, 4);
  design.makeDoorsEqual();
  const alike = (label: string) => assert.ok(spread(leavesAt(state)) <= 1.001, `${label}: ${leavesAt(state)}`);
  for (const overlay of ['half', 'inset', 'full'] as const) { assert.equal(step(() => design.setFrontOverlay(overlay)), 1, overlay); alike(overlay); }
  for (const gap of [4, 3, 2]) { assert.equal(step(() => design.setFrontReveal(gap)), 1, `${gap} mm`); alike(`${gap} mm`); }
  assert.equal(step(() => assert.equal(make.setPanelThickness(id, { kind: 'wardrobe' }, 25), true)), 1);
  alike('25 mm boards');
  const other = inRoom(220, 4), given = bays(other.state);
  other.commands.setCabinetSize('w', 240);
  other.commands.setCabinetSize('w', 220);
  other.design.setFrontReveal(3);
  assert.deepEqual(bays(other.state), given, 'its bays share the width as before');
});

test('equal doors · Fronts offers them where the doors differ and can be made equal, with the width each comes to', () => {
  const { offered } = createEqualDoorsOffer({ studioCtx: S, panel: () => null, designs: () => [], settings: { shows: () => false, listen() {} }, edits: { listen: () => () => {} }, lifetime: { cleanup() {} } });
  const uneven = closed({ w: 220, n: 4 }), equal = made(uneven), open = closed({ w: 220, n: 4, openByDefault: true });
  const stuck = closed({ w: 220, n: 4, d: 40, secs: [[rail({ front: true, w: 54, x: 0 })]], wt: [54, 53, 53, 53] });
  assert.ok('refused' in equalDoors(S, stuck)!);
  assert.equal(offered([uneven]), '4 doors, 54.8 cm each');
  for (const [name, pieces] of Object.entries({ equal: [equal], open: [open], stuck: [stuck], none: [] })) assert.equal(offered(pieces), undefined, name);
  assert.equal(offered([open, equal, uneven]), '4 doors, 54.8 cm each', 'one of several');
  assert.equal(offered([uneven, stuck, uneven]), '2 pieces');
});

test('equal doors · several pieces are made equal in one step; one that cannot take it stays as it was', () => {
  const scene = startingScene();
  let steps = 0;
  const commands = createSceneCommands(() => scene, { studioCtx: S, report() {}, checkpoint: () => { steps++; } });
  const ids = [4, 4, 1].map(n => {
    const { id, state } = commands.addCabinet(false, 'regular', undefined, { w: n * 55, h: 220 })!, design = createDesignCommands(S, worked(() => state as EditorDesign), {}, { fittings: undefined, items: S, limits: S.limits });
    for (let k = 1; k < n; k++) design.changeSections(1);
    design.layOutDoors('bay');
    return id;
  });
  const states = () => ids.map(id => scene.wardrobes.find(w => w.id === id)!.state as EditorDesign), one = JSON.stringify(states()[2]);
  steps = 0;
  assert.equal(commands.changePieces(ids, piece => createDesignCommands(S, () => piece, {}, { fittings: undefined, items: S, limits: S.limits }).makeDoorsEqual()), 2);
  assert.equal(steps, 1);
  for (const state of states().slice(0, 2)) assert.deepEqual(leavesAt(state), [548, 548, 548, 548]);
  assert.equal(JSON.stringify(states()[2]), one);
});

test('equal doors · an agent sets them equal and reads back whether they are, told why where they cannot be', () => {
  const build = (steps: readonly object[], width = 220) => buildFromSpec(createDesignSpecCodec({ studioCtx: S })
    .parseDesignSpec({ specVersion: 1, wardrobes: [{ width, height: 220, steps: [{ do: 'bays', count: 4 }, { do: 'doors', layout: 'bay' }, ...steps] }] }), 'p', { offer: PLATFORM_OFFER });
  const state = (steps: readonly object[]) => {
    const spec = build(steps);
    assert.ok(spec.ok, JSON.stringify(!spec.ok && spec.problems));
    return createEditorMapper({ studioCtx: S }).projectToScene(spec.project)!.wardrobes[0]!.state;
  };
  const { describeDress } = createPieceDescriber({ studioCtx: S }), read = (d: EditorDesign) => describeDress(d, true).equalDoors;
  const plain = state([]), equal = state([{ do: 'equal-doors' }, { do: 'equal-doors' }]);
  assert.equal(read(plain), false);
  assert.equal(read(equal), true);
  assert.deepEqual(leavesAt(equal), [548, 548, 548, 548]);
  assert.equal(read(state([{ do: 'doors', layout: 'none' }])), null);
  const refused = build([{ do: 'doors', layout: 'none' }, { do: 'equal-doors' }]);
  assert.ok(!refused.ok && /No two hinged doors stand side by side/.test(refused.problems[0]!.message), JSON.stringify(refused));
});

test('equal doors · a piece the app lays out itself has them from the start: a sideboard, a wardrobe planned for what it holds', () => {
  const spec = createDesignSpecCodec({ studioCtx: S }).parseDesignSpec({ specVersion: 1, room: { width: 700, depth: 400, height: 260 },
    storage: [{ piece: 'sideboard', against: 1, from: 0 }],
    wardrobes: [{ against: 1, from: 200, width: 180, doors: 'hinged', for: { short: 28, long: 6, folded: 30, shoes: 8 } }] });
  const built = buildFromSpec(spec, 'p', { offer: PLATFORM_OFFER });
  assert.ok(built.ok, JSON.stringify(built));
  const pieces = createEditorMapper({ studioCtx: S }).projectToScene(built.project)!.wardrobes;
  assert.equal(pieces.length, 2);
  for (const { name, state } of pieces) {
    const leaves = leavesAt(state, 30);
    assert.ok(leaves.length > 1 && spread(leaves) <= 1, name + ': ' + leaves);
  }
});

test('equal doors · what stands beside a loose upright is not squeezed to nothing for them: the doors stay as they were, and why', () => {
  const beside = [rail({ x: 0, w: 46, y: 0 }), { k: 'shelf', x: 47.8, w: 32.8, y: 0, h: 40 }] as EditorItem[];
  const design = closed({ w: 132, n: 2, wt: [80.6, 46], secs: [beside, []], dividers: [upright(0, 46.9)] });
  const result = equalDoors(S, design);
  assert.ok(result && 'refused' in result, JSON.stringify(result));
  assert.match(result.refused, /would be [\d.]+ cm wide, and at least/);
});

test('equal doors · none is made wider than its hinges carry, nor one under it: two pairs beside single doors stay pairs', () => {
  // A dressing wardrobe with small doors along the top: single doors of 57 cm either side of two pairs. In six equal bays the
  // small doors would hang as pairs, and the single doors under the outer ones be 65 cm wide.
  const over = (below: object, top: object) => ({ axis: 'h', at: 180, a: { fill: 'empty', ...below }, b: { fill: 'empty', ...top } }), single = over({ front: 'door' }, { front: 'door' });
  const layout = [55.6, 112.1, 192.3, 272.5, 329.4].reduceRight<object>((right, at, bay) => ({ axis: 'v', at, a: bay === 2 || bay === 3 ? over({ front: 'open' }, { front: 'pair' }) : single, b: right }), single);
  const built = buildFromSpec(createDesignSpecCodec({ studioCtx: S }).parseDesignSpec({ specVersion: 1, room: { width: 500, depth: 400, height: 270 }, wardrobes: [{ against: 1, width: 390, height: 256, layout }] }), 'p', { offer: PLATFORM_OFFER });
  assert.ok(built.ok, JSON.stringify(built));
  const after = made(createEditorMapper({ studioCtx: S }).projectToScene(built.project)!.wardrobes[0]!.state);
  for (const y of [60, 230]) assert.ok(leavesAt(after, y).length && leavesAt(after, y).every(mm => mm <= 600), `${y}: ${leavesAt(after, y)}`);
});
