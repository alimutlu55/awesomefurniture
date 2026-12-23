import { test } from 'node:test';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import assert from 'node:assert/strict';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { alone } from './rule-fixtures';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { createProject } from '../../src/design/domain/project/project';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { cabinetDoorLeaves, cabinetDoors, cabinetOpenings, doorSpaces } from '../../src/furniture/domain/wardrobe/door-layout';
import { doorOffers, putDoors } from '../../src/doors/domain/door-offers';
import { hangDoorsProblem } from '../../src/doors/domain/door-plans';
import { type ChosenInside, nothingChosen } from '../../src/editing/application/projects/editor-scene';
import { worked } from '../helpers/worked';

/**
 * A divider makes columns wherever it stands (the owner, 2026-12-22: "a divider doesn't have to be from ground"): from the
 * board or front under it to the board or front over it. How tall the divider is, or the piece, never changes the columns;
 * whether a door can hang there is for the build check (door-build.ts).
 */
type Board = EditorDesign['dividers'][number];
const rules = (s: EditorDesign) => createWardrobeGeometry(PLATFORM_STUDIO, () => s);
const widths = (s: EditorDesign): number[] => rules(s).widths();
const r = (v: number) => Number.isFinite(v) ? Math.round(v * 10) / 10 : 'top';
const upright = (x: number, y0: number, y1 = 300): Board => ({ i: 0, orientation: 'vertical', x, y0, y1, want: y1 });
/** One bay, 230 cm tall, with these fittings from the floor up and an upright over them. */
function wardrobe(w: number, items: EditorDesign['secs'][number] = [], more: Partial<EditorDesign> = {}): EditorDesign {
  return { ...createEditorState(PLATFORM_STUDIO), w, h: 230, d: 60, n: 1, doors: 'none', secs: [items, [], [], [], [], []], dividers: [], ...more };
}
const place = (s: EditorDesign, ...boards: Board[]) => { s.dividers = boards.map(b => b.orientation === 'vertical' ? rules(s).clampDivider(b) as Board : b); return s; };
const spaces = (s: EditorDesign) => doorSpaces(PLATFORM_STUDIO, s, widths(s)).map(o => [r(o.x0), r(o.x1), r(o.y0), r(o.y1)]);
const offered = (s: EditorDesign) => doorOffers(PLATFORM_STUDIO, s, widths(s));
const drawer = { k: 'drawer' as const, h: 25 };
/** Every door offered, hung. */
function closed(s: EditorDesign): EditorDesign {
  const made = putDoors(PLATFORM_STUDIO, s, widths(s));
  assert.ok(!('reason' in made), 'reason' in made ? made.reason : '');
  return { ...s, fronts: made.fronts, doors: made.doors };
}

test('a divider standing on a drawer makes two columns over it, and each takes its doors', () => {
  const s = place(wardrobe(150, [drawer]), upright(45, 25));
  assert.deepEqual(spaces(s), [[.1, 149.9, 8.2, 34.7], [.1, 46.7, 34.9, 'top'], [46.9, 149.9, 34.9, 'top']]);
  const { offers, misfits } = offered(s);
  assert.deepEqual(offers.map(o => [r(o.area.x0), r(o.area.x1), o.leaves]), [[.1, 46.7, 1], [46.9, 149.9, 2]]);
  assert.deepEqual(misfits, []);
  assert.equal(hangDoorsProblem(PLATFORM_STUDIO, s, widths(s), 'hinged'), undefined);
});

test('the doors over the drawer hang on the divider and the sides, and the piece can be built', () => {
  const s = closed(place(wardrobe(150, [drawer]), upright(45, 25)));
  const leaves = cabinetDoorLeaves(PLATFORM_STUDIO, s, widths(s));
  assert.deepEqual(leaves.map(l => l.hinge), ['left', 'left', 'right']);
  assert.deepEqual(verifyPiece(PLATFORM_STUDIO, makePiece(PLATFORM_STUDIO, alone(s), 1)!).map(d => d.what), []);
});

test('a divider on a shelf, two on one drawer, and two of different heights each part what they stand beside', () => {
  const on = wardrobe(150), full = widths(on)[0]!;
  place(on, { i: 0, orientation: 'horizontal', x0: 0, x1: full, y: 60 }, upright(45, 61.3));
  assert.equal(spaces(on).length, 3);
  assert.equal(spaces(place(wardrobe(170, [drawer]), upright(50, 25), upright(110, 25))).length, 4);
  const two = place(wardrobe(170, [drawer]), upright(50, 25), upright(110, 80));
  // Neither has anything over it or under it but the drawer: three columns.
  assert.deepEqual(spaces(two).map(q => q.slice(0, 2)), [[.1, 169.9], [.1, 51.7], [51.9, 111.7], [111.9, 169.9]]);
  const turned = { ...two, dividers: [...two.dividers].reverse() };
  assert.deepEqual(spaces(turned), spaces(two), 'whichever was put in first');
});

test('a divider that stops under the top still makes its columns the whole height, however tall the piece is', () => {
  const at = (h: number, to: number) => spaces(place(wardrobe(150, [], { h }), { ...upright(75, 0, to), want: to }));
  for (const [h, to] of [[230, 220], [230, 200], [230, 120], [240, 200], [200, 180]] as const) {
    assert.deepEqual(at(h, to).map(q => [q[0], q[1], q[3]]), [[.1, 76.7, 'top'], [76.9, 149.9, 'top']], `${to} cm in ${h}`);
  }
});

test('what lies across over a divider ends its columns: a shelf, or a drawer', () => {
  const s = wardrobe(150), full = widths(s)[0]!;
  place(s, { ...upright(75, 0, 100), want: 100 }, { i: 0, orientation: 'horizontal', x0: 0, x1: full, y: 100.9 });
  assert.equal(spaces(s).length, 3);
  const under = place(wardrobe(150, [{ k: 'drawer', h: 25, y: 120 }]), { ...upright(75, 0, 100), want: 100 });
  assert.deepEqual(spaces(under).map(q => q.slice(0, 2)), [[.1, 76.7], [76.9, 149.9], [.1, 149.9]]);
});

test('two dividers standing one on the other part the doors as one, the whole height', () => {
  const s = place(wardrobe(150), { ...upright(45, 0, 118), want: 118 }, upright(45, 118));
  assert.deepEqual(spaces(s), [[.1, 46.7, 8.2, 'top'], [46.9, 149.9, 8.2, 'top']]);
});

const commandsOf = (s: EditorDesign, chosen: Partial<ChosenInside> = {}) => createDesignCommands(PLATFORM_STUDIO, worked(() => s, chosen), {}, { fittings: undefined, items: PLATFORM_STUDIO, limits: PLATFORM_STUDIO.limits });
const sceneOf = (s: EditorDesign) => createSceneCommands(() => ({ wardrobes: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, state: s, chosen: nothingChosen() }], activeWardrobe: 1, nextWardrobeId: 2 }) as never, { studioCtx: PLATFORM_STUDIO });

test('the doors beside a divider that stops short reach the top still when the piece is made taller or lower', () => {
  for (const h of [220, 215, 235, 240]) {
    const s = closed(place(wardrobe(150), { ...upright(75, 0, 200), want: 200 })), before = seen(s);
    assert.equal(before.length, 4);
    assert.equal(sceneOf(s).setCabinetSize('h', h), true);
    assert.deepEqual(seen(s), before, `${h} cm`);
  }
});

test('a drawer taken out from under a divider, or put in over it, takes no door off', () => {
  const s = closed(place(wardrobe(150, [drawer]), upright(75, 25))), doors = seen(s).length;
  commandsOf(s, { item: 0 }).deleteItem(0, 0);
  assert.equal(s.secs[0]!.length, 0);
  assert.equal(seen(s).length, doors, 'the drawer is gone, its doors are not');
  const low = closed(place(wardrobe(110), { ...upright(55, 0, 100), want: 100 })), hung = seen(low).length;
  commandsOf(low).run(() => { low.secs[0]!.push({ k: 'drawer', h: 25, y: 130 }); });
  assert.equal(spaces(low).length, 3, 'the drawer lies across, over the divider');
  assert.equal(seen(low).length, hung);
});

test('a divider the whole height parts the doors as it always did', () => {
  const s = place(wardrobe(150), upright(45, 0));
  assert.deepEqual(spaces(s), [[.1, 46.7, 8.2, 'top'], [46.9, 149.9, 8.2, 'top']]);
});

test('a kitchen cabinet with a divider over its drawer has two columns over the drawer front', () => {
  const s: EditorDesign = { ...createEditorState(PLATFORM_STUDIO), ...createKitchenDesign(PLATFORM_STUDIO, 'base'), w: 100, doors: 'none' };
  s.secs = [[{ k: 'drawer', h: 20 }], [], [], [], [], []];
  place(s, upright(40, 20));
  const got = spaces(s);
  assert.equal(got.length, 2);
  assert.deepEqual([got[0]![2], got[0]![3]], [got[1]![2], got[1]![3]], 'both start over the drawer front');
  assert.deepEqual(cabinetOpenings(PLATFORM_STUDIO, s, widths(s)).length, 3);
  assert.deepEqual(cabinetDoors(PLATFORM_STUDIO, closed(s), widths(s)).map(d => d.of), [1, 1]);
});

const { projectToScene, sceneToProject } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const { parseProject } = createProjectCodec({ studioCtx: PLATFORM_STUDIO });
const saved = (s: EditorDesign) => sceneToProject(createProject('p', 'P'), { wardrobes: [{ id: 1, name: 'Wardrobe', x: 0, y: 0, z: 0, angle: 0, state: s, chosen: nothingChosen() }], activeWardrobe: 1, nextWardrobeId: 2 });
/** As it was saved before dividers that stop short parted the doors. */
const savedBefore = (s: EditorDesign) => { const doc = structuredClone(saved(s)); for (const w of doc.wardrobes) delete w.dividersPartDoors; return doc; };
const opened = (doc: ReturnType<typeof saved>): EditorDesign => projectToScene(doc)!.wardrobes[0]!.state;
const seen = (s: EditorDesign) => cabinetDoorLeaves(PLATFORM_STUDIO, s, widths(s)).map(l => ({ at: [r(l.x0), r(l.x1), r(l.y0), r(l.y1)], hinge: l.hinge, of: l.of, style: l.style, handle: l.handle }));

test('doors saved over a drawer and the divider on it open as they were hung, and saving them again changes nothing', () => {
  for (const fronts of [undefined, { openByDefault: true, leaves: { '0.0': { leaves: 2, style: 'shaker' as const } } }]) {
    const s = place(wardrobe(110, [drawer], { doors: 'hinged', ...(fronts ? { fronts } : {}) }), upright(45, 25));
    const doc = parseProject(savedBefore(s)), now = opened(doc);
    assert.deepEqual(seen(now).map(l => l.at), [[.1, 54.9, 8.2, 'top'], [55.1, 109.9, 8.2, 'top']]);
    assert.deepEqual(seen(now).map(l => l.style), fronts ? ['shaker', 'shaker'] : [undefined, undefined]);
    assert.deepEqual(parseProject(structuredClone(doc)), doc);
    assert.deepEqual(seen(opened(parseProject(saved(now)))), seen(now));
  }
});

test('a wardrobe whose doors were put on after a divider parted them opens with those doors', () => {
  const s = closed(place(wardrobe(150, [drawer]), upright(45, 25)));
  assert.deepEqual(seen(opened(parseProject(saved(s)))), seen(s));
  assert.equal(saved(s).wardrobes[0]!.dividersPartDoors, true);
  assert.equal(saved(wardrobe(110, [drawer], { doors: 'hinged' })).wardrobes[0]!.dividersPartDoors, undefined, 'said only where it matters');
});

test('a divider put on the drawer behind a pair of doors leaves the doors as they are', () => {
  const s = wardrobe(110, [drawer], { doors: 'hinged' }), before = seen(s);
  commandsOf(s, { space: { i: 0, x: 50, y: 120 } }).addSpaceDivider();
  assert.equal(s.dividers.length, 1);
  assert.deepEqual(seen(s), before);
});
