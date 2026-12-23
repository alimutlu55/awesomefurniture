import { WardrobePlanner } from '../../planner/wardrobe-planner.js';
import { createWardrobeGeometry } from '../wardrobe-geometry.js';
import { furnitureOffer } from '../../furniture-offer';
import { fittingFit } from '../../fitting-fit';
import { interiorFloorOf } from '../../wardrobe/carcass';
import { stretchStacks } from '../../wardrobe/drawer-stacks';
import { fittingHeightsOf } from '../../wardrobe/fitting-size-values';
import type { EditorDesign } from '../../../../design/domain/wardrobe/editor-design';
import { fitting, FITTINGS, type FittingDef, type FittingKind, hasTrait } from '../../../../design/domain/wardrobe/fittings';
import { railDropOf } from '../../wardrobe/interior-values';
import { openFloorsProblem } from '../../wardrobe/open-floor-rules';

import type { StudioContext } from '../../../../catalogue/domain/studio-context';
/**
 * A fitting that is too high for the person brought within reach, as a person would do it by hand: a drawer to the highest
 * place its top edge is low enough, into free room or changing places with what is under it; a rail down with its garments,
 * or changed for one that pulls down; an oven or a microwave with what it stands on, whose drawers give the height. Each gives the design as it would be, or nothing where the bay has no such place, so
 * what the Comfort check offers (engine/rules/comfort-reach.ts) is what the command does (application/commands/
 * comfort-commands.ts) and an agent's step. Heights are over the piece's inside floor, as a fitting's own `y` is. Centimetres.
 */
type Item = EditorDesign['secs'][number][number];
interface Rect { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number }

const EPS = .01;
const tenth = (cm: number) => Math.round(cm * 10) / 10;
const geometryOf = (studioCtx: StudioContext, design: EditorDesign) => createWardrobeGeometry(studioCtx, () => ({ ...design, sel: 0, item: -1, divider: -1, space: null }));
const across = (a: Rect, b: Rect) => a.x0 < b.x1 - EPS && b.x0 < a.x1 - EPS;
const meets = (a: Rect, b: Rect) => across(a, b) && a.y0 < b.y1 - EPS && b.y0 < a.y1 - EPS;

/** Where every fitting of a bay stands, over the inside floor. */
function placesIn(studioCtx: StudioContext, design: EditorDesign, bay: number): Rect[] {
  return (geometryOf(studioCtx, design).computeLayout(bay) as { x0: number; x1: number; relY0: number; relY1: number }[]).map(q => ({ x0: q.x0, x1: q.x1, y0: q.relY0, y1: q.relY1 }));
}

/** The design with bay `bay`'s fittings at `places`: one that would not come to stand there by itself is given its height. */
function stoodAt(studioCtx: StudioContext, design: EditorDesign, bay: number, places: readonly Rect[]): EditorDesign {
  let items = design.secs[bay]!.map((item, j) => ({ ...item, h: tenth(places[j]!.y1 - places[j]!.y0) }));
  const placed = () => ({ ...design, secs: design.secs.map((old, i) => i === bay ? items : old) });
  for (let pass = 0; pass <= items.length; pass++) {
    const now = placesIn(studioCtx, placed(), bay), off = items.findIndex((item, j) => Math.abs(now[j]!.y0 - places[j]!.y0) >= EPS && item.y !== places[j]!.y0);
    if (off < 0) break;
    items = items.map((item, j) => j === off || Number.isFinite(item.y) && Math.abs(now[j]!.y0 - places[j]!.y0) >= EPS ? { ...item, y: places[j]!.y0 } : item);
  }
  return placed();
}

/** Whether the bay holds together as it now is: nothing in anything else's place, under the top, on its floor. */
const holds = (studioCtx: StudioContext, design: EditorDesign, bay: number) =>
  geometryOf(studioCtx, design).sectionLayoutValid(bay) && !openFloorsProblem(studioCtx, design);

/** What stands in a bay besides its fittings: its loose boards, over the inside floor. */
function boardsIn(studioCtx: StudioContext, design: EditorDesign, bay: number): Rect[] {
  const geometry = geometryOf(studioCtx, design);
  return (geometry.sectionDividers(bay) as EditorDesign['dividers']).map(board => geometry.dividerRect(board) as Rect);
}

/** The highest free place under where fitting `j` stands, `h` high and no higher than `top`. */
function freePlace(places: readonly Rect[], boards: readonly Rect[], j: number, top: number): Rect | null {
  const here = places[j]!, h = here.y1 - here.y0, others = [...places.filter((_, k) => k !== j), ...boards].filter(q => across(q, here));
  const starts = [top - h, ...others.map(q => q.y0 - h)].filter(y => y >= -EPS && y <= top - h + EPS && y < here.y0 - EPS).sort((a, b) => b - a);
  const at = starts.map(y => ({ x0: here.x0, x1: here.x1, y0: Math.max(0, tenth(y - .04)), y1: Math.max(0, tenth(y - .04)) + h }));
  return at.find(place => others.every(q => !meets(place, q))) ?? null;
}

/** What is right under fitting `j`, as wide as it, with no board between them. */
function rightUnder(places: readonly Rect[], boards: readonly Rect[], j: number): number {
  const here = places[j]!, under = places.map((q, k) => ({ q, k })).filter(({ q, k }) => k !== j && across(q, here) && q.y1 <= here.y0 + EPS).sort((a, b) => b.q.y1 - a.q.y1);
  const next = under[0];
  if (!next || Math.abs(next.q.x0 - here.x0) > EPS || Math.abs(next.q.x1 - here.x1) > EPS) return -1;
  return boards.some(q => across(q, here) && q.y0 < here.y0 && q.y1 > next.q.y1) ? -1 : next.k;
}

/** Fitting `j` changed places with what is under it, again and again, until its top edge is at `top` or under it. What
 * goes up keeps its height and takes the room over it; a rail stays where it is and gives the room from under its
 * garments, down to the least they need. */
function changedPlaces(studioCtx: StudioContext, design: EditorDesign, bay: number, j: number, top: number): Rect[] | null {
  const items = design.secs[bay]!, boards = boardsIn(studioCtx, design, bay), places = placesIn(studioCtx, design, bay), geometry = geometryOf(studioCtx, design);
  while (places[j]!.y1 > top + EPS) {
    const k = rightUnder(places, boards, j);
    if (k < 0) return null;
    const here = places[j]!, under = places[k]!, h = here.y1 - here.y0, down = { ...here, y0: under.y0, y1: under.y0 + h };
    if (hasTrait(items[k]!.k, 'hanging')) {
      if (under.y1 - under.y0 - h < Math.min(under.y1 - under.y0, geometry.effectiveMin(items[k]!.k)) - EPS) return null;
      places[k] = { ...under, y0: under.y0 + h };
    } else places[k] = { ...under, y0: here.y1 - (under.y1 - under.y0), y1: here.y1 };
    places[j] = down;
  }
  return places;
}

/** A pull-out brought down until its top edge is at `top` or under it: to the highest place there is, garments shortened for
 * it only where there is no other. Nothing else that is pulled out goes over `top` that was under it. */
function pulloutLowered(studioCtx: StudioContext, design: EditorDesign, bay: number, j: number, top: number): EditorDesign | null {
  const items = design.secs[bay]!, places = placesIn(studioCtx, design, bay), free = freePlace(places, boardsIn(studioCtx, design, bay), j, top);
  const shortens = (way: readonly Rect[]) => way.some((q, k) => q.y1 - q.y0 < places[k]!.y1 - places[k]!.y0 - EPS);
  const ways = [free && places.map((q, k) => k === j ? free : q), changedPlaces(studioCtx, design, bay, j, top)].filter(way => way !== null)
    .filter(way => way.every((q, k) => k === j || !hasTrait(items[k]!.k, 'drawerBox') || q.y1 <= Math.max(top, places[k]!.y1) + EPS))
    .sort((a, b) => Number(shortens(a)) - Number(shortens(b)) || b[j]!.y0 - a[j]!.y0);
  return ways.map(way => stoodAt(studioCtx, design, bay, way)).find(next => holds(studioCtx, next, bay)) ?? null;
}

/** The least room worth leaving between two boards, one over the other: the lowest free space (drawings/manufacturing-rules/
 * board-slot.ts holds every piece to it). */
const LEAST_ROOM = fitting('void')!.min;
/** The highest top at `top` or under it that leaves what stands over fitting `j` either on it or a useful space over it. */
function clearOfSlot(places: readonly Rect[], boards: readonly Rect[], j: number, top: number): number {
  const here = places[j]!, over = Math.min(...[...places.filter((_, k) => k !== j), ...boards].filter(q => across(q, here) && q.y0 >= top - EPS).map(q => q.y0));
  return over - top > .1 && over - top < LEAST_ROOM ? tenth(over - LEAST_ROOM) : top;
}

/** A rail's fitting brought down until its top is at `top`, or as much lower as leaves no slot under the board over it:
 * whole where there is room under it, else shortened, never under what its garments need. */
function railLowered(studioCtx: StudioContext, design: EditorDesign, bay: number, j: number, most: number): EditorDesign | null {
  const item = design.secs[bay]![j]!, places = placesIn(studioCtx, design, bay), here = places[j]!, geometry = geometryOf(studioCtx, design);
  const top = clearOfSlot(places, boardsIn(studioCtx, design, bay), j, most);
  const h = here.y1 - here.y0, lowest = (geometry.itemYBounds(bay, j) as { lo: number }).lo, y0 = Math.max(lowest, tenth(top - h - .04));
  if (top - y0 < Math.min(h, geometry.holdsMin(item.k)) - EPS) return null;
  const next = stoodAt(studioCtx, design, bay, places.map((q, k) => k === j ? { ...here, y0, y1: Math.min(top, y0 + h) } : q));
  return holds(studioCtx, next, bay) ? next : null;
}

/** Within this over an appliance a loose board lies on it, and comes down with it. */
const LIES_ON = 2;
/** An appliance brought down until its top is at `top`, with what it stands on, in the same order: into the free room under
 * them, or as far as the drawers there give up of their height, sharing it as their fronts do. */
function applianceLowered(studioCtx: StudioContext, design: EditorDesign, bay: number, j: number, top: number): EditorDesign | null {
  const items = design.secs[bay]!, geometry = geometryOf(studioCtx, design), places = placesIn(studioCtx, design, bay), here = places[j]!, by = tenth(here.y1 - top + .04);
  const boards = (geometry.sectionDividers(bay) as EditorDesign['dividers']).filter(board => board.orientation === 'horizontal')
    .map(board => ({ board, place: geometry.dividerRect(board) as Rect })).filter(({ place }) => across(place, here));
  const under = [...places.map((place, k) => ({ k, place, board: null })), ...boards.map(({ board, place }) => ({ k: -1, place, board }))]
    .filter(({ k, place }) => k !== j && across(place, here) && place.y1 <= here.y0 + EPS).sort((a, b) => b.place.y1 - a.place.y1);
  const down = new Set<number>([j]), along = new Set(boards.filter(({ place }) => place.y0 >= here.y1 - EPS && place.y0 <= here.y1 + LIES_ON).map(({ board }) => board));
  let low = here.y0, giver = -1;
  for (const { k, place, board } of under) {
    if (low - place.y1 >= by) break;
    if (board) along.add(board);
    else if (hasTrait(items[k]!.k, 'drawerBox')) { giver = k; break; } else down.add(k);
    low = place.y0;
  }
  if (giver < 0 && low < by && !under.some(({ place }) => low - place.y1 >= by)) return null;
  const secs = giver < 0 ? design.secs : drawersGiving(studioCtx, design, bay, giver, by);
  if (!secs) return null;
  const gave = { ...design, secs }, now = placesIn(studioCtx, gave, bay);
  const next = { ...stoodAt(studioCtx, gave, bay, places.map((q, k) => down.has(k) ? { ...q, y0: q.y0 - by, y1: q.y1 - by } : now[k]!)),
    dividers: design.dividers.map(board => along.has(board) ? { ...board, y: tenth(board.y! - by) } : board) };
  return holds(studioCtx, next, bay) ? next : null;
}
/** The fittings once drawer `k` and those it shares its fronts with are `by` lower together; the drawer alone where no
 * other stands with it. */
function drawersGiving(studioCtx: StudioContext, design: EditorDesign, bay: number, k: number, by: number): EditorDesign['secs'] | null {
  const drawer = design.secs[bay]![k]!, shared = stretchStacks(studioCtx, design, one => one === drawer ? -by : 0);
  if (shared[bay] !== design.secs[bay]) return shared;
  const h = tenth(drawer.h - by);
  return h < fittingHeightsOf(design, drawer.k).min - EPS ? null : design.secs.map((list, i) => i === bay ? list.map(item => item === drawer ? { ...item, h } : item) : list);
}

/** Fittings `items` of bay `bay`, the lowest first, each brought down until its top is at `top` or under it. */
export function loweredFittings(studioCtx: StudioContext, design: EditorDesign, bay: number, items: readonly number[], top: number): EditorDesign | null {
  const places = placesIn(studioCtx, design, bay), limit = Math.floor(top * 10 + 1e-6) / 10;
  if (items.some(j => !places[j])) return null;
  let next: EditorDesign | null = design;
  for (const j of [...items].sort((a, b) => places[a]!.y0 - places[b]!.y0)) {
    if (!next) return null;
    if (placesIn(studioCtx, next, bay)[j]!.y1 <= limit + EPS) continue;
    const { k } = design.secs[bay]![j]!, lower = hasTrait(k, 'hanging') ? railLowered : fitting(k)?.works === 'hot' ? applianceLowered : pulloutLowered;
    next = lower(studioCtx, next, bay, j, limit);
  }
  return next === design ? null : next;
}

/** The rail of fitting `j`, over the piece's own foot. */
export const railHeight = (studioCtx: StudioContext, design: EditorDesign, bay: number, j: number): number =>
  tenth(placesIn(studioCtx, design, bay)[j]!.y1 + interiorFloorOf(studioCtx, design) - railDropOf(design));

/** The rail of fitting `j` changed for one that pulls down, in the same place: a kind the business offers that fits there,
 * its handle within `reach` (over the piece's own foot). The person who takes it wants one, so the piece takes them from
 * now on (`allowLift`, off until then). */
export function pullDownRail(studioCtx: StudioContext, design: EditorDesign, bay: number, j: number, reach: number): EditorDesign | null {
  const item = design.secs[bay]?.[j], here = placesIn(studioCtx, design, bay)[j];
  if (!item || !here || !hasTrait(item.k, 'fixedRail')) return null;
  const wants: EditorDesign = { ...design, profile: { ...design.profile, allowLift: true } }, geometry = geometryOf(studioCtx, wants), offer = furnitureOffer(studioCtx);
  const kind = (FITTINGS as readonly FittingDef[]).map(entry => entry.key as FittingKind).find(k => hasTrait(k, 'hanging') && !hasTrait(k, 'fixedRail') && offer.offersFitting(k)
    && fittingFit(studioCtx, wants, k, bay, here.x1 - here.x0).ok && geometry.itemFeasible(k, here.x1 - here.x0) && item.h >= geometry.effectiveMin(k) - EPS && item.h <= geometry.effectiveMax(k) + EPS);
  if (!kind) return null;
  const { front: _front, ...kept } = item, changed: Item = { ...geometry.newItem(kind, item.h), ...kept, k: kind };
  if (!WardrobePlanner.accessInfo(changed as never, here.y0 + interiorFloorOf(studioCtx, design), { ...wants.profile, reach } as never).withinReach) return null;
  const next = { ...wants, secs: design.secs.map((items, i) => i === bay ? items.map((it, k) => k === j ? changed : it) : items) };
  return holds(studioCtx, next, bay) ? next : null;
}
