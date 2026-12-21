import type { EditorDesign, EditorDivider, ShelfEntry } from '../wardrobe/editor-design';
import { horizontalDividerOrdinate, wardrobeShelfThickness } from '../wardrobe/carcass';
import { cabinetDoors, doorJoinAcross, doorSpaces, type DoorArea } from '../wardrobe/door-layout';
import { joinsWithin } from '../wardrobe/door-groups';
import { leafKey, parseLeafKey, resolveFronts, type LeafSettings } from '../wardrobe/front-styles';
import { sectionWidths } from '../wardrobe/shape/wardrobe-shape';
import { pinsRefusal } from '../interior/shelf-hold';
import { shelfHeights } from './kitchen-fronts';
import { fittingFrontSpaces } from './fitting-fronts';
import { migrateKitchenDoors } from './kitchen-migration';

import type { StudioContext } from '../catalog/studio-context';
/**
 * Kitchen pieces saved with a cupboard: production's "Cupboard door" (a fitting with its own hinged door and shelves
 * inside, every unit saved `doors: 'none'`) and develop's Shelves until 8c05c25e. Neither is a fitting now: the cupboard
 * is taken out of the file as it is read (infrastructure retired-shelves.ts), its room left empty and what stood above it
 * at its height, and what it stood for comes here as a RetiredCupboard. The piece opens as it looked:
 * - a unit saved before it hung doors gets its doors where its cupboards were, by the one rule (migrateKitchenDoors);
 * - each cupboard's shelves become loose shelf boards across its room (as Add fitting › Shelf puts one), at the heights
 *   it saved (`shelves`, each one's centre above the cupboard's bottom, on pins or fixed) or, with none saved, where
 *   production drew them (kitchen-fronts.ts shelfHeights: about one every 34 cm, evenly spaced); a saved empty list
 *   stays empty. A shelf rests on pins unless it was saved fixed or the boards round it cannot take its pin holes;
 * - every door keeps the rectangle it had: the shelf boards split its space, and the door is joined over them again.
 * A piece with no cupboard is not touched; the piece as migrated holds no cupboard, so reading it again changes nothing.
 */
export interface RetiredCupboard {
  /** The bay it stood in. */
  readonly bay: number;
  /** Its bottom, centimetres above the bay's inside floor, and its height. */
  readonly y: number;
  readonly h: number;
  /** Its offset and width in the bay, where it was saved narrower than the bay. */
  readonly x?: number | undefined;
  readonly w?: number | undefined;
  /** The side its own door hinged on. */
  readonly hinge?: 'left' | 'right' | undefined;
  /** Its shelves as saved; absent: none saved. */
  readonly shelves?: readonly ShelfEntry[] | undefined;
}

/** Shelves closer than this to the room's bottom or top are not set out (as a Shelves fitting kept them, a micrometre). */
const SAME = 1e-3;
/** A shelf's height to a micrometre, as a Shelves fitting saved its shelves: production's are a cupboard's height shared
 * evenly (a third of 103.4 cm is no whole hundredth), so they are not held to the hundredth an item's `y` is saved in
 * (retired-shelves.ts). */
const round = (cm: number) => Math.round(cm * 1e4) / 1e4;
const shelfAt = (s: ShelfEntry) => typeof s === 'number' ? s : s.at;
const fixed = (s: ShelfEntry) => typeof s !== 'number' && s.held === 'fixed';

/** The piece with each cupboard's shelves as loose shelf boards in its room. */
export function withCupboardShelves<T extends EditorDesign>(studioCtx: StudioContext, design: T, cupboards: readonly RetiredCupboard[]): T {
  const widths = sectionWidths(studioCtx, design), thickness = wardrobeShelfThickness(studioCtx, design), dividers: EditorDivider[] = [...design.dividers ?? []];
  const pins: number[] = [];
  for (const c of cupboards) {
    if (c.bay >= widths.length) continue;
    const x0 = c.x ?? 0, x1 = x0 + (c.w ?? widths[c.bay]!), area = { x0, x1, y0: c.y, y1: round(c.y + c.h) };
    const shelves: { centre: number; fixed: boolean }[] = c.shelves
      ? c.shelves.filter(s => shelfAt(s) > SAME && shelfAt(s) < c.h - SAME).map(s => ({ centre: c.y + shelfAt(s), fixed: fixed(s) }))
      : shelfHeights(c.y, c.y + c.h).map(centre => ({ centre, fixed: false }));
    for (const s of shelves) {
      if (!s.fixed) pins.push(dividers.length);
      dividers.push({ i: c.bay, orientation: 'horizontal', x0, x1, y: round(horizontalDividerOrdinate(s.centre - thickness / 2)), area });
    }
  }
  if (dividers.length === (design.dividers ?? []).length) return design;
  const boarded = { ...design, dividers };
  return { ...boarded, dividers: dividers.map((d, n) => pins.includes(n) && !pinsRefusal(studioCtx, boarded, n) ? { ...d, held: 'pins' as const } : d) };
}

/**
 * The fronts of `before` on `after`, the same piece with boards put in (each board inside one space): every setting
 * moves to the lowest space now inside the space it was on (a fitting's hung front with it, numbered after the doors),
 * every door is joined again over the spaces now inside it, and a space left open stays open in each of its parts.
 */
export function frontsKept<T extends EditorDesign>(studioCtx: StudioContext, before: EditorDesign, after: T): T {
  const widths = sectionWidths(studioCtx, before), across = doorJoinAcross(studioCtx, after);
  const spaces = (d: EditorDesign) => [...doorSpaces(studioCtx, d, widths), ...fittingFrontSpaces(studioCtx, d, widths)];
  const was = spaces(before), now = spaces(after);
  const within = (o: DoorArea & { bay: number }) => now.filter(n => n.bay === o.bay && (n.x0 + n.x1) / 2 > o.x0 && (n.x0 + n.x1) / 2 < o.x1
    && (n.y0 + Math.min(n.y1, after.h)) / 2 > o.y0 && (n.y0 + Math.min(n.y1, after.h)) / 2 < o.y1).sort((a, b) => a.row - b.row);
  const { leaves: settings, openByDefault } = resolveFronts(studioCtx, before), leaves: Record<string, LeafSettings> = {};
  for (const [key, set] of Object.entries(settings)) {
    const at = parseLeafKey(key), space = at && was.find(s => s.bay === at.bay && s.row === at.row), lead = space && within(space)[0];
    if (!at || !lead) continue;
    const { join: _join, ...own } = set;
    leaves[leafKey(lead.bay, lead.row, at.leaf)] = own;
  }
  for (const door of cabinetDoors(studioCtx, before, widths)) {
    const members = door.openings.flatMap(within);
    for (const o of members) {
      const key = leafKey(o.bay, o.row), join = joinsWithin(members, o, across);
      if (door.of === 0 && !openByDefault) leaves[key] = { ...leaves[key], leaves: 0 };
      else if (door.of > 0 && join.length) leaves[key] = { ...leaves[key], join };
    }
  }
  return { ...after, fronts: { ...after.fronts, leaves } };
}

/** A piece read with the cupboards taken out of it: its doors where they were, its shelves as boards (see above). */
export function withRetiredCupboards<T extends EditorDesign>(studioCtx: StudioContext, design: T, cupboards: readonly RetiredCupboard[]): T {
  const before = migrateKitchenDoors(studioCtx, design, cupboards);
  if (!cupboards.length) return before;
  const after = withCupboardShelves(studioCtx, before, cupboards);
  // An open piece with nothing set on its fronts has nothing to keep.
  const unset = before.doors === 'none' && !Object.keys(before.fronts?.leaves ?? {}).length;
  return after === before || unset ? after : frontsKept(studioCtx, before, after);
}
