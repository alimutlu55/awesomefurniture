import type { FrontStyle, FrontTypeKey, LeafHandleOverride } from '../../../design/domain/wardrobe/front-settings';
import type { EditorDesign, EditorItem } from '../../../design/domain/wardrobe/editor-design';
import { getDecor } from '../../../catalogue/domain/materials/decor-catalog';
import { plinthOf } from '../wardrobe/carcass';
import { wardrobePanelThickness } from '../wardrobe/carcass';
import { interiorFloorOf } from '../wardrobe/carcass';
import { railDropOf } from '../wardrobe/interior-values';
import { cabinetDoorLeaves } from '../wardrobe/door-layout';
import { doorFit, leafClamped } from '../wardrobe/door-fit';
import { doorTop } from '../wardrobe/door-leaf';
import { leafKey } from '../wardrobe/front-styles';
import { slidingLeaves, type SlidingLeaf } from '../wardrobe/sliding-doors';
import { fitting, hasTrait, kitchenFrontOpening, ownsFront, type FrontOpening } from '../../../design/domain/wardrobe/fittings';
import { createWardrobeGeometry } from '../geometry/wardrobe-geometry.js';
import { itemHingeSide, type cornerPulloutGeometry } from '../kitchen/kitchen-fronts';
import { fittingFrontSpaces, hangsItsFront, spaceFrontType, spaceSettings, spacesOf, type FittingFrontSpace } from '../kitchen/fitting-fronts';
import { clipToFaceWidths, fixedTopFronts, kitchenItemFrontRect } from '../kitchen/owned-fronts';
import type { CargoPullout } from '../kitchen/cargo-pullout';
import { furnitureTraits } from '../../../design/domain/furniture/furniture-traits';
import { frontOwn } from '../wardrobe/made-fronts';
import { FRONT_TYPES, fittingFrontType, type FrontMotionKind } from '../wardrobe/front-types';
import { type FaceWidth } from '../kitchen/corner-widths';
import { derivedOf } from '../../../kit/domain/drawings/derive-once';
import { kitchenFittingFronts, type FittingFront, type FrontBay, type FrontLists } from './kitchen-piece-fronts';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** Whether a piece's fittings show their own fronts over its carcass (FurnitureModule.fittingFronts): a kitchen unit's. */
export const overlaysFronts = (design: Pick<EditorDesign, 'product'>) => furnitureTraits(design).fittingFronts === 'overlay';
type Geometry = ReturnType<typeof createWardrobeGeometry>;
interface Box { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number }
/** A front as the drawings show it: how it opens, the side its hinges are on, and an appliance's name. */
export interface Front extends Box {
  readonly opens: FrontOpening | 'open';
  /** Its type in the front type registry (front-types.ts): what moves it, hangs it, cuts it and handles it. Null: an
   * opening with no front (an open shelf). */
  readonly type: FrontTypeKey | null;
  readonly hinge?: 'left' | 'right' | undefined;
  readonly label?: string | undefined;
  /** What it is called in the cutting list ("Cupboard door", "Drawer front"). */
  readonly name: string;
  /** A pull-out front with nothing built behind it in Make: its fitting pulls out on its own hardware (B80: the basket). */
  readonly drawerBox?: false | undefined;
  /** How far the set behind it brings it out, cm, where the set's maker says (waste bins come all the way out); absent: as
   * far as its runners or slides do. */
  readonly pullsOut?: number | undefined;
  /** The appliance's own front (an oven): nothing is cut for it. */
  readonly own?: boolean | undefined;
  readonly installation?: boolean | undefined;
  /** The part of a front the row round the corner stands before: a fixed panel of it, cut on its own. */
  readonly covered?: true | undefined;
  /** A wardrobe door: how many leaves hang side by side in its opening. */
  readonly of?: number | undefined;
  /** The hinge set for it (HINGES); absent: chosen for it (hingeFor). */
  readonly hingeKind?: string | undefined;
  /** A blind-corner door leaf: takes the corner hinge rule. */
  readonly corner?: boolean | undefined;
  /** A kitchen fitting's front: the fitting it belongs to, its bay and its index there. */
  readonly item?: readonly [number, number] | undefined;
  /** A wardrobe door: its bay. */
  readonly bay?: number | undefined;
  /** A false front: the bay whose top it closes (`DesignFronts.fixedTop`). */
  readonly fixedTop?: number | undefined;
  /** Its key in the fronts model (front-styles.ts leafKey: `bay.row`, or `bay.row.leaf` for one of several leaves): a unit
   * door's, and the front a fitting hangs on the carcass (a fridge's door, a flap, a blind corner's door and blind panel, a
   * cover). Its own settings (type, hinge side, decor, style, handle) are kept under it. Absent: a front its fitting
   * carries (a drawer's, an appliance's own face). */
  readonly leaf?: string | undefined;
  /** Its own decor, when it has one: a wardrobe door's (front-styles LeafSettings.decor), a kitchen fitting's front's
   * (the fitting's `decor`, itemFrontTools). */
  readonly decorId?: string | undefined;
  /** Its own style, when it has one: a hung front's (front-styles LeafSettings.style), a carried one's (its fitting's `style`). */
  readonly style?: FrontStyle | undefined;
  /** Its own handle, when it has one, kept as its style is. */
  readonly handle?: LeafHandleOverride | undefined;
  /** A wardrobe door clamped at its edge (leafClamped: a pane of glass or mirror): clamp hinges, nothing bored. */
  readonly glass?: boolean | undefined;
  /** A sliding door leaf (opens 'slide'): its track, depth, grip and panels (sliding-doors.ts). */
  readonly sliding?: SlidingLeaf | undefined;
}
/** What is inside, behind the fronts: fittings and boards, rails, a cupboard's shelves, and the bins on a waste pull-out. */
export interface Inside extends Box { readonly kind: 'box' | 'rail' | 'shelf' | 'bin' }
/** A blind-corner pull-out mechanism inside a kitchen bay: its blind panel, hinged door, pivot post and swing-out trays. */
export type CornerPullout = ReturnType<typeof cornerPulloutGeometry> & {
  readonly bayIndex: number;
  readonly cx: number;
  readonly y0: number;
  readonly sw: number;
  readonly hh: number;
  readonly doorSide: 'left' | 'right';
  readonly blind: { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number };
  readonly door: { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number; readonly hinge: 'left' | 'right' };
};
/** A cargo pull-out system inside a kitchen bay: its vertical frame, wire or solid baskets, runners and front brackets. */
export type CargoPulloutDetail = CargoPullout & {
  readonly bayIndex: number;
  readonly cx: number;
  readonly y0: number;
  readonly sw: number;
  readonly hh: number;
};

export interface PiecefrontsResult {
  readonly fronts: readonly Front[];
  readonly inside: readonly Inside[];
  readonly covered: boolean;
  readonly cornerPullouts: readonly CornerPullout[];
  readonly cargoPullouts: readonly CargoPulloutDetail[];
  readonly invalidFridgeSplit?: boolean;
}

/** What is inside a wardrobe's bay, over which its doors hang: each fitting, a hanging one's rail after it, then the loose
 * boards. */
function wardrobeBayInside(design: EditorDesign, geometry: Geometry, bay: FrontBay): Inside[] {
  const out: Inside[] = [], railDrop = railDropOf(design), floor = geometry.interiorFloor();
  for (const [j, pos] of bay.layout.entries()) {
    const x0 = bay.left + pos.off, x1 = bay.left + pos.off + pos.w;
    out.push({ kind: 'box', x0, x1, y0: pos.y0, y1: pos.y1 });
    if (hasTrait(design.secs[bay.index]![j]!.k, 'hanging')) out.push({ kind: 'rail', x0, x1, y0: pos.y1 - railDrop, y1: pos.y1 - railDrop });
  }
  for (const d of geometry.sectionDividers(bay.index)) {
    const r = geometry.visibleRect(d);
    out.push({ kind: 'box', x0: bay.left + r.x0, x1: bay.left + r.x1, y0: floor + r.y0, y1: floor + r.y1 });
  }
  return out;
}
/** A kitchen unit's shelves are its loose shelf boards: drawn as a shelf line behind the doors. */
function bayShelves(geometry: Geometry, bay: FrontBay): Inside[] {
  return geometry.sectionDividers(bay.index).filter(d => d.orientation === 'horizontal').map((d): Inside => {
    const r = geometry.visibleRect(d), y = geometry.interiorFloor() + (r.y0 + r.y1) / 2;
    return { kind: 'shelf', x0: bay.left + r.x0, x1: bay.left + r.x1, y0: y, y1: y };
  });
}
/** The front of fitting `index` of a kitchen unit's bay (one that ownsFront): where it is, what moves it, whose it is.
 * `openings`: the ones the unit's hung fronts close (kitchen/fitting-fronts.ts). */
function fittingFrontOf(studioCtx: StudioContext, design: EditorDesign, bay: FrontBay, index: number, openings: readonly FittingFrontSpace[]): FittingFront {
  const item = design.secs[bay.index]![index]!, def = fitting(item.k)!, pos = bay.layout[index]!, rect = kitchenItemFrontRect(studioCtx, design, bay.left, pos, item.h);
  // A hung front (a fridge's door, a flap, a blind corner's, a cover) is its opening's: its type and hinge side are
  // set there (fronts.leaves); a carried one is its fitting's own.
  const hung = hangsItsFront(item.k), spaces = hung ? spacesOf(studioCtx, design, bay.index, index, openings) : [];
  const set = hung ? spaceSettings(studioCtx, design, spaces[0]!).hinge : item.hinge, type = hung ? spaceFrontType(studioCtx, design, spaces[0]!) : fittingFrontType(item.k);
  const opens = (hung ? FRONT_TYPES[type!].opens : kitchenFrontOpening(item.k)) ?? 'open', label = hasTrait(item.k, 'appliance') ? def.zone.label : undefined;
  const name = (def.kitchen?.label ?? def.zone.label ?? def.name) + (opens === 'side' ? ' door' : ' front');
  // A front cut from board in its own decor (the Material tool on the chosen fitting, itemFrontTools).
  const look = { item: [bay.index, index] as const, ...(item.decor && itemFrontTools(design, item).ownDecor ? { decorId: item.decor } : {}), ...(carriesFront(design, item) ? frontOwn(item) : {}) };
  return { item, bay, index, pos, cx: bay.left + pos.off + pos.w / 2, rect, spaces, hinge: itemHingeSide({ k: item.k, ax: item.ax, hinge: set }, design), explicit: !!(set ?? design.doorHang),
    about: { opens, type, label, name, own: !!def.ownFront }, look };
}
/** Whether the piece's fridge split is past the front of this fitting, which splits there: the usual split is drawn instead. */
const splitsPastItsFront = (design: EditorDesign, { item, rect }: FittingFront) =>
  hasTrait(item.k, 'splitDoor') && !!design.fridgeSplit && design.fridgeSplit >= rect.y1 - rect.y0;
/** Doors: each door space's leaves (cabinetDoorLeaves), single leaves hinged nearer the piece's end unless set; on a
 * kitchen unit over the spaces its fittings' own fronts leave (door-layout.ts doorSpaces). */
function doorFronts(studioCtx: StudioContext, design: EditorDesign, widths: readonly number[]): Front[] {
  return cabinetDoorLeaves(studioCtx, design, widths).map((a): Front => {
    const set = { ...(a.hingeKind ? { hingeKind: a.hingeKind } : {}), ...(a.decorId ? { decorId: a.decorId } : {}), ...(a.style ? { style: a.style } : {}), ...(a.handle ? { handle: a.handle } : {}) };
    const type = a.type ?? 'hinged';
    return { x0: a.x0, x1: a.x1, y0: a.y0, y1: a.y1, opens: FRONT_TYPES[type].opens ?? 'side', type, hinge: a.hinge, name: type === 'hinged' ? 'Door' : FRONT_TYPES[type].name, of: a.of, bay: a.bay, leaf: leafKey(a.bay, a.row, a.leaf),
      glass: leafClamped(studioCtx, design, a), ...set };
  });
}
/** The fixed fronts at the top of a kitchen unit's bays (owned-fronts.ts fixedTopFronts): a sink's, over its bowl. */
const falseFronts = (studioCtx: StudioContext, design: EditorDesign): Front[] =>
  fixedTopFronts(studioCtx, design).map(({ bay, ...at }): Front => ({ ...at, opens: 'fixed', type: 'fixed', name: 'False front', fixedTop: bay }));
/** Sliding doors: the leaves running across the whole front (sliding-doors.ts); no opening has a door of its own then. */
const slidingFronts = (studioCtx: StudioContext, design: EditorDesign): Front[] => slidingLeaves(studioCtx, design).map((l): Front => ({
  x0: l.x0, x1: l.x1, y0: l.y0, y1: l.y1, opens: 'slide', type: 'sliding', name: 'Sliding door', of: l.of,
  ...(l.decorId ? { decorId: l.decorId } : {}), glass: l.panels.every(p => isGlassDecor(studioCtx, p.decorId)), sliding: l }));

/**
 * A piece's fronts and what is behind them, centimetres from its left face and its bottom. A wardrobe with doors:
 * its door leaves, hinged on the side nearer its end, over its fittings, shelves, partitions and rails. An open
 * wardrobe: those fittings, nothing over them. A kitchen unit: each fitting's own front where it is built (overlay
 * fronts), a wide door as two leaves, a tall fridge as fridge over freezer, with the cupboards' shelves behind.
 * A drawing or a check asks for one piece's a dozen times: read once a pass (derive-once.ts) for one face, and frozen.
 */
export function piecefronts(studioCtx: StudioContext, design: EditorDesign, faceWidths: readonly FaceWidth[] = []): PiecefrontsResult {
  return derivedOf('fronts ' + JSON.stringify(faceWidths), design, () => {
    const read = readFronts(studioCtx, design, faceWidths);
    for (const list of [read.fronts, read.inside, read.cornerPullouts, read.cargoPullouts]) Object.freeze(list).forEach(front => Object.freeze(front));
    return Object.freeze(read);
  });
}
function readFronts(studioCtx: StudioContext, design: EditorDesign, faceWidths: readonly FaceWidth[]): PiecefrontsResult {
  const geometry = createWardrobeGeometry(studioCtx, () => design), widths = geometry.widths();
  const found: FrontLists = { fronts: [], inside: [], cornerPullouts: [], cargoPullouts: [] }, overlay = overlaysFronts(design), stock = wardrobePanelThickness(studioCtx, design);
  const openings = overlay ? fittingFrontSpaces(studioCtx, design, widths) : [];
  let invalidFridgeSplit = false, left = stock;
  widths.forEach((sw, index) => {
    const bay: FrontBay = { index, left, layout: geometry.computeLayout(index) };
    if (overlay) {
      for (const j of bay.layout.keys()) {
        // A fitting that is only an inside (shelves, a sink) shows no front: the unit's door closes it (doorSpaces).
        if (!ownsFront(design.secs[index]![j]!.k)) continue;
        const front = fittingFrontOf(studioCtx, design, bay, j, openings);
        if (splitsPastItsFront(design, front)) invalidFridgeSplit = true;
        kitchenFittingFronts(studioCtx, design, front, faceWidths, found);
      }
      found.inside.push(...bayShelves(geometry, bay));
    } else {
      found.inside.push(...wardrobeBayInside(design, geometry, bay));
      // The partition beside it, up to the top.
      if (index < widths.length - 1) found.inside.push({ kind: 'box', x0: left + sw, x1: left + sw + stock, y0: interiorFloorOf(studioCtx, design), y1: Infinity });
    }
    left += sw + stock;
  });
  const covered = design.doors !== 'none', { fronts, inside, cornerPullouts, cargoPullouts } = found;
  if (covered) fronts.push(...doorFronts(studioCtx, design, widths), ...slidingFronts(studioCtx, design));
  fronts.push(...falseFronts(studioCtx, design));
  const installed = overlay ? clipToFaceWidths(fronts, faceWidths, doorFit(studioCtx, design).reveal) : fronts;
  if (overlay) for (const s of faceWidths.filter(s => s.strip)) installed.push({ x0: s.from, x1: s.to,
    y0: plinthOf(design), y1: design.h, opens: 'fixed', type: 'fixed', installation: true, name: 'Corner installation strip' });
  return { fronts: installed, inside, covered, cornerPullouts, cargoPullouts, ...(invalidFridgeSplit ? { invalidFridgeSplit: true } : {}) };
}

/** The front hung on the carcass under `key` in the fronts model (a unit door's leaf, a fitting's hung front), or undefined. */
export const hungFrontAt = (studioCtx: StudioContext, design: EditorDesign, key: string, faceWidths: readonly FaceWidth[] = []) =>
  piecefronts(studioCtx, design, faceWidths).fronts.find(f => f.leaf === key);
/** The face of the door chosen under `key`, hung (`bay.row.leaf`) or sliding (`sliding:N`), from the piece's left side and
 * the floor, as it is cut: one that runs up to the piece's top stops a gap under it (doorTop). Undefined: no such door. */
export function doorFace(studioCtx: StudioContext, design: EditorDesign, key: string): Box | undefined {
  const of = key.startsWith('sliding:') ? slidingLeaves(studioCtx, design)[Number(key.slice('sliding:'.length))] : hungFrontAt(studioCtx, design, key);
  if (!of) return undefined;
  const { x0, x1, y0, y1 } = of;
  return { x0, x1, y0, y1: Number.isFinite(y1) ? y1 : Math.max(...doorTop(studioCtx, design, x0, x1).map(p => p.y)) };
}

const isGlassDecor = (studioCtx: StudioContext, id: string) => { try { return getDecor(studioCtx, id).category === 'glass_mirror'; } catch { return false; } };

/**
 * What a chosen fitting's front can do in the editor, read from the fitting registry: which side its door hangs on or its
 * handle is pulled from (`side`: a `sideHandle` fitting, 'door' when its front swings on hinges, 'handle' when it pulls
 * out), and whether its front is cut from board and so may take a decor of its own (`ownDecor`: a wardrobe drawer's inner
 * front; every kitchen front the cutting list cuts, not an appliance's own front nor an open shelf's opening).
 */
export interface ItemFrontTools {
  readonly side?: 'door' | 'handle' | undefined;
  readonly ownDecor: boolean;
}
export function itemFrontTools(design: Pick<EditorDesign, 'product'>, it: Pick<EditorItem, 'k'>): ItemFrontTools {
  const def = fitting(it.k), opens = kitchenFrontOpening(it.k);
  // A door of the unit is a leaf with the leaf's own tools (front-actions.ts); a fitting's own side is a pull-out's: the
  // pantry's handle, the blind corner's door on its mechanism.
  const side = hasTrait(it.k, 'sideHandle') && hasTrait(it.k, 'pullout') ? opens === 'side' ? 'door' as const : 'handle' as const : undefined;
  const ownDecor = overlaysFronts(design) ? !!def && !def.ownFront && (opens ?? 'open') !== 'open' : !!def?.innerFront;
  return { ...(side ? { side } : {}), ownDecor };
}

/** Whether a fitting carries a front of its own, cut from board, that takes a style and handle of its own: a drawer's, a
 * pull-out's, a dishwasher's. A front hung on the carcass (a fridge's door) keeps them on its opening (`fronts.leaves`). */
export const carriesFront = (design: Pick<EditorDesign, 'product'>, it: Pick<EditorItem, 'k'>): boolean =>
  itemFrontTools(design, it).ownDecor && !(overlaysFronts(design) && hangsItsFront(it.k));

/** How many door leaves a kitchen fitting's front hangs as (a wide cupboard's pair: two), none when it has no door. */
export const itemDoorLeaves = (studioCtx: StudioContext, design: EditorDesign, bay: number, index: number) =>
  piecefronts(studioCtx, design).fronts.filter(f => f.opens === 'side' && f.item?.[0] === bay && f.item[1] === index).length;

/** How a front moves as it opens: its type's motion (front-types.ts FRONT_TYPES). A fixed panel, an opening and an
 * appliance's own face (an oven's) do not move. Make (front-motions.ts frontMotions) and the editor both read it. */
export type { FrontMotionKind };
export const frontMotionKind = (f: Pick<Front, 'type'>): FrontMotionKind | null => f.type ? FRONT_TYPES[f.type].motion : null;
/** How a kitchen fitting's own front moves (frontMotionKind), null when it has none that moves. */
export const kitchenFrontMotion = (kind: string | undefined) => frontMotionKind({ type: fittingFrontType(kind) });
/** Whether a kitchen fitting's front swings open on its hinges: a side-hung front cut from board (a blind corner's door,
 * a fridge's door), not an appliance's own face (a washer's). The fronts Make swings (front-motions.ts frontMotions). */
export const kitchenFrontSwings = (kind: string | undefined) => kitchenFrontMotion(kind) === 'swing';
/** Whether a piece has a front that opens (frontMotionKind): a door, a flap, a drop-down door, a sliding door, or a
 * drawer or pull-out. A piece whose only fronts are appliances' own faces (an oven, a microwave, a hood) or fixed panels has
 * none. The editor's Open / close reads it. */
export const opensAFront = (studioCtx: StudioContext, design: EditorDesign) => design.secs.some(sec => sec.some(it => hasTrait(it.k, 'pullout')))
  || piecefronts(studioCtx, design).fronts.some(f => frontMotionKind(f) !== null);

/** Whether a cut board is this front: the same rectangle on the face, to the millimetre or so. A drawer front behind a
 * door is not the door (it lies within it). A door that runs up to the top has no finite top here, so its top is not
 * compared; the board's own top is the real one. What a fitting stands behind it (`kind`: a drawer's front, a shoe tray's)
 * is never that door, though it starts at the same foot and is as wide where the door stands inside the carcass. */
export const isFrontBoard = (f: Box, b: Box & { readonly kind?: string | undefined }) => Math.abs(f.x0 - b.x0) < .3 && Math.abs(f.x1 - b.x1) < .3 && Math.abs(f.y0 - b.y0) < .3
  && (Math.abs(f.y1 - b.y1) < .3 || !Number.isFinite(f.y1) && b.kind === undefined);
