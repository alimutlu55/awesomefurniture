import type { FrontTypeKey, LeafSettings } from '../../../design/domain/wardrobe/front-settings';
import type { EditorDesign, EditorItem } from '../../../design/domain/wardrobe/editor-design';
import { hasTrait, ownsFront } from '../../../design/domain/wardrobe/fittings';
import { FRONT_TYPES, fittingFrontType } from '../wardrobe/front-types';
import { leafKey, resolveFronts } from '../wardrobe/front-styles';
import { doorSpaces, type DoorOpening } from '../wardrobe/door-layout';
import type { DoorColumns } from '../wardrobe/door-columns';
import { sectionWidths } from '../wardrobe/shape/wardrobe-shape';
import { cornerDoorSide, fridgeSplit, itemHingeSide } from './kitchen-fronts';
import { kitchenItemFrontRects } from './owned-fronts';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * The fronts a kitchen fitting hangs on the carcass (C2, D1, D2): a fridge's door (two where it splits), a lift-up flap,
 * a blind corner's door and its fixed blind panel, a cover's fixed panel. Each is in the fronts model, in
 * `fronts.leaves[bay.row]` with its front type (front-types.ts), as a unit door is: the fitting is what is inside (the
 * fridge, the flap's lift fitting, the corner's swing-out trays), its front's settings (type, hinge side) are the
 * opening's. A fitting's own face (an oven's), a drawer's, a pull-out's and a dishwasher's door are carried by their
 * fitting and stay with it.
 *
 * The opening such a front closes is the fitting's front rectangle (owned-fronts.ts kitchenItemFrontRect: one front
 * geometry, front-rect.ts), a split fridge's two, one above the other at fridgeSplit. They are numbered in each bay after
 * the unit's door spaces (door-layout.ts doorSpaces, which they cut as they did), bottom to top, so a unit door keeps the
 * key it was saved under.
 */

/** Whether a fitting's front is hung on the carcass: its type is hung (FRONT_TYPES family) and hangs by hardware on the
 * carcass (a drop-down door hangs only on an appliance's kit, so a dishwasher's stays its own). */
export function hangsItsFront(kind: string | undefined): boolean {
  if (!ownsFront(kind)) return false;
  const type = fittingFrontType(kind);
  return !!type && FRONT_TYPES[type].family === 'hung' && FRONT_TYPES[type].hangs.board !== null;
}

/** The opening a fitting's hung front closes: its front's rectangle over the boards (the cutting list takes the reveal
 * off), the fitting it fronts (bay, index) and which part of it (a split fridge's lower 0 and upper 1). */
export interface FittingFrontSpace extends DoorOpening {
  readonly item: readonly [number, number];
  readonly part: number;
}

export function fittingFrontSpaces(studioCtx: StudioContext, design: EditorDesign, widths: readonly number[] = sectionWidths(studioCtx, design), columns?: DoorColumns): FittingFrontSpace[] {
  const rects = kitchenItemFrontRects(studioCtx, design).filter(r => hangsItsFront(design.secs[r.bay]?.[r.index]?.k));
  if (!rects.length) return [];
  const doors = doorSpaces(studioCtx, design, widths, columns), out: FittingFrontSpace[] = [];
  for (const bay of [...new Set(rects.map(r => r.bay))].sort((a, b) => a - b)) {
    let row = doors.filter(d => d.bay === bay).length;
    for (const r of rects.filter(q => q.bay === bay).sort((p, q) => p.y0 - q.y0 || p.x0 - q.x0)) {
      const it = design.secs[bay]![r.index]!, split = hasTrait(it.k, 'splitDoor') ? fridgeSplit(r.y0, r.y1, it.h, design.fridgeSplit) : null;
      const parts = split === null ? [[r.y0, r.y1]] : [[r.y0, split], [split, r.y1]];
      parts.forEach(([y0, y1], part) => out.push({ x0: r.x0, x1: r.x1, y0: y0!, y1: y1!, bay, row: row++, item: [bay, r.index], part }));
    }
  }
  return out;
}

/** The spaces a fitting's hung front closes, lowest first; none for any other fitting. */
export const spacesOf = (studioCtx: StudioContext, design: EditorDesign, bay: number, index: number, spaces: readonly FittingFrontSpace[] = fittingFrontSpaces(studioCtx, design)) =>
  spaces.filter(s => s.item[0] === bay && s.item[1] === index);

/** A fitting front's settings: its opening's (fronts.leaves). */
export const spaceSettings = (studioCtx: StudioContext, design: EditorDesign, space: Pick<DoorOpening, 'bay' | 'row'>): LeafSettings =>
  resolveFronts(studioCtx, design).leaves[leafKey(space.bay, space.row)] ?? {};

/** The type of the front over a fitting's opening: as set there, else its fitting's own (fittingFrontType). */
export function spaceFrontType(studioCtx: StudioContext, design: EditorDesign, space: FittingFrontSpace): FrontTypeKey {
  return spaceSettings(studioCtx, design, space).type ?? fittingFrontType(design.secs[space.item[0]]![space.item[1]]!.k) ?? 'hinged';
}

/** A blind corner's front is two leaves over its opening: its hinged door and its fixed blind panel, the leaf that
 * tucks into the corner (`fronts.leaves["bay.row.leaf"].type: 'fixed'`). Which leaf is blind: as set there, else on the
 * side its mechanism stands (kitchen-fronts.ts cornerDoorSide, from its alignment). */
const blindLeaf = (side: 'left' | 'right') => side === 'left' ? 1 : 0;
export function cornerDoorSideAt(studioCtx: StudioContext, design: EditorDesign, space: FittingFrontSpace): 'left' | 'right' {
  const leaves = resolveFronts(studioCtx, design).leaves;
  for (const leaf of [0, 1]) if (leaves[leafKey(space.bay, space.row, leaf)]?.type === 'fixed') return leaf === 0 ? 'right' : 'left';
  return cornerDoorSide(design.secs[space.item[0]]![space.item[1]]);
}

/** The hinge side set for a fitting's hung front (its first opening's), undefined when none is set. */
export function fittingHinge(studioCtx: StudioContext, design: EditorDesign, bay: number, index: number, spaces?: readonly FittingFrontSpace[]): 'left' | 'right' | undefined {
  const first = spacesOf(studioCtx, design, bay, index, spaces ?? fittingFrontSpaces(studioCtx, design))[0];
  return first ? spaceSettings(studioCtx, design, first).hinge : undefined;
}

/** The side a fitting's door or upright handle hinges on, as the editor shows it: a hung front's from its opening, any
 * other fitting's (a pantry's handle) its own (kitchen-fronts.ts itemHingeSide). */
export function fittingHingeSide(studioCtx: StudioContext, design: EditorDesign, bay: number, index: number): 'left' | 'right' {
  const it = design.secs[bay]?.[index];
  if (!it || !hangsItsFront(it.k)) return itemHingeSide(it, design);
  const { hinge: _own, ...inside } = it, set = fittingHinge(studioCtx, design, bay, index);
  return itemHingeSide(set ? { ...inside, hinge: set } : inside, design);
}

/** Sets the hinge side of a fitting's hung front on its openings (null: as the unit hangs its doors). Mutates `design`. */
export function setFittingHinge(studioCtx: StudioContext, design: EditorDesign, bay: number, index: number, hinge: 'left' | 'right' | null): void {
  const fronts = resolveFronts(studioCtx, design), leaves: Record<string, LeafSettings> = { ...fronts.leaves };
  for (const s of spacesOf(studioCtx, design, bay, index)) {
    const key = leafKey(s.bay, s.row), { hinge: _was, ...rest } = leaves[key] ?? {};
    leaves[key] = hinge ? { ...rest, hinge } : rest;
  }
  design.fronts = { ...design.fronts, leaves };
}

/** Clears every hung fitting front's own hinge side (the unit's door hang chosen for all). Mutates `design`. */
export function clearFittingHinges(studioCtx: StudioContext, design: EditorDesign): void {
  const spaces = fittingFrontSpaces(studioCtx, design);
  if (!spaces.length || !design.fronts?.leaves) return;
  const leaves: Record<string, LeafSettings> = { ...design.fronts.leaves };
  for (const s of spaces) {
    const key = leafKey(s.bay, s.row);
    if (!leaves[key]) continue;
    const { hinge: _was, ...rest } = leaves[key]!;
    leaves[key] = rest;
  }
  design.fronts = { ...design.fronts, leaves };
}

/** The piece without its hung fitting fronts' settings (their openings' and leaves' keys): what is left when its fittings
 * go (Reset). */
export function withoutFittingFrontSettings<T extends EditorDesign>(studioCtx: StudioContext, design: T): T {
  const spaces = fittingFrontSpaces(studioCtx, design), leaves = design.fronts?.leaves;
  if (!spaces.length || !leaves) return design;
  const mine = (key: string) => spaces.some(s => key === leafKey(s.bay, s.row) || key.startsWith(leafKey(s.bay, s.row) + '.'));
  return { ...design, fronts: { ...design.fronts, leaves: Object.fromEntries(Object.entries(leaves).filter(([key]) => !mine(key))) } };
}

/** The side each blind corner's door is on, as its opening has it (cornerDoorSideAt): where its swing-out mechanism stands. */
export function cornerDoorSides(studioCtx: StudioContext, design: EditorDesign): Map<EditorItem, 'left' | 'right'> {
  const out = new Map<EditorItem, 'left' | 'right'>();
  for (const s of fittingFrontSpaces(studioCtx, design)) {
    const it = design.secs[s.item[0]]![s.item[1]]!;
    if (!s.part && hasTrait(it.k, 'blindCorner')) out.set(it, cornerDoorSideAt(studioCtx, design, s));
  }
  return out;
}

const withLeaves = <T extends EditorDesign>(studioCtx: StudioContext, design: T, change: (leaves: Record<string, LeafSettings>, spaces: FittingFrontSpace[]) => boolean): T => {
  const spaces = fittingFrontSpaces(studioCtx, design);
  if (!spaces.length) return design;
  const leaves: Record<string, LeafSettings> = { ...design.fronts?.leaves };
  return change(leaves, spaces) ? { ...design, fronts: { ...design.fronts, leaves } } : design;
};

/** The piece as it is saved: each hung fitting front's opening with its type written, a blind corner's blind leaf too. */
export const withFrontTypesPlaced = <T extends EditorDesign>(studioCtx: StudioContext, design: T): T => withLeaves(studioCtx, design, (leaves, spaces) => {
  for (const s of spaces) {
    const key = leafKey(s.bay, s.row);
    leaves[key] = { ...leaves[key], type: spaceFrontType(studioCtx, design, s) };
    if (!hasTrait(design.secs[s.item[0]]![s.item[1]]!.k, 'blindCorner')) continue;
    const blind = leafKey(s.bay, s.row, blindLeaf(cornerDoorSideAt(studioCtx, design, s)));
    leaves[blind] = { ...leaves[blind], type: 'fixed' };
  }
  return true;
});

/** The piece as it is opened: a type that is its fitting's own is not kept, so the opening follows its fitting. */
export const withPlacedFrontTypesUnset = <T extends EditorDesign>(studioCtx: StudioContext, design: T): T => withLeaves(studioCtx, design, (leaves, spaces) => {
  let changed = false;
  for (const s of spaces) {
    const it = design.secs[s.item[0]]![s.item[1]]!, key = leafKey(s.bay, s.row);
    const unset = (at: string) => {
      const { type: _type, ...rest } = leaves[at]!;
      if (Object.keys(rest).length) leaves[at] = rest; else delete leaves[at];
      changed = true;
    };
    if (leaves[key]?.type !== undefined && leaves[key]!.type === fittingFrontType(it.k)) unset(key);
    // A blind leaf on its mechanism's side is where it would be.
    const blind = leafKey(s.bay, s.row, blindLeaf(cornerDoorSide(it)));
    if (hasTrait(it.k, 'blindCorner') && leaves[blind]?.type === 'fixed') unset(blind);
  }
  return changed;
});

/** A kitchen saved before its fittings' hung fronts were in the fronts model: a fridge's or a corner's own hinge side
 * moves to its opening (a split fridge's to both), its fitting keeping only what is inside. Running it again changes
 * nothing. */
export function migrateFittingFronts<T extends EditorDesign>(studioCtx: StudioContext, design: T): T {
  const spaces = fittingFrontSpaces(studioCtx, design);
  if (!spaces.some(s => design.secs[s.item[0]]![s.item[1]]!.hinge !== undefined)) return design;
  const leaves: Record<string, LeafSettings> = { ...design.fronts?.leaves }, secs = design.secs.map(items => items.map(it => ({ ...it })));
  for (const s of spaces) {
    const it = secs[s.item[0]]![s.item[1]]!, hinge = design.secs[s.item[0]]![s.item[1]]!.hinge;
    if (hinge === undefined) continue;
    const key = leafKey(s.bay, s.row);
    leaves[key] = { ...leaves[key], hinge };
    delete it.hinge;
  }
  return { ...design, secs, fronts: { ...design.fronts, leaves } };
}
