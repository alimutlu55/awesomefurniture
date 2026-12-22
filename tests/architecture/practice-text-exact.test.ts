import assert from 'node:assert/strict';
import test from 'node:test';
import type { MountedBoard } from '../../src/domain/drawings/cabinet-boards';
import { placePieces, type PlacedPiece } from '../../src/domain/drawings/room-pieces';
import { pieceSolids, type PieceSolid } from '../../src/domain/fit/piece-solids';
import { makePlacedPiece } from '../../src/domain/make/make-parts';
import { type Extent, type PieceReading, readPiece } from '../../src/domain/practice/read-piece';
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
