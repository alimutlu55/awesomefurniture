import { sketchInterior } from './sketch/sketch-layout';
import type { FieldProblem } from '../../catalogue/domain/construction/field-descriptors';
import { weakBays } from './strength/thicker-shelves';
import { baysPastAnyTop } from './strength/thicker-top';
import { shareMillimetres, toMm } from '../../basics/domain/geometry/millimetres';
import { shelfStocks, withShelfThickness } from './boards/bay-shelves';
import { shelfThicknessMm } from '../../catalogue/domain/make/board-values';
import type { BoardDecorSKU } from '../../catalogue/domain/materials/decor-types';
import { isSplit, mm, SKETCH_BOARD, type SketchCell, type SketchNode } from '../../design/domain/sketch/sketch';
import { SKETCH_MAX_BAYS } from './sketch/sketch-rules';
import { wardrobePanelThickness } from './wardrobe/carcass';
import { DOOR_LIMITS } from './wardrobe/door-leaf';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { fitting } from '../../design/domain/wardrobe/fittings';
import { frontRailNeeds, railFacesFront } from './wardrobe/interior-values';

import type { StudioContext } from '../../catalogue/domain/studio-context';
/**
 * A preset's layout made strong enough for what it keeps (`keeps`, cabinet-preset.ts), and for what stands or sits on its
 * top (`onTop`) under the thickest top it may have, at the width the piece is made: a
 * bookcase 80 cm wide has an upright in its middle, one 60 cm wide a thicker shelf, one 40 cm wide neither. One rule from
 * the width and the load, for the platform's presets and a business's own; judged by the check itself, on the piece built
 * (engine/physics/thicker-shelves.ts `weakBays`), so a new piece is never over the limit Design check holds it to.
 */

/** A layout on the piece it is laid out in, and the piece built from the two. */
interface Laid { readonly layout: SketchNode; readonly base: EditorDesign }
interface Built { readonly design: EditorDesign; readonly problems: FieldProblem[] }

/** What stands side by side between a layout's full-height uprights, left to right, each with its clear width. */
interface Column { readonly node: SketchNode; readonly width: number }
function columnsOf(node: SketchNode, x0: number, x1: number): Column[] {
  return isSplit(node) && node.axis === 'v'
    ? [...columnsOf(node.a, x0, mm(node.at - SKETCH_BOARD / 2)), ...columnsOf(node.b, mm(node.at + SKETCH_BOARD / 2), x1)] : [{ node, width: mm(x1 - x0) }];
}

/** Whether a column may stand twice side by side: nothing in it is placed across it, no upright of its own, no door over
 * its neighbours too. */
const repeats = (node: SketchNode): boolean => isSplit(node) ? node.axis === 'h' && repeats(node.a) && repeats(node.b)
  : !node.shared && !node.boards?.length && !(node.items ?? []).some(it => it.x !== undefined || it.w !== undefined);

/** Where bay `i` of the `of` a column became stands in it: what closes it hinges on the side of the column it is at, as
 * the leaves of the pair it was do. */
const hingeAt = (i: number, of: number): SketchCell['hinge'] => i < of / 2 ? 'left' : 'right';

/** How wide the front over a bay `width` clear is at most: it reaches over the board at each side. */
const frontOver = (width: number) => mm(width + 2 * SKETCH_BOARD);
/** Whether what closes in a bay `width` clear can: a pair at most. */
const closes = (node: SketchNode, width: number): boolean => isSplit(node) ? closes(node.a, width) && closes(node.b, width)
  : node.front === 'open' || frontOver(width) <= 2 * DOOR_LIMITS.width;

/** One of the `of` bays a column became, `width` clear: a space that closes keeps a door, one leaf where a leaf may be that
 * wide (DOOR_LIMITS), else a pair. */
function bayOf(node: SketchNode, i: number, of: number, width: number): SketchNode {
  if (isSplit(node)) return { ...node, a: bayOf(node.a, i, of, width), b: bayOf(node.b, i, of, width) };
  const wide = frontOver(width) > DOOR_LIMITS.width;
  if (node.front === 'open' || of === 1 && !(node.front === 'door' && wide)) return node;
  const { hinge: _hinge, ...cell } = node;
  return wide ? { ...cell, front: 'pair' } : { ...cell, front: 'door', hinge: hingeAt(i, of) };
}

/** A layout whose shelves are `by` centimetres thicker: a board across grows up from its underside, so what stands under it
 * keeps its room. */
const raised = (node: SketchNode, by: number): SketchNode => !isSplit(node) ? node
  : { ...node, at: node.axis === 'h' && node.thicknessMm === undefined ? Math.round((node.at + by / 2) * 100) / 100 : node.at, a: raised(node.a, by), b: raised(node.b, by) };

/** The bays each column becomes, in whole millimetres: column `c` as `counts[c]` equal ones. */
const baysOf = (columns: readonly Column[], counts: readonly number[]) => columns.map(({ node, width }, c) =>
  shareMillimetres(toMm(width - (counts[c]! - 1) * SKETCH_BOARD), Array<number>(counts[c]!).fill(1)).map((w, i, all) => ({ node: bayOf(node, i, all.length, w / 10), width: w / 10 })));

/** Bays side by side, a full-height upright between each two. */
function sideBySide(bays: readonly Column[]): SketchNode {
  const from = (k: number, x: number): SketchNode => {
    const { node, width } = bays[k]!;
    return k === bays.length - 1 ? node : { axis: 'v', at: mm(x + width + SKETCH_BOARD / 2), a: node, b: from(k + 1, mm(x + width + SKETCH_BOARD)) };
  };
  return from(0, 0);
}

/** The clear width what stands in a column needs at least: a rail that faces the front in this piece needs a hanger's. */
const leastWidth = (studioCtx: StudioContext, design: EditorDesign, node: SketchNode): number => isSplit(node)
  ? Math.max(leastWidth(studioCtx, design, node.a), leastWidth(studioCtx, design, node.b))
  : Math.max(0, ...(node.items ?? []).map(it => railFacesFront(studioCtx, design, it.k) ? frontRailNeeds().width : fitting(it.k)?.fits.minWidth ?? 0));

/** Every door a pair instead: what closes over a space too wide for one leaf. */
function paired(node: SketchNode): SketchNode {
  if (isSplit(node)) return { ...node, a: paired(node.a), b: paired(node.b) };
  const { hinge: _hinge, ...cell } = node;
  return node.front === 'door' ? { ...cell, front: 'pair' } : node;
}

/** A preset's row of alike bays (`row`, cabinet-preset.ts) across `base`: its first one as many times as stands side by
 * side, each as wide as what is in it needs, with a door each or (`doors`) a pair each. None where not even one stands. */
export function rowAcross(studioCtx: StudioContext, layout: SketchNode, base: EditorDesign, doors: 'one' | 'pair'): SketchNode | undefined {
  const { W } = sketchInterior(base), first = columnsOf(layout, 0, W)[0]!.node, node = doors === 'pair' ? paired(first) : first;
  const board = wardrobePanelThickness(studioCtx, base), clear = sketchInterior(base, board).W;
  const count = Math.min(SKETCH_MAX_BAYS, Math.floor((clear + board) / (leastWidth(studioCtx, base, node) + board) + 1e-9));
  return count < 1 ? undefined : sideBySide(shareMillimetres(toMm(W - (count - 1) * SKETCH_BOARD), Array<number>(count).fill(1)).map(w => ({ node, width: w / 10 })));
}

/**
 * `layout` on `base` with what its shelves need, as `build` builds it: for each column the fewest bays, then the thinnest
 * board, that hold what stands on them (a thicker board changes nothing of the layout, and an upright is lighter to look
 * at than a board thicker still). Columns alike stay alike, and the piece's shelves are one thickness. Built as it is
 * where it holds already, or where what would hold it does not fit. `row`: as many bays as go in it already (rowAcross),
 * so only a thicker board. `heightOf`: how high the piece as built is over the floor.
 */
export function strongPiece(studioCtx: StudioContext, laid: Laid, materials: readonly BoardDecorSKU[], build: (laid: Laid) => Built, heightOf: (design: EditorDesign) => number, row = false): Laid & Built {
  const plain = { ...laid, ...build(laid) };
  if (!plain.problems.length && !weakBays(studioCtx, plain.design).size && !baysPastAnyTop(studioCtx, plain.design, heightOf(plain.design)).size) return plain;
  const { layout, base } = laid, own = shelfThicknessMm(studioCtx, base);
  const columns = columnsOf(layout, 0, sketchInterior(base).W), kinds = columns.map(c => JSON.stringify(c.node));
  const boards = [base, ...shelfStocks(studioCtx, base, materials).filter(t => t > own).flatMap(t => withShelfThickness(studioCtx, base, t, materials) ?? [])];
  const drawn = (bays: readonly Column[], board: number): Laid => {
    const thicker = shelfThicknessMm(studioCtx, boards[board]!);
    return { layout: raised(sideBySide(bays), (thicker - own) / 10), base: boards[board]! };
  };
  const most = row ? 1 : Math.max(1, Math.floor(SKETCH_MAX_BAYS / columns.length));
  /** Each kind of column's bays and board (its place in `boards`), once found. */
  const found = new Map<string, { readonly bays: number; readonly board: number }>();
  for (let n = 1; n <= most && kinds.some(kind => !found.has(kind)); n++) {
    const counts = columns.map(c => repeats(c.node) ? n : 1), bays = baysOf(columns, counts);
    // What the top needs is the same whatever the shelves under it are cut from: asked once for these bays.
    let tops: ReadonlySet<number> | undefined;
    for (let board = 0; board < boards.length && kinds.some(kind => !found.has(kind)); board++) {
      const built = build(drawn(bays.flat(), board)).design, weak = weakBays(studioCtx, built);
      tops ??= baysPastAnyTop(studioCtx, built, heightOf(built));
      const holds = bays.map((of, c) => of.every((bay, i) => { const at = bays.slice(0, c).flat().length + i; return closes(bay.node, bay.width) && !weak.has(at) && !tops!.has(at); }));
      for (const [c, kind] of kinds.entries()) if (!found.has(kind) && kinds.every((k, j) => k !== kind || holds[j])) found.set(kind, { bays: counts[c]!, board });
    }
  }
  // Wider than anything holds: as many bays as the piece may have, and as thick a shelf where a shelf is what gives.
  const widest = columns.map(c => repeats(c.node) ? most : 1), shelves = () => weakBays(studioCtx, build(drawn(baysOf(columns, widest).flat(), 0)).design).size > 0;
  const board = kinds.every(kind => found.has(kind)) || !shelves() ? 0 : boards.length - 1;
  const best = columns.map((_c, k) => found.get(kinds[k]!) ?? { bays: widest[k]!, board });
  const strong = drawn(baysOf(columns, best.map(b => b.bays)).flat(), Math.max(...best.map(b => b.board)));
  const built = { ...strong, ...build(strong) };
  return built.problems.length ? plain : built;
}
