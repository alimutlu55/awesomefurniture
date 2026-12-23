/**
 * What stands on a shelf in 3D: shoes, handbags and books, folded clothes, storage boxes; and the wire basket that pulls
 * out. What would touch a sloped or stepped top is left out.
 */
import { depthBehindDoors, wireBasketBody } from '../../furniture/domain/fit/fitting-bodies';
import { SET_SLIDES } from '../../catalogue/domain/hardware/pullout-hardware';
import { packStorageBoxes, storageBoxSize } from '../../furniture/domain/planner/storage-boxes';
import { WardrobePlanner } from '../../furniture/domain/planner/wardrobe-planner.js';
import { shelfPossession, type ShelfPossessionEntry, unitsOnShelf } from '../../design/domain/wardrobe/possessions';
import { COL } from '../../kit/presentation/editor-format.js';
import { bookRun } from './book-run';
import { GARMENT_COLOURS, SHOE_COLOURS, shoe, softBox } from './fabric';
import type { FittingPlace, FittingTools } from './fitting-place';
import { type createHandbagRenderer, HANDBAG_COLOURS } from './handbag-renderer';

export interface ShelfTools extends FittingTools {
  /** Draws a handbag; absent: a plain box stands for it. */
  readonly handbag: ReturnType<typeof createHandbagRenderer>['handbag'] | undefined;
}
/** The x of the `j`th of `count` things standing `pitch` apart about `cx`. */
const inRow = (cx: number, count: number, pitch: number, j: number) => cx - (count - 1) * pitch / 2 + j * pitch;

function drawShoes({ group, d, matte }: ShelfTools, { it, cx, sw, shelf, base, clears }: FittingPlace): void {
  const pairs = Math.max(1, WardrobePlanner.geo.shoePairs(sw)), height = Math.min(9, it.h - shelf - 1);
  for (let j = 0; j < pairs; j++) for (const aside of [-5, 5]) {
    const x = inRow(cx, pairs, WardrobePlanner.geo.shoeW(), j) + aside;
    if (!clears(x - 4, x + 4, base + height)) continue;
    const one = shoe(7.6, height, Math.min(27, d - 5), matte(SHOE_COLOURS[j % 6]!), matte('#2b2724'));
    one.position.set(x, base, 1);
    group.add(one);
  }
}

/** A possession that stands upright on the shelf, drawn at the size its registry entry gives. */
function drawPossessions(tools: ShelfTools, { it, cx, sw, base, clears }: FittingPlace, held: ShelfPossessionEntry): void {
  const { unit, pitch } = held.holder, count = unitsOnShelf(held.holder, sw), depth = Math.min(unit.depth, tools.d - 6);
  if (!(it.h >= unit.height + 2)) return;
  for (let j = 0; j < count; j++) {
    const x = inRow(cx, count, pitch, j);
    if (clears(x - unit.width / 2, x + unit.width / 2, base + unit.height)) drawPossession(tools, held, { x, base, depth, index: j });
  }
}
function drawPossession({ group, box, resources, metal, matte, handbag }: ShelfTools, { key, holder: { unit } }: ShelfPossessionEntry,
  { x: at, base, depth, index }: { readonly x: number; readonly base: number; readonly depth: number; readonly index: number }): void {
  if (key === 'handbags' && handbag) {
    handbag(group, at, base, 0, unit.width, unit.height, depth, HANDBAG_COLOURS[index % HANDBAG_COLOURS.length]!);
  } else if (key === 'books') {
    bookRun(unit.width, unit.height, depth, index, (colour, w, h, d, x, y, z) => box(w, h, d, at + x, base + y, z, matte(colour)));
  } else {
    box(unit.width, unit.height, depth, at, base + unit.height / 2, 0, resources.M(COL[(index * 2) % 8]!));
    if (unit.handle) box(unit.width * .45, 1, 1.2, at, base + unit.height + .5, 0, metal);
  }
}

function drawFoldedStacks({ group, d, cloth }: ShelfTools, { it, cx, sw, base, clears }: FittingPlace): void {
  const stacks = WardrobePlanner.geo.foldStacks(sw, false), layers = Math.min(5, Math.floor((it.h - 5) / 4)), width = Math.min(23, sw - 4);
  for (let j = 0; j < stacks; j++) {
    const x = inRow(cx, stacks, WardrobePlanner.geo.foldW(), j);
    for (let q = 0; q < layers; q++) {
      if (!clears(x - width / 2, x + width / 2, base + 3.2 + q * 3.5)) break;
      // Each folded garment a little different in width and set, as a real stack is.
      const lay = ((j * 7 + q * 3) % 5) / 4 - .5, fold = softBox(width - 1 + lay, 3.4, Math.min(30, d - 5), cloth(GARMENT_COLOURS[(j * 2 + q) % GARMENT_COLOURS.length]!), 1.5);
      fold.position.set(x + lay * 1.2, base + 1.7 + q * 3.5, 2 + lay);
      group.add(fold);
    }
  }
}

/** Linen storage boxes: as many as it is set to hold, else as many as go in, each on what is under it. */
function drawStorageBoxes({ getRenderDesign, resources, box, d, cloth }: ShelfTools, { it, cx, sw, y, shelf, clears, riseAt }: FittingPlace): void {
  const size = storageBoxSize(getRenderDesign().profile), count = it.boxes ?? packStorageBoxes(sw, d, 0, size).capacity;
  for (const { x, z } of packStorageBoxes(sw, d, count, size).positions) {
    const at = cx + x, rise = riseAt(sw / 2 + x - size.width / 2, sw / 2 + x + size.width / 2);
    if (size.height > it.h - shelf - rise + .01) continue;
    if (!clears(at - size.width / 2, at + size.width / 2, y + rise + size.height)) continue;
    // A linen storage box with a cut-out handle in its front.
    box(size.width, size.height, size.depth, at, y + rise + size.height / 2, z, cloth('#b7aa91'));
    box(Math.min(9, size.width - 4), 2.4, .3, at, y + rise + size.height * .7, z + size.depth / 2 + .2, resources.M('#4f463b'));
  }
}

/** The basket and its pull travel on their runners; the shelf over it stays. */
function drawWireBasket(tools: ShelfTools, { y, core, base }: FittingPlace): void {
  const { studioCtx, design, resources, box, d, metal, sliding } = tools;
  const depth = depthBehindDoors(studioCtx, { ...design, d }), slide = sliding(SET_SLIDES, depth);
  // As the fit proof checks it (furniture/domain/fit/fitting-bodies.ts): its cage, and the pull on its front edge.
  for (const [n, b] of wireBasketBody({ x0: core.x - core.w / 2, x1: core.x + core.w / 2, y0: base, y1: y + core.h, depth }).entries())
    box(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1 - d) / 2, n ? metal : resources.M('#8d99ae', { wireframe: true }), slide);
}

/** Draws what stands on a shelf: what its kind is for, else what it is said to hold; nothing where that is not drawn. */
export function drawShelfContents(tools: ShelfTools, place: FittingPlace): void {
  const { k, purpose = '' } = place.it, shelf = k === 'shelf', held = shelf ? shelfPossession(purpose) : undefined;
  if (k === 'shoe') drawShoes(tools, place);
  else if (held) drawPossessions(tools, place, held);
  else if (k === 'folded' || (shelf && ['folded', 'pants'].includes(purpose))) drawFoldedStacks(tools, place);
  else if (k === 'seasonal' || ['seasonal', 'linen', 'luggage'].includes(purpose)) drawStorageBoxes(tools, place);
  else if (k === 'basket') drawWireBasket(tools, place);
}
