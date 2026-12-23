import type { LeafSettings } from '../../src/design/domain/wardrobe/front-settings';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { edgeEdit } from '../../src/furniture/application/commands/item-edge-resize';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { cabinetDoors, doorSpaces, type CabinetDoor } from '../../src/furniture/domain/wardrobe/door-layout';
import { doorTop } from '../../src/furniture/domain/wardrobe/door-leaf';
import { doorOffers, putDoors } from '../../src/doors/domain/door-offers';
import { leafKey } from '../../src/furniture/domain/wardrobe/front-styles';
import { HINGE_LEAST_EDGE } from '../../src/furniture/domain/wardrobe/hinge-rules';
import { worked } from '../helpers/worked';
import { type ChosenInside } from '../../src/editing/application/projects/editor-scene';
import { nothingChosen } from '../../src/editing/application/projects/editor-scene';

/**
 * Doors stay as they were hung through every edit that is not about doors (the owner, 2026-12-22): each way a piece's inside
 * is parted, against each edit a person makes to its size, its top and what is in it. A door is saved by the spaces it
 * covers, so an edit that parts them anew is where one could be cut, joined or lost (fronts-kept.ts).
 */
const widths = (s: EditorDesign): number[] => createWardrobeGeometry(PLATFORM_STUDIO, () => s).widths();
/** The commands inside a piece, with what is chosen in it. */
const inside = (s: EditorDesign, chosen: Partial<ChosenInside> = {}) => createDesignCommands(PLATFORM_STUDIO, worked(() => s, chosen), {}, { fittings: undefined, items: PLATFORM_STUDIO, limits: PLATFORM_STUDIO.limits });
const piece = (s: EditorDesign) => createSceneCommands(() => ({ wardrobes: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, state: s, chosen: nothingChosen() }], activeWardrobe: 1, nextWardrobeId: 2 }) as never, { studioCtx: PLATFORM_STUDIO });
/** The commands with the open room at that point chosen. */
const at = (s: EditorDesign, x: number, y: number, i = 0) => inside(s, { bay: i, space: { i, x, y } });
const divider = (s: EditorDesign, x: number, y = 150) => { at(s, x, y).addSpaceDivider(); return s; };
const shelf = (s: EditorDesign, x: number, y: number, i = 0) => { at(s, x, y, i).addShelfBoard(); return s; };
const wardrobe = (w: number, more: Partial<EditorDesign> = {}): EditorDesign => ({ ...createEditorState(PLATFORM_STUDIO), w, h: 230, d: 60, n: 1, doors: 'none', secs: [[], [], [], [], [], []], dividers: [], ...more });
const onDrawer = (w: number) => wardrobe(w, { secs: [[{ k: 'drawer', h: 25 }], [], [], [], [], []] });
function closed(s: EditorDesign): EditorDesign {
  const made = putDoors(PLATFORM_STUDIO, s, widths(s));
  assert.ok(!('reason' in made), 'reason' in made ? made.reason : '');
  return Object.assign(s, { fronts: made.fronts, doors: made.doors });
}
const low = (s: EditorDesign, x: number, to: number) => {
  s.dividers.push(createWardrobeGeometry(PLATFORM_STUDIO, () => s).clampDivider({ i: 0, orientation: 'vertical', x, y0: 0, y1: to, want: to }) as EditorDesign['dividers'][number]);
  return s;
};

const PIECES: Record<string, () => EditorDesign> = {
  'a pair, a shelf put in behind it': () => shelf(closed(wardrobe(100)), 50, 100),
  'a pair, a divider put in behind it': () => divider(closed(wardrobe(100)), 50),
  'a divider to the top': () => closed(divider(wardrobe(150), 75)),
  'a divider on a drawer': () => closed(divider(onDrawer(150), 75)),
  'a narrow one with a divider on a drawer': () => closed(divider(onDrawer(110), 55)),
  'a divider under a shelf': () => closed(divider(shelf(wardrobe(150), 75, 150), 75, 60)),
  'a divider that stops short': () => closed(low(wardrobe(150), 75, 200)),
  'a low divider, the doors on the sides': () => closed(low(wardrobe(110), 55, 120)),
  'three bays, a shelf in the middle one': () => shelf(closed(wardrobe(180, { n: 3 })), 30, 100, 1),
};
const size = (key: 'w' | 'h' | 'd', by: number) => (s: EditorDesign) => { piece(s).setCabinetSize(key, s[key] + by); };
const slope = (left: number, right: number) => (s: EditorDesign) => { piece(s).setShape({ template: 'sloped', top: [{ x: 0, y: left }, { x: s.w, y: right }] } as never); };
const EDITS: Record<string, (s: EditorDesign) => void> = {
  'much taller': size('h', 20), 'a little taller': size('h', 6), 'a little lower': size('h', -10), 'lower': size('h', -30), 'much lower': size('h', -60),
  'wider': size('w', 8), 'narrower': size('w', -15), 'deeper': size('d', 5), 'a slope to the left': slope(180, 230), 'a slope to the right': slope(230, 180),
  'a shelf': s => { shelf(s, 20, 60); }, 'a drawer': s => { at(s, 20, 60).addMod('drawer'); }, 'a rail': s => { at(s, 20, 120).addMod('short'); },
  'its first fitting taken out': s => { inside(s).deleteItem(0, 0); },
  'its first board moved': s => { const d = s.dividers[0]!; inside(s).moveDividerTo(0, (d.orientation === 'vertical' ? d.x! : d.y!) + 4); },
};
const hung = (s: EditorDesign) => cabinetDoors(PLATFORM_STUDIO, s, widths(s)).filter(d => d.of > 0);
const story = (s: EditorDesign) => hung(s).map(d => `${d.of}@${Math.round(d.x0)}-${Math.round(d.x1)},${Math.round(d.y0)}-${Math.round(Math.min(d.y1, s.h))}`).join(' ');

for (const [name, build] of Object.entries(PIECES)) test(`${name}: its doors stay through every edit that is not about doors`, () => {
  const start = build(), before = hung(start);
  assert.ok(before.length);
  for (const [edit, make] of Object.entries(EDITS)) {
    const s = structuredClone(start);
    make(s);
    const now = hung(s), said = `${edit}: ${story(start)} became ${story(s)}`;
    assert.deepEqual(now.map(d => d.of), before.map(d => d.of), said);
    // What reached the top reaches it still.
    assert.deepEqual(now.map(d => Number.isFinite(d.y1)), before.map(d => Number.isFinite(d.y1)), said);
  }
});


/**
 * The same over pieces nobody thought of: boards and fittings put in at random, doors hung on some of the spaces the panel
 * offers, one random edit. Read on a grid over the front: ground that was closed stays closed, ground left open stays
 * open, and a door is still the one that was there (each carries a mark in its settings). `DOOR_CASES=20000` walks more,
 * `DOOR_FROM=5990 DOOR_CASES=1` one again.
 */
const CASES = Number(process.env.DOOR_CASES ?? 300), FROM = Number(process.env.DOOR_FROM ?? 1);
let seed = 1;
const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const one = <T,>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
const rulesOf = (s: EditorDesign) => createWardrobeGeometry(PLATFORM_STUDIO, () => s);
const anywhere = (s: EditorDesign) => { const i = Math.floor(random() * s.n); return at(s, random() * widths(s)[i]!, random() * 215, i); };
const someFitting = (s: EditorDesign) => { const i = Math.floor(random() * s.n), j = Math.floor(random() * s.secs[i]!.length); return s.secs[i]![j] ? [i, j] as const : undefined; };
const someBoard = (s: EditorDesign) => s.dividers.length ? Math.floor(random() * s.dividers.length) : undefined;
const PUT_IN: Record<string, (s: EditorDesign) => void> = {
  'a shelf': s => { anywhere(s).addShelfBoard(); }, 'a divider': s => { anywhere(s).addSpaceDivider(); },
  'a drawer': s => { anywhere(s).addMod('drawer'); }, 'a rail': s => { anywhere(s).addMod('short'); },
};
const edge = (sides: readonly ('top' | 'bottom' | 'left' | 'right')[]) => (s: EditorDesign) => {
  const f = someFitting(s), edit = f && edgeEdit(rulesOf(s) as never, s.secs[f[0]]!, f[0], f[1], one(sides), (random() - .5) * 60);
  if (edit) inside(s).applyItemEdgeSize(edit.session, edit.target);
};
const RANDOM_EDITS: Record<string, (s: EditorDesign) => void> = {
  ...PUT_IN,
  'a board taken out': s => { const k = someBoard(s); if (k !== undefined) inside(s, { divider: k, bay: s.dividers[k]!.i }).removeDivider(); },
  'a board moved': s => { const k = someBoard(s), d = k === undefined ? undefined : s.dividers[k]!; if (d) inside(s).moveDividerTo(k!, (d.orientation === 'vertical' ? d.x! : d.y!) + (random() - .5) * 60); },
  'a fitting taken out': s => { const f = someFitting(s); if (f) inside(s).deleteItem(...f); },
  'a fitting moved': s => { const f = someFitting(s); if (f) inside(s).setItemClearance(...f, 'bottom', random() * 100); },
  'a fitting made higher or lower': edge(['top', 'bottom']), 'a fitting made wider or narrower': edge(['left', 'right']),
  'the piece made higher or lower': s => { piece(s).setCabinetSize('h', 180 + random() * 90); }, 'the piece made wider or narrower': s => { piece(s).setCabinetSize('w', s.w * (.75 + random() * .5)); },
  'a bay made wider or narrower': s => { inside(s).setWidth(0, widths(s)[0]! * (.7 + random() * .6)); },
  'a sloped top': s => { slope(60 + random() * 170, 60 + random() * 170)(s); },
  'a step in the top': s => {
    const x = s.w * (.3 + random() * .4), y = 30 + random() * 170, [left, right] = random() < .5 ? [y, s.h] : [s.h, y];
    piece(s).setShape({ template: 'custom', top: [{ x: 0, y: left }, { x, y: left }, { x, y: right }, { x: s.w, y: right }] } as never);
  },
};
type Marked = LeafSettings & { mark?: string };
const mark = (s: EditorDesign, d: Pick<CabinetDoor, 'bay' | 'row'>) => (s.fronts?.leaves?.[leafKey(d.bay, d.row)] as Marked | undefined)?.mark;
/** A random piece with some of its spaces closed, or nothing where none could be. */
function randomPiece(): EditorDesign | undefined {
  const s = wardrobe(60 + Math.round(random() * 180));
  if (s.w > 120 && random() < .4) s.n = 2;
  for (let k = 0; k < 4; k++) one(Object.values(PUT_IN))(s);
  const keys = doorOffers(PLATFORM_STUDIO, s, widths(s)).offers.filter(() => random() < .7).map(o => o.key), made = keys.length ? putDoors(PLATFORM_STUDIO, s, widths(s), keys) : undefined;
  if (!made || 'reason' in made) return undefined;
  Object.assign(s, { doors: made.doors, fronts: structuredClone(made.fronts) });
  for (let k = 0; k < 2; k++) if (random() < .5) one(Object.values(PUT_IN))(s);
  const leaves = s.fronts!.leaves as Record<string, Marked>;
  for (const d of cabinetDoors(PLATFORM_STUDIO, s, widths(s))) { const key = leafKey(d.bay, d.row); leaves[key] = { ...leaves[key], mark: key }; }
  return s;
}
/** Every point of the front, a bay's by how far it stands from the bay's left: the door over it, and the space. */
function front(s: EditorDesign) {
  const doors = cabinetDoors(PLATFORM_STUDIO, s, widths(s)), spaces = doorSpaces(PLATFORM_STUDIO, s, widths(s)), from = [1.8];
  for (const w of widths(s)) from.push(from.at(-1)! + w + 1.8);
  return { spaces, at: (bay: number, x: number, y: number) => {
    const over = (o: { x0: number; x1: number; y0: number; y1: number }) => from[bay]! + x > o.x0 && from[bay]! + x < o.x1 && y > o.y0 && y < o.y1;
    return { door: doors.find(over), space: spaces.find(over) };
  } };
}
/** What an edit did to the doors that nobody asked for. */
function disturbed(was: EditorDesign, s: EditorDesign): string[] {
  const before = front(was), after = front(s), out: string[] = [], step = 3.1;
  for (const o of after.spaces) if (o.y1 - o.y0 < 1) out.push(`space ${o.bay}.${o.row} has no height`);
  const ground = new Map<object, { was: CabinetDoor; now: CabinetDoor; y: number }[]>();
  for (let bay = 0; bay < s.n; bay++) for (let x = 1.3; x < Math.min(widths(was)[bay]!, widths(s)[bay]!) - 1; x += step) for (let y = 11; y < Math.min(was.h, s.h) - 8; y += step) {
    const a = before.at(bay, x, y), b = after.at(bay, x, y);
    if (!a.door || !b.door || !b.space || y > Math.max(...doorTop(PLATFORM_STUDIO, s, b.space.x0, b.space.x1).map(p => p.y)) - 3) continue;
    ground.set(b.space, [...ground.get(b.space) ?? [], { was: a.door, now: b.door, y }]);
  }
  for (const points of ground.values()) {
    const now = points[0]!.now, closed = points.filter(p => p.was.of > 0), share = closed.length / points.length, name = leafKey(now.bay, now.row);
    if (points.length < 6) continue;
    if (share === 1 && !now.of) out.push(`${name} lost its door`);
    if (share === 0 && now.of) out.push(`${name} got a door`);
    // A board gone between a closed space and an open one leaves one space: its door closes it, where enough of the door is left.
    if (share > 0 && share < 1 && now.of && Math.max(...closed.map(p => p.y)) - Math.min(...closed.map(p => p.y)) < HINGE_LEAST_EDGE - 3 * step) out.push(`${name} closed by what was left of a door`);
    const marks = [...ground.values()].filter(q => q[0]!.now === now).flatMap(q => q.filter(p => p.was.of > 0).map(p => mark(was, p.was)));
    if (now.of && share > .5 && !marks.includes(mark(s, now))) out.push(`${name} is not the door that was there`);
  }
  return out;
}

test('doors stay as they are hung through a random edit of a random piece', () => {
  const tried = new Set<string>(), wrong: string[] = [];
  for (let n = FROM; n < FROM + CASES; n++) {
    seed = n;
    for (let k = 0; k < 5; k++) random();
    const was = randomPiece();
    if (!was) continue;
    const s = structuredClone(was), name = one(Object.keys(RANDOM_EDITS)), what = (q: EditorDesign) => JSON.stringify([q.w, q.h, q.wt, q.shape, q.secs, q.dividers]);
    RANDOM_EDITS[name]!(s);
    if (what(was) === what(s)) continue;
    tried.add(name);
    const found = disturbed(was, s);
    if (found.length) wrong.push(`case ${n}, ${name}: ${found.join(', ')} | ${story(was)} | ${story(s)}`);
  }
  assert.deepEqual(wrong, []);
  if (CASES > 200) assert.deepEqual(Object.keys(RANDOM_EDITS).filter(e => !tried.has(e)), [], 'every edit was made');
});
