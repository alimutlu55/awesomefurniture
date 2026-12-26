/**
 * Where doors part at a shelf that is there already. Doors part at fixed shelves (door-layout.ts); a shelf a fitting brings
 * with it stands behind its door, as it should, for as long as one door closes the space. Where the space is taller than
 * one door hangs, that shelf is what an upper and a lower door meet at: it is made a fixed one where it stands. Which shelf
 * that is is decided here alone; what Fronts offers and says, the doors it hangs, the layouts and an assistant's steps all
 * plan on the piece as `partedAtShelves` gives it, and `planOnShelves` hands back the shelves their doors do meet at.
 */
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { hasTrait } from '../../design/domain/wardrobe/fittings';
import type { StudioContext } from '../../catalogue/domain/studio-context';
import { withShelfAcross, type ShelfLine } from '../../furniture/domain/interior/shelf-across';
import { interiorOf, type InteriorBoard } from '../../furniture/domain/interior/interior';
import { horizontalDividerUnderside } from '../../catalogue/domain/make/board-values';
import { interiorFloorOf, wardrobePanelThickness } from '../../furniture/domain/wardrobe/carcass';
import { doorFit } from '../../furniture/domain/wardrobe/door-fit';
import { cabinetDoors, doorSpaces, hingeSides, type DoorOpening } from '../../furniture/domain/wardrobe/door-layout';
import { doorHigh, hangsByBothSides, leafTooTall, type DoorArea } from '../../furniture/domain/wardrobe/door-leaf';
import { doorsHung, noDoorProblem, type DoorShapeResult } from '../../furniture/domain/wardrobe/door-shaping';
import { leafKey, parseLeafKey } from '../../furniture/domain/wardrobe/front-styles';
import { frontsKept } from '../../furniture/domain/wardrobe/fronts-kept';
import { sectionOrigins } from '../../furniture/domain/wardrobe/shape/wardrobe-shape';

type Design = EditorDesign;
const SAME = .2;

/** A space too tall for one door, and the shelf in it that doors meet at. */
interface Parting { readonly space: DoorOpening; readonly shelf: ShelfLine }
export interface PartedDesign { readonly design: Design; readonly partings: readonly Parting[] }

/** Whether space `o` stands in `area`: what a space becomes once it is parted at a shelf stands in the space it was. */
export const spaceStandsIn = (o: DoorArea, { x0, x1, y0, y1 }: DoorArea): boolean => o.x0 > x0 - SAME && o.x1 < x1 + SAME && o.y0 > y0 - SAME && o.y0 < y1;

/** Every space too tall for one door that has a shelf in it across the whole space, with a door that hangs true under it and
 * over it. Of several such shelves, one that brings its room no change before a drawer's own (its front gives up the board's
 * thickness), the one at the height most bays part or can part at, so the doors meet in one line;
 * then the highest. */
function findPartings(studioCtx: StudioContext, design: Design, widths: readonly number[], tall: readonly DoorOpening[]): Parting[] {
  const built = interiorOf(studioCtx, design), stock = wardrobePanelThickness(studioCtx, design), floor = interiorFloorOf(studioCtx, design), origins = sectionOrigins(studioCtx, design);
  // Measured with the doors it gets: inset ones are smaller than the opening an open piece shows.
  const closed = (piece: Design): Design => ({ ...piece, doors: doorsHung(studioCtx, piece) }), drawers = new Set<ShelfLine>();
  const usable = tall.map(space => {
    // A front reaches over half a partition or an outer side: the shelf ends at their inside faces.
    const { bay } = space, left = origins[bay]!, reach = stock + SAME;
    const across = (b: InteriorBoard) => Math.abs(left + b.x0 - space.x0) < reach && Math.abs(left + b.x1 - space.x1) < reach;
    return (built[bay]?.boards ?? []).flatMap((b): ShelfLine[] => {
      if (!('item' in b.owner) || b.y0 < space.y0 || b.y0 > space.y1 || !across(b)) return [];
      const { thicknessMm, decorId } = design.secs[bay]![b.owner.item]!, shelf = { bay, under: b.y0 - floor, x0: b.x0, x1: b.x1, thicknessMm, decorId };
      const made = withShelfAcross(studioCtx, design, shelf);
      if ('lacks' in made) return [];
      const shut = closed(made), parts = doorSpaces(studioCtx, shut, widths).filter(o => spaceStandsIn(o, space));
      if (hasTrait(design.secs[bay]![b.owner.item]!.k, 'drawerBox')) drawers.add(shelf);
      const hangs = (o: DoorOpening) => {
        const { left, right } = hingeSides(studioCtx, shut, o);
        return hangsByBothSides(o.x1 - o.x0, doorFit(studioCtx, shut).reveal) ? left && right : left || right;
      };
      return parts.length === 2 && parts.every(o => hangs(o) && !noDoorProblem(studioCtx, shut, [o])) ? [shelf] : [];
    });
  });
  const fixed = design.dividers.filter(d => d.orientation === 'horizontal').map(d => ({ bay: d.i, under: horizontalDividerUnderside(d.y ?? 0) }));
  const bays = ({ under }: ShelfLine) => new Set([...usable.flat(), ...fixed].filter(q => Math.abs(q.under - under) < SAME).map(q => q.bay)).size;
  return tall.flatMap((space, i) => {
    const [shelf] = [...usable[i]!].sort((a, b) => Number(drawers.has(a)) - Number(drawers.has(b)) || bays(b) - bays(a) || b.under - a.under);
    return shelf ? [{ space, shelf }] : [];
  });
}
/** The last pieces read, by all that is in them (as door-build.ts keeps its proofs): one look at Fronts asks many times over. */
const KEPT = 12;
const read = new WeakMap<StudioContext, Map<string, Parting[]>>();
function partingsOf(studioCtx: StudioContext, design: Design, widths: readonly number[]): Parting[] {
  const tall = doorSpaces(studioCtx, design, widths).filter(o => leafTooTall(doorHigh(studioCtx, design, o) - o.y0));
  if (!tall.length) return [];
  const known = read.get(studioCtx) ?? new Map<string, Parting[]>(), key = JSON.stringify(design);
  read.set(studioCtx, known);
  let found = known.get(key);
  if (!found) {
    known.set(key, found = findPartings(studioCtx, design, widths, tall));
    if (known.size > KEPT) known.delete(known.keys().next().value!);
  }
  return found;
}

/** `design` with these shelves made fixed ones, its doors kept as they were hung; and those of them that were. */
function parted(studioCtx: StudioContext, design: Design, partings: readonly Parting[]): PartedDesign {
  let next = design;
  const done = partings.filter(({ shelf }) => {
    const made = withShelfAcross(studioCtx, next, shelf);
    if ('lacks' in made) return false;
    next = made;
    return true;
  });
  if (!done.length) return { design, partings: [] };
  return { design: design.doors !== 'none' || design.fronts?.leaves ? { ...next, fronts: frontsKept(studioCtx, design, next).fronts } : next, partings: done };
}

/** The piece with every space too tall for one door parted at a shelf already in it (findPartings); a space no such shelf
 * parts stays as it is. The same design where nothing is to part. */
export const partedAtShelves = (studioCtx: StudioContext, design: Design, widths: readonly number[]): PartedDesign => parted(studioCtx, design, partingsOf(studioCtx, design, widths));

/** Whether the space `at` is in is too tall for one door and has a shelf in it two can meet at. */
export const partsAtShelf = (studioCtx: StudioContext, design: Design, widths: readonly number[], at: Pick<DoorOpening, 'bay' | 'row'>): boolean =>
  partingsOf(studioCtx, design, widths).some(({ space }) => space.bay === at.bay && space.row === at.row);

/** The key `key` (bay.row, or bay.row.leaf) of the piece as it is, on the piece as `partedAtShelves` gives it: a space parted in
 * two counts the ones over it in its bay on. Its lowest part, where it is the one parted. */
export function partedKey(studioCtx: StudioContext, design: Design, widths: readonly number[], key: string): string {
  const at = parseLeafKey(key), space = at && doorSpaces(studioCtx, design, widths).find(o => o.bay === at.bay && o.row === at.row);
  const [part] = space ? doorSpaces(studioCtx, partedAtShelves(studioCtx, design, widths).design, widths).filter(o => spaceStandsIn(o, space)).sort((a, b) => a.y0 - b.y0) : [];
  return part ? leafKey(part.bay, part.row, at!.leaf) : key;
}

/** The piece as its doors make it: its fronts, and its inside where a shelf was made a fixed one for them to meet at. */
export const withDoors = (design: Design, made: Exclude<DoorShapeResult, { readonly reason: string }>): Design =>
  ({ ...design, ...made.inside, doors: made.doors, fronts: made.fronts });

/** What `plan` makes of the piece's doors, planned with its shelves as `partedAtShelves` has them. Only the shelves a door
 * ends at are made fixed ones, and come with the doors (`inside`): every other stays its fitting's. */
export function planOnShelves(studioCtx: StudioContext, design: Design, widths: readonly number[], plan: (design: Design) => DoorShapeResult): DoorShapeResult {
  const { design: base, partings } = partedAtShelves(studioCtx, design, widths), made = plan(base);
  if ('reason' in made || !partings.length) return made;
  const hung = withDoors(base, made), doors = cabinetDoors(studioCtx, hung, widths).filter(d => d.of > 0);
  const met = partings.filter(({ space }) => doors.some(d => d.openings.filter(o => spaceStandsIn(o, space)).length === 1));
  if (met.length === partings.length) return { ...made, inside: { secs: hung.secs, dividers: hung.dividers } };
  const { secs, dividers } = parted(studioCtx, { ...design, doors: 'none', fronts: undefined }, met).design;
  return { ...made, fronts: frontsKept(studioCtx, hung, { ...hung, secs, dividers }).fronts ?? made.fronts, ...(met.length ? { inside: { secs, dividers } } : {}) };
}
