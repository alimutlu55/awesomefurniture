import type { PlacedPiece } from '../../furniture/domain/placed-piece';
import { hasTrait } from '../../design/domain/wardrobe/fittings';
import { unitDetailViews } from './unit-detail';
import { kitchenUnit, installationKind } from '../../design/domain/kitchen/kitchen-units';
import { kitchenFrontThickness } from '../../furniture/domain/kitchen/installation-parts';
import { DEFAULT_BOARD_MM } from '../../design/domain/make/board-stock';
import { DEFAULT_PLINTH_SETBACK_CM, plinthOf, wardrobePanelThickness, wardrobeShelfThickness } from '../../furniture/domain/wardrobe/carcass';
import { plinthSetbackOf } from '../../furniture/domain/wardrobe/plinth-setback';
import { worktopThickness } from '../../catalogue/domain/materials/configured-materials';
import { type DoorFit, doorFit, doorThickness } from '../../furniture/domain/wardrobe/door-fit';
import { frontOverlay, resolveFronts } from '../../furniture/domain/wardrobe/front-styles';
import {
  backLipOf, DEFAULT_BACK_MM, DEFAULT_FITTING_SETBACK_MM, DEFAULT_PARTITION_SETBACK_MM, fittingSetbackOf, isGroovedBack, partitionSetbackFor,
  partitionSetbackOf, wardrobeBackThickness,
} from '../../furniture/domain/wardrobe/carcass';
import { frontRevealOf } from '../../furniture/domain/wardrobe/front-values';
import { worktopOverhangOf } from '../../furniture/domain/kitchen/worktop-values';
import { isKitchen } from '../../design/domain/furniture/furniture-traits';
import { plinthBoardThickness } from '../../catalogue/domain/make/board-values';
import { type Item, type View, line, note, rect } from '../../basics/domain/drawings/drawing';

import type { StudioContext } from '../../catalogue/domain/studio-context';
/** Centimetres to millimetres, to the half millimetre a detail is drawn to. */
const h = (cm: number) => Math.round(cm * 20) / 2;
const DEFAULT_T = DEFAULT_BOARD_MM / 10;
const cut = (x0: number, y0: number, x1: number, y1: number) => rect(x0, y0, x1, y1, 'cut', 'hatch');
const dims = (x: number, y: number, dir: 'across' | 'up', values: readonly number[], side: 1 | -1, row = 0): Item =>
  ({ kind: 'dims', origin: { x, y }, dir: dir === 'across' ? { x: 1, y: 0 } : { x: 0, y: 1 }, side, clear: 0, row, stops: [...new Set(values)].sort((a, b) => a - b).map(v => v - (dir === 'across' ? x : y)) });

/** D1, seen from above: two kitchen units side by side at their fronts. Each front reaches over its side panel but half
 * the gap (the units' reveal, cm), so the fronts of the two units meet with one gap between them. */
function frontsAtJoint(frontThickness: number, boardThickness: number, reveal: number): Item[] {
  const T = h(boardThickness), ft = h(frontThickness), GAP = h(reveal);
  const reach = 100, depth = 80;
  return [cut(-T, -depth, 0, 0), cut(0, -depth, T, 0), cut(-reach, 0, -GAP / 2, ft), cut(GAP / 2, 0, reach, ft),
    dims(-T, T, 'across', [-T, -GAP / 2, GAP / 2, T], 1), dims(-T, T, 'across', [-T, 0, T], 1, 1), dims(reach, 0, 'up', [0, ft], -1),
    note({ x: -reach / 2, y: -depth / 2 }, 'Side'), note({ x: reach / 2, y: -depth / 2 }, 'Side')];
}

/** D2, a section at the foot of a kitchen floor unit: the base board on the sides above the plinth, the front over it
 * (half the reveal, cm, above the base), and the plinth board set back on its legs. Depth runs left to right to the
 * front. */
function plinthAndBase(thickness: number, plinthHeight: number, frontThickness: number, boardThickness: number,
  plinthSetback: number, baseSetback: number, reveal: number): Item[] {
  const T = h(boardThickness), ft = h(frontThickness), bs = h(baseSetback), GAP = h(reveal);
  const front = 0, base = h(plinthHeight), plinth = front - h(plinthSetback), from = -140, pt = h(thickness);
  return [line({ x: from - 20, y: 0 }, { x: front + 60, y: 0 }, 'cut'),
    cut(from, base, front - bs, base + T), rect(from, 0, front, base + 120, 'thin'),
    cut(front, base + GAP / 2, front + ft, base + 120), cut(plinth - pt, 0, plinth, base), line({ x: plinth - 60, y: 0 }, { x: plinth - 60, y: base }, 'thin'),
    // The plinth's setback from the carcass front below; the base board's own small setback above it.
    dims(plinth - pt, 0, 'across', [plinth, front, front + ft], -1), dims(front - bs, base + T, 'across', [front - bs, front], 1),
    dims(from, 0, 'up', [0, base, base + T], 1),
    note({ x: plinth - 60, y: base / 2 }, 'Leg', 'end')];
}

/** D3, a section at the top front of a kitchen base unit: the worktop on the top board, overhanging the front by the
 * unit's own overhang (half the reveal, cm, under the top). */
function worktopEdge(thickness: number, frontThickness: number, boardThickness: number, reveal: number, overhang: number): Item[] {
  const T = h(boardThickness), ft = h(frontThickness), GAP = h(reveal);
  const front = 0, top = 0, from = -120, wt = h(thickness), over = h(overhang);
  return [cut(from, top - T, front, top), cut(from, top, front + over, top + wt), rect(from, top - 120, front, top, 'thin'),
    cut(front, top - 120, front + ft, top - GAP / 2),
    dims(front, top + wt, 'across', [front, front + ft, front + over], 1), dims(from, top - T, 'up', [top - T, top, top + wt], 1)];
}

/** D4, a wardrobe's front as its overlay hangs it. Left, a section: a shelf stopping short of the carcass front (and of
 * an inset door), the partition a little less, the door in front of the carcass or flush inside it. Right, seen from
 * above at a side: how much of the side board the door covers, and the reveal. */
function shelfAndDoor(thickness: number, fit: DoorFit, boardThickness = DEFAULT_T, shelfThickness = boardThickness,
  fittingSetback = DEFAULT_FITTING_SETBACK_MM / 10, partitionSetback = DEFAULT_PARTITION_SETBACK_MM / 10): Item[] {
  const T = h(boardThickness), ST = h(shelfThickness), ps = h(partitionSetback);
  const front = 0, y = 0, from = -120, dt = h(thickness), door = fit.inset ? -dt : h(fit.standoff - thickness / 2), shelf = front - h(fittingSetback + fit.inside);
  const side = 160, depth = 80, edge = side + h(fit.showing + (fit.inset ? fit.reveal : fit.reveal / 2)), leaf = side + 120;
  return [rect(from, y - 120, front, y + 120, 'thin'), cut(from, y - ST / 2, shelf, y + ST / 2),
    line({ x: front - ps, y: y - 120 }, { x: front - ps, y: y + 120 }, 'hidden'),
    cut(front + door, y - 120, front + door + dt, y + 120),
    dims(shelf, y + 120, 'across', [shelf, front - ps, front, front + door, front + door + dt], 1),
    note({ x: from + 40, y: y + ST }, 'Shelf', 'start'),
    cut(side, -depth, side + T, 0), rect(side + T, -depth, leaf, 0, 'thin'), cut(edge, door, leaf, door + dt),
    dims(side, door + dt, 'across', [side, edge, side + T], 1), note({ x: side + T / 2, y: -depth / 2 }, 'Side')];
}

/** D5, seen from above at the back corner: the back board between the sides, the base and shelves stopping at its face.
 * A grooved back stands its lip in from the rear. */
function backPanel(boardThickness = DEFAULT_T, backThickness = DEFAULT_BACK_MM / 10, lip = 0): Item[] {
  const T = h(boardThickness);
  const back = 0, side = 0, reach = 120, bp = h(backThickness), l = h(lip);
  return [cut(side - T, back, side, back + reach), cut(side, back + l, side + reach, back + l + bp), rect(side, back + l + bp, side + reach, back + reach, 'thin'),
    dims(side - T, back + reach, 'across', [side - T, side], 1), dims(side + reach, back, 'up', [back, back + l, back + l + bp], -1),
    note({ x: side + reach / 2, y: back + reach / 2 }, 'Base or shelf')];
}

/** The construction details that apply to the pieces: how the fronts, plinth and worktop of kitchen units are built, and
 * the shelves and doors of wardrobes; the back panel of any cabinet. Drawn from the same rules the model is built with. */
export function constructionDetails(studioCtx: StudioContext, pieces: readonly PlacedPiece[]): View[][] {
  const cabinets = pieces.filter(p => !p.fixture && !installationKind(p.design)), kitchen = cabinets.some(p => isKitchen(p.design)), wardrobe = cabinets.some(p => !isKitchen(p.design));
  const corners = cabinets.filter(p => p.design.secs.flat().some(it => hasTrait(it.k, 'blindCorner')));
  // At most three to a sheet, so each is drawn at 1:2.
  const sheets: View[][] = [];
  if (kitchen) {
    const kitchens = cabinets.filter(p => isKitchen(p.design));
    const stocks = [...new Map(kitchens.map(p => {
      const s = [kitchenFrontThickness(studioCtx, p.design), wardrobePanelThickness(studioCtx, p.design), frontRevealOf(p.design)] as const;
      return [JSON.stringify(s), s] as const;
    })).values()];
    const plinths = [...new Map(kitchens.filter(p => p.y < .5 && kitchenUnit(p.design.unit).plinth && plinthOf(p.design) > 0).map(p => {
      const s = [plinthBoardThickness(studioCtx, p.design), plinthOf(p.design), kitchenFrontThickness(studioCtx, p.design), wardrobePanelThickness(studioCtx, p.design),
        plinthSetbackOf(p.design), partitionSetbackOf(p.design), frontRevealOf(p.design)] as const;
      return [JSON.stringify(s), s] as const;
    })).values()];
    const tops = [...new Map(kitchens.filter(p => p.y < .5 && kitchenUnit(p.design.unit).worktop).map(p => {
      const s = [worktopThickness(studioCtx, p.design), kitchenFrontThickness(studioCtx, p.design), wardrobePanelThickness(studioCtx, p.design), frontRevealOf(p.design),
        worktopOverhangOf(p.design)] as const;
      return [JSON.stringify(s), s] as const;
    })).values()];
    // D2 and D3 name the reveal only when the kitchens use more than one; D1 always does.
    const reveals = new Set(kitchens.map(p => frontRevealOf(p.design))).size, revealNote = (reveal: number) => reveals > 1 ? ' · ' + h(reveal) + ' mm reveal' : '';
    // D3 names the overhang only when the worktops use more than one.
    const overhangs = new Set(tops.map(([, , , , over]) => over)).size, overhangNote = (over: number) => overhangs > 1 ? ' · ' + h(over) + ' mm overhang' : '';
    sheets.push([...stocks.map(([t, board, reveal]) => ({ title: 'D1 Fronts at a joint · ' + h(t) + 'mm front · ' + h(reveal) + ' mm reveal', items: frontsAtJoint(t, board, reveal) })),
      ...plinths.map(([t, plinth, front, board, setback, base, reveal]) => ({ title: 'D2 Plinth ' + h(plinth) + ' · ' + h(t) + 'mm board'
        + (setback === DEFAULT_PLINTH_SETBACK_CM ? '' : ' · set back ' + h(setback)) + revealNote(reveal), items: plinthAndBase(t, plinth, front, board, setback, base, reveal) })),
      ...tops.map(([top, front, board, reveal, over]) => ({ title: 'D3 Worktop ' + h(top) + ' · front ' + h(front) + revealNote(reveal) + overhangNote(over),
        items: worktopEdge(top, front, board, reveal, over) }))]);
  }

  const cabinet: View[] = [];
  // One D4 for each door thickness, overlay, reveal and board stock the wardrobes use.
  const hung = new Map(cabinets.filter(p => !isKitchen(p.design)).map(p => {
    const thickness = doorThickness(studioCtx, p.design), fronts = resolveFronts(studioCtx, p.design);
    const board = wardrobePanelThickness(studioCtx, p.design), shelf = wardrobeShelfThickness(studioCtx, p.design);
    // Partitions behind hinged and glass doors run flush to the front (partitionSetbackFor).
    const setback = fittingSetbackOf(p.design), partition = partitionSetbackFor(p.design);
    return [[thickness, fronts.overlay, fronts.reveal, board, shelf, setback, partition].join(),
      { thickness, fit: doorFit(studioCtx, p.design), overlay: frontOverlay(fronts.overlay)!.name, reveal: fronts.reveal, board, shelf, setback, partition }] as const;
  }));
  if (wardrobe) for (const { thickness, fit, overlay, reveal, board, shelf, setback, partition } of hung.values())
    cabinet.push({ title: 'D4 Shelf and door · ' + h(thickness) + 'mm · ' + overlay + ', ' + reveal + ' mm reveal', items: shelfAndDoor(thickness, fit, board, shelf, setback, partition) });
  // One D5 for each board stock and back the pieces use: the back's own thickness, and its lip when grooved.
  const backs = [...new Map(cabinets.map(p => {
    const s = [wardrobePanelThickness(studioCtx, p.design), wardrobeBackThickness(studioCtx, p.design), isGroovedBack(p.design) ? backLipOf(p.design) : 0] as const;
    return [JSON.stringify(s), s] as const;
  })).values()];
  const boards = new Set(backs.map(([board]) => board)).size;
  for (const [board, back, lip] of backs) {
    const title = (boards > 1 ? ' · ' + h(board) + 'mm' : '') + (backs.length > boards ? ' · back ' + h(back) + (lip ? ', lip ' + h(lip) : '') : '');
    cabinet.push({ title: 'D5 Back panel' + title, items: backPanel(board, back, lip) });
  }
  for (const p of corners) cabinet.push({ title: 'D6 Corner mechanism ' + p.mark,
    items: unitDetailViews(studioCtx, p, pieces).find(v => v.title === 'Section A–A')!.items });
  if (cabinet.length) sheets.push(cabinet);
  return sheets.flatMap(views => Array.from({ length: Math.ceil(views.length / 3) }, (_, i) => views.slice(i * 3, i * 3 + 3)));
}
