import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_STUDIO as S } from '../helpers/platform-catalog';
import type { EditorDesign, EditorItem } from '../../src/design/domain/wardrobe/editor-design';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { interiorOf } from '../../src/furniture/domain/interior/interior';
import { cabinetDoorLeaves, cabinetDoors } from '../../src/furniture/domain/wardrobe/door-layout';
import { DOOR_LIMITS, doorHigh } from '../../src/furniture/domain/wardrobe/door-leaf';
import { frontCapabilities } from '../../src/doors/domain/front-capabilities';
import { doorBuildProblem } from '../../src/doors/domain/door-build';
import { columnChoices, columnDoors, doorColumns, type ColumnDoors } from '../../src/doors/domain/door-choices';
import { doorOffers, putDoors } from '../../src/doors/domain/door-offers';
import { doorLayouts, doorsOfKind, layDoors } from '../../src/doors/domain/door-plans';
import { withDoors } from '../../src/doors/domain/door-shelves';
import { createDoorCommands } from '../../src/doors/application/commands/door-commands';
import { createPieceWorkbench } from '../../src/furniture/application/commands/piece-design-commands';
import { worked } from '../helpers/worked';

/**
 * A bay taller than one door hangs, with shelves in it already (ALi, 2026-12-26: "even if we have shelf they are not
 * detected"): the shelf there is what an upper and a lower door meet at, whoever put it in, under a flat top and a sloped one.
 */
const widths = (s: EditorDesign) => createWardrobeGeometry(S, () => s).widths();
const item = (k: string, h: number, y: number): EditorItem => ({ k, h, y } as EditorItem);
/** Clothes on a rail, shelves of folded clothes under them, a box shelf over them. */
const full = () => [item('folded', 30, 0), item('folded', 30, 30), item('short', 100, 60), item('seasonal', 40, 160)];
const SLOPED = { template: 'sloped', top: [{ x: 0, y: 150 }, { x: 110, y: 250 }, { x: 300, y: 250 }] } as unknown as NonNullable<EditorDesign['shape']>;
const piece = (over: Partial<EditorDesign> = {}): EditorDesign => ({ ...createEditorState(S), w: 300, h: 250, d: 60, n: 5, doors: 'none', dividers: [],
  secs: [[], [], full(), full(), full(), []], ...over });
const TOPS = { flat: piece(), sloped: piece({ shape: SLOPED }) };
const hung = (s: EditorDesign) => cabinetDoors(S, s, widths(s)).filter(d => d.of > 0);
const highest = (s: EditorDesign) => Math.max(...hung(s).map(d => doorHigh(S, s, d) - d.y0));
const boards = (s: EditorDesign) => interiorOf(S, s).map(b => b.boards.map(q => [q.x0, q.x1, q.y0, q.y1].map(v => Math.round(v * 10) / 10).join()).sort());
const uses = (s: EditorDesign) => interiorOf(S, s).map(b => b.openings.map(o => [o.y0, o.y1].map(v => Math.round(v * 10) / 10).join()));
function made(s: EditorDesign, result: ReturnType<typeof putDoors>): EditorDesign {
  assert.ok(!('reason' in result), 'reason' in result ? result.reason : '');
  return withDoors(s, result);
}

for (const [top, s] of Object.entries(TOPS)) {
  test(`${top}: bays with a shelf two doors can meet at are never too tall`, () => {
    const { offers, misfits } = doorOffers(S, s, widths(s));
    assert.deepEqual(misfits.filter(m => m.area.x0 > 110), []);
    for (const bay of [2, 3, 4]) assert.equal(offers.filter(o => o.openings[0]!.bay === bay).length, 2, `bay ${bay + 1}`);
  });

  test(`${top}: the doors come with that shelf made a fixed one, and what is inside stays where it is`, () => {
    const before = structuredClone(s), next = made(s, putDoors(S, s, widths(s)));
    assert.deepEqual(s, before, 'reading and planning change nothing');
    assert.ok(highest(next) <= DOOR_LIMITS.height);
    assert.deepEqual(boards(next), boards(s)); assert.deepEqual(uses(next), uses(s));
    assert.deepEqual(next.secs.map(bay => bay.map(it => it.k)), s.secs.map(bay => bay.map(it => it.k)));
    assert.deepEqual(next.dividers.map(d => d.i), [2, 3, 4], 'one shelf a bay, no board more');
    assert.equal(new Set(next.dividers.map(d => d.y)).size, 1, 'the doors meet in one line');
    assert.equal(doorBuildProblem(S, next), undefined);
    assert.deepEqual(doorOffers(S, next, widths(next)).faults, []);
  });

  test(`${top}: Hinged, one door per bay and a column hang the same doors`, () => {
    const all = made(s, putDoors(S, s, widths(s))), spaces = (d: EditorDesign) => hung(d).map(q => q.openings.map(o => `${o.bay}.${o.row}`).join('+'));
    assert.deepEqual(spaces(made(s, doorsOfKind(S, s, widths(s), 'hinged'))), spaces(all));
    assert.deepEqual(spaces(made(s, layDoors(S, s, widths(s), 'bay'))), spaces(all));
    assert.ok(doorLayouts(S, s, widths(s)).some(l => l.id === 'bay'));
    const column = doorColumns(S, s, widths(s)).find(c => c.openings[0]!.bay === 3)!;
    const choices = columnChoices(S, s, widths(s), column.key);
    assert.deepEqual(choices.map(c => c.id), ['none', 'left', 'right', 'split']);
    const one = made(s, columnDoors(S, s, widths(s), column.key, 'left' as ColumnDoors));
    assert.deepEqual(hung(one).map(d => d.bay), [3, 3]);
    assert.deepEqual(one.dividers.map(d => d.i), [3], 'the other bays keep their shelves as they are');
    assert.deepEqual(one.secs[4], s.secs[4]);
  });
}

test('a bay one door can close keeps its one door, its shelves behind it', () => {
  const s = piece({ h: 230 }), next = made(s, putDoors(S, s, widths(s)));
  assert.equal(hung(next).length, 5); assert.deepEqual(next.dividers, []); assert.deepEqual(next.secs, s.secs);
});

test('shelves too low or too high for both doors part nothing: the bay is still too tall', () => {
  const s = piece({ h: 285, n: 1, w: 60, secs: [[item('folded', 25, 0)], [], [], [], [], []] });
  assert.deepEqual(doorOffers(S, s, widths(s)).misfits.map(m => m.problem), ['tall']);
});

test('where the slope leaves the upper door no side to hang on, every bay parts at the lower shelf they share', () => {
  const s = piece({ w: 320, shape: { template: 'sloped', top: [{ x: 0, y: 114.2 }, { x: 161.5, y: 249.7 }, { x: 320, y: 250 }] } as unknown as NonNullable<EditorDesign['shape']>, secs: [[], [], full(), full(), [], []] });
  const next = made(s, doorsOfKind(S, s, widths(s), 'hinged'));
  assert.deepEqual(next.dividers.map(d => [d.i, Math.round(d.y!)]), [[2, 159], [3, 159]]);
  assert.equal(doorBuildProblem(S, next), undefined);
});

test('a single door under a slope hangs on its higher side where the lower one is too short for hinges', () => {
  const s = piece({ w: 60, h: 80, n: 1, secs: [[], [], [], [], [], []], shape: { template: 'sloped', top: [{ x: 0, y: 30 }, { x: 60, y: 80 }] } as unknown as NonNullable<EditorDesign['shape']> });
  const next = made(s, putDoors(S, s, widths(s)));
  assert.deepEqual(cabinetDoorLeaves(S, next, widths(next)).map(l => l.hinge), ['right']);
  assert.equal(doorBuildProblem(S, next), undefined);
});

test('a door grown too tall over a shelf is separated there, not given another shelf', () => {
  const low = piece({ h: 235 }), s = { ...made(low, putDoors(S, low, widths(low))), h: 250 }, can = frontCapabilities(S, s, '3.0.0'), bare = frontCapabilities(S, s, '0.0.0');
  assert.deepEqual([can.separate, can.shelve], [true, undefined]); assert.deepEqual([bare.separate, bare.shelve], [undefined, true]);
});

/** The piece's own commands, as the editor gives them: what goes round every edit goes round these too. */
function editing(s: EditorDesign) {
  const said: string[] = [], steps: string[] = [];
  const bench = createPieceWorkbench(S, worked(() => s), { checkpoint: () => { steps.push(''); }, report: (m: string) => { said.push(m); } }, { fittings: undefined, items: S, limits: S.limits });
  return { said, steps, commands: createDoorCommands(bench) };
}
test('Hinged hangs the doors with their shelves in one step, and taking doors off changes no shelf', () => {
  const s = piece(), { commands, steps, said } = editing(s), planned = made(s, doorsOfKind(S, s, widths(s), 'hinged'));
  commands.setDoors('hinged');
  assert.deepEqual([steps.length, said], [1, []]);
  assert.deepEqual([s.fronts, s.dividers, s.secs], [planned.fronts, planned.dividers, planned.secs]);
  assert.deepEqual(hung(s).map(d => d.bay), [2, 2, 3, 3, 4, 4]);
  const inside = JSON.stringify([s.secs, s.dividers]);
  commands.setColumnDoors('3.0', 'none');
  assert.equal(steps.length, 2); assert.equal(JSON.stringify([s.secs, s.dividers]), inside);
  assert.deepEqual(hung(s).map(d => d.bay), [2, 2, 4, 4]);
});

test('a door on the open space of such a bay is the two that close it', () => {
  const s = piece(), { commands } = editing(s);
  assert.ok(commands.putDoorOn('4.0'));
  assert.deepEqual(hung(s).map(d => d.bay), [4, 4]); assert.deepEqual(s.dividers.map(d => d.i), [4]);
});

test('Separate parts a door grown too tall at the shelf in it', () => {
  const s = piece({ h: 235 }), { commands } = editing(s);
  commands.setDoors('hinged'); s.h = 250;
  assert.equal(hung(s).filter(d => d.bay === 3).length, 1);
  assert.ok(commands.separateDoors('3.0.0'));
  assert.deepEqual(hung(s).map(d => d.bay), [0, 1, 2, 3, 3, 4]); assert.deepEqual(s.dividers.map(d => d.i), [3]);
});
