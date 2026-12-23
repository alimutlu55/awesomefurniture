import { fillRoom, footCells, keptReach, layoutSketch, sketchBays, sketchGeometry } from './sketch-layout';
import { FITTINGS, fitting, hasTrait, type FittingDef, type FittingKind } from '../../../design/domain/wardrobe/fittings';
import type { OffersFitting } from '../wardrobe/fitting-offer';
import { MAX_CABINET_DEPTH, MAX_WARDROBE_WIDTH, MIN_CABINET_DEPTH, MIN_WARDROBE_WIDTH } from '../../../design/domain/wardrobe/cabinet-limits';
import { MAX_OUTER_HEIGHT } from '../wardrobe/shape/wardrobe-shape';
import { cabinetDoors } from '../wardrobe/door-layout';
import { DOOR_LIMITS } from '../wardrobe/door-leaf';
import { noDoorProblem } from '../wardrobe/door-shaping';
import { openFloorsProblem } from '../wardrobe/open-floor-rules';
import { interiorOf } from '../interior/interior';
import { plinthOf, wardrobePanelThickness, wardrobeShelfThickness } from '../wardrobe/carcass';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { narrowSizes } from '../size-limit-values';
import { SKETCH_BOARD, type Sketch, type SketchCell, type SketchFill, type SketchPath, type SketchRect } from '../../../design/domain/sketch/sketch';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * What a sketch may be, from the rules the editor already keeps: the frame's sizes, the fittings' own heights and
 * widths (fittings.ts), the door leaf limit. A sketch with problems can still be drawn; it cannot be built until each
 * problem is put right, and each says how.
 */

/** Outer sizes a frame can be, as the editor's own size controls allow. */
export const SKETCH_FRAME = {
  w: [MIN_WARDROBE_WIDTH, MAX_WARDROBE_WIDTH], h: [40, MAX_OUTER_HEIGHT], d: [MIN_CABINET_DEPTH, MAX_CABINET_DEPTH],
} as const;

const SHELF = fitting('shelf')!, DRAWER = fitting('drawer')!;
/** The least clear space between two boards: they only must not touch or overlap. An empty space of any size can be
 * built (verifyPiece proves narrow ones in every joint system); what goes in a space is held to that fitting's own size. */
export const SKETCH_MIN_GAP = .1;
/** The most bays a carcass has (the editor's own limit). */
export const SKETCH_MAX_BAYS = 6;

/** The fitting a fill puts in a space (a rail: the tallest hanging kind that fits, see railKind). */
export const FILL_KIND: Readonly<Record<Exclude<SketchFill, 'empty' | 'rail' | 'fittings'>, FittingKind>> = { shelves: 'shelf', drawers: 'drawer' };

/** Shelves or drawers a space of clear height `h` takes, fewest to most. Drawers share the height evenly within a
 * drawer's limits; shelves leave every gap at least a shelf's least height. */
export function fillRange(fill: SketchFill, h: number, shelfThickness = SKETCH_BOARD): [number, number] | null {
  if (fill === 'drawers') {
    const lo = Math.max(1, Math.ceil(h / DRAWER.max - 1e-9)), hi = Math.floor(h / DRAWER.min + 1e-9);
    return hi >= lo ? [lo, hi] : null;
  }
  if (fill === 'shelves') {
    const hi = Math.floor((h - SHELF.min + shelfThickness) / SHELF.min + 1e-9);
    return hi >= 1 ? [1, hi] : null;
  }
  return null;
}

/** A sensible count for a fill when a space first takes it: drawers near their usual height, shelves about 35 cm apart. */
export function defaultCount(fill: SketchFill, h: number, shelfThickness = SKETCH_BOARD): number | undefined {
  const range = fillRange(fill, h, shelfThickness);
  if (!range) return undefined;
  const wish = fill === 'drawers' ? Math.round(h / DRAWER.height) : Math.round(h / 35);
  return Math.min(range[1], Math.max(range[0], wish));
}

/** The hanging rail a space takes: the fixed-rail kind needing the most height to hold what it is for (`holdsMin`: a long
 * hang where long garments fit) that the space has, wide and deep enough, of those the business offers (`offersFitting`,
 * B23): a Hanging space is built with that rail, and is a problem when none fits. */
export function railKind(studioCtx: StudioContext, design: EditorDesign, rect: SketchRect, offersFitting: OffersFitting): FittingKind | undefined {
  const rules = sketchGeometry(studioCtx, design), h = rect.y1 - rect.y0, w = rect.x1 - rect.x0;
  return (FITTINGS as readonly FittingDef[])
    .filter(f => hasTrait(f.key, 'fixedRail') && offersFitting(f.key) && rules.holdsMin(f.key) <= h + 1e-9 && rules.itemFeasible(f.key, w))
    .sort((a, b) => rules.holdsMin(b.key) - rules.holdsMin(a.key))[0]?.key as FittingKind | undefined;
}

export interface SketchProblem { readonly path: SketchPath | 'frame'; readonly message: string }

const range = (r: [number, number]) => r[0] === r[1] ? String(r[0]) : `${r[0]}–${r[1]}`;

/** Every problem of a sketch, each with the space (or the frame) it is in and what to do. `design` is the sketch as
 * built (sketch-design.ts), for the rules that read a whole design. */
export function sketchProblems(studioCtx: StudioContext, s: Sketch, design: EditorDesign, offersFitting: OffersFitting, leaves: readonly SketchLeaf[] = []): SketchProblem[] {
  const out: SketchProblem[] = [];
  // The frame's sizes, narrowed by the piece's saved size limits (B15).
  const frame = narrowSizes(studioCtx, design, SKETCH_FRAME);
  for (const key of ['w', 'h', 'd'] as const) {
    const [lo, hi] = frame[key], name = { w: 'width', h: 'height', d: 'depth' }[key];
    if (s[key] < lo || s[key] > hi) out.push({ path: 'frame', message: `The ${name} must be ${lo}–${hi} cm.` });
  }
  const panel = wardrobePanelThickness(studioCtx, design), shelf = wardrobeShelfThickness(studioCtx, design);
  const bays = sketchBays(s, panel).length;
  if (bays > SKETCH_MAX_BAYS) out.push({ path: 'frame', message: `At most ${SKETCH_MAX_BAYS} bays side by side: take out ${bays - SKETCH_MAX_BAYS} full-height upright${bays - SKETCH_MAX_BAYS > 1 ? 's' : ''}.` });
  const rules = sketchGeometry(studioCtx, design), plinth = plinthOf(design);
  for (const { path, cell, rect } of layoutSketch(s, panel, shelf, plinth).cells) {
    const w = rect.x1 - rect.x0, h = rect.y1 - rect.y0;
    if (w < SKETCH_MIN_GAP - 1e-6 || h < SKETCH_MIN_GAP - 1e-6) {
      out.push({ path, message: 'Two boards overlap here: move one of them.' });
      continue;
    }
    checkCellFill(studioCtx, s, design, rules, offersFitting, path, cell, rect, panel, shelf, plinth, out);
    if (cell.rooms?.length) {
      cell.rooms.forEach((sub, k) => {
        const subRect: SketchRect = { x0: rect.x0 + sub.rect.x0, x1: rect.x0 + sub.rect.x1, y0: rect.y0 + sub.rect.y0, y1: rect.y0 + sub.rect.y1 };
        const subCell: SketchCell = { fill: sub.fill, front: 'open', ...(sub.count !== undefined ? { count: sub.count } : {}), ...(sub.items ? { items: sub.items } : {}) };
        checkCellFill(studioCtx, s, design, rules, offersFitting, `${path}#${sub.index ?? k}`, subCell, subRect, panel, shelf, plinth, out);
      });
    }
  }
  // A space open to the floor where the piece cannot have one (open-floor-rules.ts), or not at the foot of a section.
  const feet = footCells(s, panel, plinth), wrong = openFloorsProblem(studioCtx, design);
  for (const { path } of layoutSketch(s, panel, shelf, plinth).cells.filter(c => c.cell.floor === 'open')) {
    const foot = feet.find(f => f.path === path);
    if (!foot) out.push({ path, message: 'Only the space at the foot of a section, between two full-height uprights, can be open to the floor.' });
    else if (wrong?.bay === foot.bay) out.push({ path, message: `This space cannot be open to the floor: ${wrong.reason}.` });
  }
  for (const leaf of leaves) {
    const wide = leaf.x1 - leaf.x0 > DOOR_LIMITS.width + 1e-6, tall = leaf.y1 - leaf.y0 > DOOR_LIMITS.height + 1e-6;
    if (wide || tall) out.push({ path: leaf.path, message: `A door leaf is at most ${DOOR_LIMITS.width} cm wide and ${DOOR_LIMITS.height} cm tall: ${wide ? 'use a pair or add an upright' : 'add a board across'}.` });
  }
  // A door on a space that takes none (door-shaping.ts noDoorProblem): one drawer its own front closes, or too low to hinge.
  const widths = rules.widths() as number[], built = leaves.length ? interiorOf(studioCtx, design) : [];
  for (const door of leaves.length ? cabinetDoors(studioCtx, design, widths).filter(d => d.of > 0) : []) {
    const leaf = leaves.find(l => l.bay === door.bay && l.row === door.row), problem = leaf && noDoorProblem(studioCtx, design, widths, door.openings, built);
    if (leaf && problem) out.push({ path: leaf.path, message: problem + ' Leave this space open.' });
  }
  return out.filter((p, k) => out.findIndex(q => q.path === p.path && q.message === p.message) === k);
}

/** Check what one space (or sub-room) holds against its clear room and fitting rules. */
function checkCellFill(studioCtx: StudioContext, s: Sketch, design: EditorDesign, rules: ReturnType<typeof sketchGeometry>,
  offersFitting: OffersFitting, path: SketchPath, cell: SketchCell, rect: SketchRect, panel: number, shelf: number, plinth: number, out: SketchProblem[]) {
  const w = rect.x1 - rect.x0, h = rect.y1 - rect.y0;
  const room = fillRoom(s, rect, panel, plinth);
  if (cell.fill === 'shelves' || cell.fill === 'drawers') {
    const kind = FILL_KIND[cell.fill], fits = fillRange(cell.fill, room.y1 - room.y0, shelf), noun = cell.fill === 'drawers' ? 'drawers' : 'shelves';
    if (!rules.itemFeasible(kind, w)) out.push({ path, message: `${cell.fill === 'drawers' ? 'Drawers' : 'Shelves'} need ${fitting(kind)!.fits.minWidth} cm of width and ${fitting(kind)!.fits.minDepth} cm of depth.` });
    else if (!fits) out.push({ path, message: `This space is too low for ${noun}.` });
    else if (!cell.count || cell.count < fits[0] || cell.count > fits[1]) out.push({ path, message: `${range(fits)} ${noun} fit this space, not ${cell.count ?? 0}.` });
  }
  if (cell.fill === 'fittings') out.push(...fittingProblems(rules, cell, w, h, panel, shelf).map(message => ({ path, message })));
  if (cell.fill === 'rail' && !railKind(studioCtx, design, room, offersFitting)) {
    const rails = (FITTINGS as readonly FittingDef[]).filter(f => hasTrait(f.key, 'fixedRail') && offersFitting(f.key));
    const least = Math.min(...rails.map(f => rules.holdsMin(f.key)));
    out.push({ path, message: !rails.length ? 'No hanging rail is offered here.'
      : room.y1 - room.y0 < least ? `A rail needs ${least} cm of height; this space has ${Math.round(room.y1 - room.y0)} cm.` : 'This space is too narrow or the piece too shallow for a rail.' });
  }
}

/** What is wrong with what a space keeps: a fitting the space is too narrow or the piece too shallow for, or more than
 * the space holds (after a board was moved). */
function fittingProblems(rules: ReturnType<typeof sketchGeometry>, cell: SketchCell, w: number, h: number, thickness = SKETCH_BOARD, shelfThickness = thickness): string[] {
  const out: string[] = [], { top, right } = keptReach(cell, thickness, shelfThickness), cm = (v: number) => Math.round(v * 10) / 10;
  for (const it of cell.items ?? []) {
    const def = fitting(it.k);
    if (def && !rules.okItem(it, w)) out.push(`${def.name} needs ${def.fits.minWidth} cm of width and ${def.fits.minDepth} cm of depth.`);
  }
  if (top > h + .05) out.push(`What is in here needs ${cm(top)} cm of height and the space has ${cm(h)} cm: take something out or make the space taller.`);
  if (right > w + .05) out.push(`What is in here needs ${cm(right)} cm of width and the space has ${cm(w)} cm: take something out or make the space wider.`);
  return out;
}

/** A door leaf as built, with the sketch space it closes. Centimetres, front view. */
export interface SketchLeaf { readonly path: SketchPath; readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number
  /** The door opening it hangs in (door-layout.ts), for the rules that read what the door closes. */
  readonly bay?: number; readonly row?: number }
