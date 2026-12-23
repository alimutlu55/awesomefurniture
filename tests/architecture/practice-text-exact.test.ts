import type { PlacedPiece } from '../../src/furniture/domain/placed-piece';
import assert from 'node:assert/strict';
import test from 'node:test';
import type { MountedBoard } from '../../src/furniture/domain/boards/cabinet-boards';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { pieceSolids, type PieceSolid } from '../../src/build/domain/fit/piece-solids';
import { makePlacedPiece } from '../../src/build/domain/make-parts';
import { type Extent, type PieceReading, readPiece } from '../../src/checks/domain/practice/read-piece';
import { kitchenFrontOpening } from '../../src/design/domain/wardrobe/fittings';
import { fittingFrontType, FRONT_TYPES } from '../../src/furniture/domain/wardrobe/front-types';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { constructionCases } from './construction-cases';
import { PRACTICE_DESIGNS, practiceDesign, type PracticeDesign } from '../helpers/practice-designs';
import { PLATFORM_STUDIO as S } from '../helpers/platform-catalog';

/**
 * What an agent reads of a piece against the piece Make builds: every board, front and fitting that is built is in the
 * text to a tenth of a millimetre, and the text says nothing that is not built. (An agent sees only what this text says.)
 */
type Box = { what: string; x0: number; x1: number; y0: number; y1: number };
const MM = .005;
const same = (a: Box, b: Box) => a.what === b.what && (['x0', 'x1', 'y0', 'y1'] as const).every(k => Math.abs(a[k] - b[k]) <= MM + 1e-6);
const missing = (from: readonly Box[], of: readonly Box[]) => from.filter(a => !of.some(b => same(a, b)));

async function pieces(name: PracticeDesign) {
  const { input } = await practiceDesign(name), all = placePieces(S, input);
  return input.pieces.map(p => { const placed = all.find(q => q.id === p.id)!; return { placed, all, read: readPiece(S, placed, all, input.studio) }; });
}
const read = async (name: PracticeDesign, piece: number) => (await pieces(name))[piece - 1]!.read;

/** The boards inside and the fronts of the piece as Make builds it, heights off the room's floor. */
function built(placed: PlacedPiece, all: readonly PlacedPiece[]): { boxes: Box[]; solids: PieceSolid[] } {
  const made = makePlacedPiece(S, placed, all), solids = made ? pieceSolids(S, made) : [], y = placed.y;
  const at = (what: string, b: { x0: number; x1: number; y0: number; y1: number }): Box => ({ what, x0: b.x0, x1: b.x1, y0: b.y0 + y, y1: b.y1 + y });
  const boxes = ((made?.boards ?? []) as readonly MountedBoard[]).flatMap(b => b.stock === 'front' || b.stock === 'door' ? [at('front', b)] : b.role === 'shelf' || b.role === 'partition' ? [at(b.role, b)] : []);
  return { boxes, solids };
}
const box = (what: string, { across, up }: Extent): Box => ({ what, x0: across[0], x1: across[1], y0: up[0], y1: up[1] });
const said = (r: PieceReading): Box[] => [
  ...r.fronts.filter(f => !f.own).map(f => box('front', f)),
  ...r.boards.map(b => box(b.kind, b)),
];

for (const name of PRACTICE_DESIGNS) test(`${name}: every board and front built is in the text, and nothing else is`, async () => {
  for (const { placed, all, read } of await pieces(name)) {
    const { boxes } = built(placed, all), text = said(read);
    assert.deepEqual(missing(boxes, text), [], `${placed.mark} ${placed.name}: built, not in the text`);
    assert.deepEqual(missing(text, boxes), [], `${placed.mark} ${placed.name}: in the text, not built`);
  }
});

test('one of each kind of construction, every kitchen unit and every shape of piece: the text is what is built', () => {
  const wrong: string[] = [];
  for (const [name, design] of constructionCases) {
    const all = placePieces(S, { pieces: [{ id: 1, name, x: 0, y: 0, z: 0, angle: 0, design }] }), placed = all.find(p => p.id === 1)!;
    const { boxes } = built(placed, all), text = said(readPiece(S, placed, all));
    if (missing(boxes, text).length || missing(text, boxes).length) wrong.push(`${name}: ${JSON.stringify({ unsaid: missing(boxes, text).slice(0, 3), unbuilt: missing(text, boxes).slice(0, 3) })}`);
  }
  assert.deepEqual(wrong, []);
});

/** What the text says of each front and board against what is there: every one has a name, no two the same one, a fitting's
 * stand where the fitting does and open as it does, and what a door closes or hides is behind it. */
function misnamed({ design }: PlacedPiece, r: PieceReading): string[] {
  const wrong: string[] = [], seen = new Set<string>(), over = (a: Extent, b: Extent) => (['across', 'up'] as const).every(k => a[k][0] < b[k][1] && a[k][1] > b[k][0]);
  const inside = (a: Extent, b: Extent) => (['across', 'up'] as const).every(k => a[k][0] >= b[k][0] - .5 && a[k][1] <= b[k][1] + .5);
  for (const f of r.fronts) {
    const name = f.door ?? (f.leaf ? `leaf ${f.leaf}${f.panel ? ` panel ${f.panel}` : ''}` : f.fitting ? `fitting ${f.bay}.${f.fitting}` : f.name ?? '') + (f.covered ? ' covered' : ''), says = `${name || 'a front'} ${JSON.stringify(f)}`;
    if (!name && !f.strip) wrong.push(`no name: ${says}`);
    if (name && !f.name && seen.has(name)) wrong.push(`the name of two: ${says}`);
    seen.add(name);
    const fitted = f.fitting ? r.inside.find(q => q.bay === f.bay && q.fitting === f.fitting) : undefined;
    if (f.fitting && !(fitted && over(f, fitted))) wrong.push(`not where its fitting is: ${says}`);
    if (fitted && !f.door && !f.covered && f.opens !== (f.own ? kitchenFrontOpening(fitted.what) : FRONT_TYPES[fittingFrontType(fitted.what)!].opens)) wrong.push(`does not open as a ${fitted.what} does: ${says}`);
    if (f.hinges && f.opens !== 'side') wrong.push(`hinges on what does not swing: ${says}`);
    const door = f.behind && r.fronts.filter(q => q.door?.startsWith(f.behind!));
    if (f.behind && !(door && door.length && inside(f, { across: [door[0]!.across[0], door.at(-1)!.across[1]], up: door[0]!.up }))) wrong.push(`not behind that door: ${says}`);
    if (!f.behind && f.fitting && !f.door && !design.fronts?.sliding && r.fronts.some(q => q !== f && q.door && !q.fitting && inside(f, q))) wrong.push(`a door stands over it, unsaid: ${says}`);
  }
  for (const b of r.boards) {
    if (!b.board && !b.fitting && !b.between && !b.name) wrong.push(`a board of nothing: ${JSON.stringify(b)}`);
    const fitted = b.fitting ? r.inside.find(q => q.bay === b.bay && q.fitting === b.fitting) : undefined;
    if (b.fitting && !(fitted && b.across[0] >= fitted.across[0] - 2.5 && b.across[1] <= fitted.across[1] + 2.5)) wrong.push(`not its fitting's: ${JSON.stringify(b)}`);
  }
  return wrong;
}
test('every front and board is called what an action calls it, and what is said of it is so: every construction, with doors, drawers behind them and sliding doors', () => {
  const drawers = (doors: 'none' | 'hinged', fronts: object = {}) => ({ ...createInitialDesign(), doors, fronts, n: 2, wt: [1, 1], dividers: [], secs: [[{ k: 'drawer', h: 22 }, { k: 'drawer', h: 22 }, { k: 'short', h: 100 }], [{ k: 'long', h: 150 }], [], [], [], []] }) as unknown as EditorDesign;
  const cases: [string, EditorDesign][] = [...constructionCases, ['drawers on show', drawers('none')], ['drawers behind doors', drawers('hinged')],
    ['drawers behind sliding doors', drawers('hinged', { sliding: { leaves: 2, tracks: 2, build: 'aluminium' } })]];
  const wrong = cases.flatMap(([name, design]) => {
    const all = placePieces(S, { pieces: [{ id: 1, name, x: 0, y: 0, z: 0, angle: 0, design }] }), placed = all.find(p => p.id === 1)!;
    return misnamed(placed, readPiece(S, placed, all)).map(w => `${name}: ${w}`);
  });
  assert.deepEqual(wrong, []);
});
for (const name of PRACTICE_DESIGNS) test(`${name}: every part is called what an action calls it`, async () => {
  assert.deepEqual((await pieces(name)).flatMap(({ placed, read }) => misnamed(placed, read).map(w => `${placed.mark}: ${w}`)), []);
});

for (const name of PRACTICE_DESIGNS) test(`${name}: every fitting is in the text where its parts are`, async () => {
  for (const { placed, all, read } of await pieces(name)) {
    assert.equal(read.inside.length, placed.design.secs.reduce((n, bay) => n + bay.length, 0));
    for (const s of built(placed, all).solids) {
      const at = s.item?.match(/^(\d+)\.(\d+)$/);
      if (!at) continue;
      const f = read.inside.find(q => q.bay === Number(at[1]) + 1 && q.fitting === Number(at[2]) + 1)!, mid = (s.y0 + s.y1) / 2 + placed.y;
      assert.ok(f && s.x0 >= f.across[0] - MM && s.x1 <= f.across[1] + MM && mid >= f.up[0] - MM && mid <= f.up[1] + MM, `${placed.mark} ${s.name} is not where the text puts ${f?.what}`);
    }
  }
});

test('the hood of the good kitchen hangs at 160 cm', async () => {
  const hood = await read('good-u-kitchen', 20);
  assert.deepEqual([hood.kind, hood.against, hood.from, hood.to, hood.bottom, hood.top], ['kitchen:hood', 2, 140, 200, 160, 246]);
});
test('its fridge has two doors, hinged left', async () => {
  const fridge = await read('good-u-kitchen', 14);
  assert.deepEqual(fridge.fronts.map(f => [...f.up, f.opens, f.hinges]), [[8.15, 84.01, 'side', 'left'], [84.31, 245.85, 'side', 'left']]);
});
test('its corner unit says what the other row hides and where the strip is', async () => {
  const corner = await read('good-u-kitchen', 5);
  assert.deepEqual([corner.hidden, corner.fronts.filter(f => f.strip).map(f => f.across)], [[[0, 58]], [[58, 63]]]);
});
test('a cabinet says its open rooms: one tall one under the sink, four in a wall cabinet of three shelves', async () => {
  assert.deepEqual((await read('good-u-kitchen', 2)).open, [{ bay: 1, across: [1.8, 58.2], up: [9.8, 84.2], height: 74.4 }]);
  assert.deepEqual((await read('good-u-kitchen', 21)).open.map(o => o.height), [28.1, 23.2, 22.2, 21.5]);
});
test('a loose shelf is named by the number and height an action takes', async () => {
  assert.deepEqual((await read('good-u-kitchen', 10)).boards, [{ kind: 'shelf', board: 1, bay: 1, at: 37, held: 'pins', across: [2.3, 73.7], up: [45.9, 47.7] }]);
});
