import type { EditorDesign, EditorItem } from '../wardrobe/editor-design';
import { getDecor } from '../materials/decor-catalog';
import { plinthOf } from '../wardrobe/carcass';
import { wardrobePanelThickness } from '../wardrobe/carcass';
import { interiorFloorOf } from '../wardrobe/carcass';
import { railDropOf } from '../wardrobe/interior-values';
import { cabinetDoorLeaves } from '../wardrobe/door-layout';
import { doorFit, leafClamped } from '../wardrobe/door-fit';
import { leafKey, resolveFronts, type FrontStyle, type LeafHandleOverride } from '../wardrobe/front-styles';
import { slidingLeaves, type SlidingLeaf } from '../wardrobe/sliding-doors';
import { fitting, hasTrait, kitchenFrontOpening, ownsFront, type FrontOpening } from '../wardrobe/fittings';
import { createWardrobeGeometry } from '../geometry/wardrobe-geometry.js';
import { cornerDoorSide, cornerFrontSplit, cornerPulloutGeometry, hingedLeaves, itemHingeSide } from '../kitchen/kitchen-fronts';
import { cornerDoorSideAt, fittingFrontSpaces, hangsItsFront, spaceFrontType, spaceSettings, spacesOf } from '../kitchen/fitting-fronts';
import { clipToFaceWidths, kitchenItemFrontRect } from '../kitchen/owned-fronts';
import { cargoPulloutGeometry, type CargoPullout } from '../kitchen/cargo-pullout';
import { isTallCargo } from '../kitchen/cargo-sizes';
import { onCargoFrame, pulloutRoomOf } from '../kitchen/kitchen-seats';
import { furnitureTraits } from '../furniture/furniture-traits';
import { frontOwn } from '../wardrobe/made-fronts';
import { FRONT_TYPES, fittingFrontType, type FrontMotionKind, type FrontTypeKey } from '../wardrobe/front-types';
import { type FaceWidth } from '../kitchen/corner-widths';
import { setTravel, wasteBinsBody } from '../fit/waste-bins-body';
import { setIn } from '../wardrobe/fitting-sets';

import type { StudioContext } from '../catalog/studio-context';
/** Whether a piece's fittings show their own fronts over its carcass (FurnitureModule.fittingFronts): a kitchen unit's. */
export const overlaysFronts = (design: Pick<EditorDesign, 'product'>) => furnitureTraits(design).fittingFronts === 'overlay';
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
  /** A wardrobe door: the bay it closes. */
  readonly bay?: number | undefined;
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
  readonly fronts: Front[];
  readonly inside: Inside[];
  readonly covered: boolean;
  readonly cornerPullouts: CornerPullout[];
  readonly cargoPullouts: CargoPulloutDetail[];
  readonly invalidFridgeSplit?: boolean;
}

/**
 * A piece's fronts and what is behind them, centimetres from its left face and its bottom. A wardrobe with doors:
 * its door leaves, hinged on the side nearer its end, over its fittings, shelves, partitions and rails. An open
 * wardrobe: those fittings, nothing over them. A kitchen unit: each fitting's own front where it is built (overlay
 * fronts), a wide door as two leaves, a tall fridge as fridge over freezer, with the cupboards' shelves behind.
 */
export function piecefronts(studioCtx: StudioContext, design: EditorDesign, faceWidths: readonly FaceWidth[] = []): PiecefrontsResult {
  // The rules read a design being edited; nothing is selected in a drawing.
  const editing = { ...design, sel: 0, item: -1, divider: -1, space: null }, geometry = createWardrobeGeometry(studioCtx, () => editing), widths = geometry.widths();
  const fronts: Front[] = [], inside: Inside[] = [], cornerPullouts: CornerPullout[] = [], cargoPullouts: CargoPulloutDetail[] = [], overlay = overlaysFronts(design);
  let invalidFridgeSplit = false;
  const stock = wardrobePanelThickness(studioCtx, design), railDrop = railDropOf(design);
  // The openings the fittings' hung fronts close, in the fronts model (kitchen/fitting-fronts.ts).
  const fittingSpaces = overlay ? fittingFrontSpaces(studioCtx, design, widths) : [];
  let bayL = stock;
  widths.forEach((sw, i) => {
    for (const [j, pos] of geometry.computeLayout(i).entries()) {
      const it = design.secs[i]![j]!, def = fitting(it.k)!, cx = bayL + pos.off + pos.w / 2;
      if (!overlay) {
        inside.push({ kind: 'box', x0: bayL + pos.off, x1: bayL + pos.off + pos.w, y0: pos.y0, y1: pos.y1 });
        if (hasTrait(it.k, 'hanging')) inside.push({ kind: 'rail', x0: bayL + pos.off, x1: bayL + pos.off + pos.w, y0: pos.y1 - railDrop, y1: pos.y1 - railDrop });
        continue;
      }
      // A fitting that is only an inside (shelves, a sink) shows no front: the unit's door closes it (doorSpaces).
      if (!ownsFront(it.k)) continue;
      const r = kitchenItemFrontRect(studioCtx, design, bayL, pos, it.h);
      if (hasTrait(it.k, 'splitDoor') && design.fridgeSplit && design.fridgeSplit >= r.y1 - r.y0) invalidFridgeSplit = true;
      // A hung front (a fridge's door, a flap, a blind corner's, a cover) is its opening's: its type and hinge side are
      // set there (fronts.leaves); a carried one is its fitting's own.
      const hung = hangsItsFront(it.k), spaces = hung ? spacesOf(studioCtx, design, i, j, fittingSpaces) : [], set = hung ? spaceSettings(studioCtx, design, spaces[0]!).hinge : it.hinge;
      const type = hung ? spaceFrontType(studioCtx, design, spaces[0]!) : fittingFrontType(it.k);
      const opens = (hung ? FRONT_TYPES[type!].opens : kitchenFrontOpening(it.k)) ?? 'open', label = hasTrait(it.k, 'appliance') ? def.zone.label : undefined, own = !!def.ownFront;
      const name = (def.kitchen?.label ?? def.zone.label ?? def.name) + (opens === 'side' ? ' door' : ' front'), hinge = itemHingeSide({ k: it.k, ax: it.ax, hinge: set }, design);
      const explicit = !!(set ?? design.doorHang);
      // A front cut from board in its own decor (the Material tool on the chosen fitting, itemFrontTools).
      const decor = { item: [i, j] as const, ...(it.decor && itemFrontTools(design, it).ownDecor ? { decorId: it.decor } : {}), ...(carriesFront(design, it) ? frontOwn(it) : {}) };
      // A hung front is its opening's leaf: its key, and the decor, style and handle set on it there.
      const leafOf = (studioCtx: StudioContext, row: number, leaf?: number) => hungLeaf(studioCtx, design, leafKey(i, row, leaf));
      const row = spaces[0]?.row;
      if (hasTrait(it.k, 'blindCorner')) {
        let doorSide = hung ? cornerDoorSideAt(studioCtx, design, spaces[0]!) : cornerDoorSide(it);
        let { blind, door } = cornerFrontSplit(r.x0, r.x1, hinge, doorSide);
        if (faceWidths.some(s => s.strip)) {
          const hidden = faceWidths.find(s => s.covered)!, open = faceWidths.find(s => !s.covered && !s.strip)!;
          if (hidden && open) {
            doorSide = open.from < hidden.from ? 'left' : 'right';
            const cornerHinge = explicit ? hinge : (doorSide === 'left' ? 'right' : 'left');
            blind = { x0: hidden.from, x1: hidden.to }; door = { x0: open.from, x1: open.to, hinge: cornerHinge };
          }
        }
        const mech = cornerPulloutGeometry(cx, pos.y0, pos.w, it.h, design.d, blind, doorSide);
        if (faceWidths.some(s => s.strip)) {
          for (const s of faceWidths) fronts.push({ x0: Math.max(r.x0, s.from), x1: Math.min(r.x1, s.to), y0: r.y0, y1: r.y1,
            opens: s.covered || s.strip ? 'fixed' : 'side', type: s.covered || s.strip ? 'fixed' : 'hinged', hinge: door.hinge, corner: true,
            ...(s.strip ? { installation: true } : { ...decor, ...(row === undefined ? {} : leafOf(studioCtx, row, cornerLeaf(doorSide, !!s.covered))) }),
            name: s.strip ? 'Corner installation strip' : s.covered ? 'Corner blind panel' : 'Corner pull-out door' });
        } else {
          const at = (blindOne: boolean) => row === undefined ? {} : leafOf(studioCtx, row, cornerLeaf(doorSide, blindOne));
          fronts.push({ ...blind, y0: r.y0, y1: r.y1, opens: 'fixed', type: 'fixed', name: 'Corner blind panel', ...decor, ...at(true) });
          fronts.push({ ...door, y0: r.y0, y1: r.y1, opens: 'side', type: 'hinged', name: 'Corner pull-out door', corner: true, ...decor, ...at(false) });
        }
        inside.push({ kind: 'box', x0: mech.post.x0, x1: mech.post.x1, y0: mech.post.y0, y1: mech.post.y1 });
        for (const t of mech.trays) {
          inside.push({ kind: 'box', x0: t.rail.x0, x1: t.rail.x1, y0: t.base.y0, y1: t.rail.y1 });
          inside.push({ kind: 'shelf', x0: t.base.x0, x1: t.base.x1, y0: t.base.y1, y1: t.base.y1 });
        }
        cornerPullouts.push({ ...mech, bayIndex: i, cx, y0: pos.y0, sw: pos.w, hh: it.h, doorSide, blind: { ...blind, y0: r.y0, y1: r.y1 }, door: { ...door, y0: r.y0, y1: r.y1 } });
      } else if (onCargoFrame(it.k)) {
        const room = pulloutRoomOf(studioCtx, design, i, j, geometry.computeLayout(i));
        const mech = cargoPulloutGeometry(cx, room.y0, pos.w, room.y1 - room.y0, design.d, {
          tiers: it.tiers,
          basketStyle: it.basketStyle,
          mount: it.cargoMount,
          isTall: isTallCargo(it.h),
        });
        cargoPullouts.push({ ...mech, bayIndex: i, cx, y0: pos.y0, sw: pos.w, hh: it.h });
        fronts.push({ ...r, opens, type, label, name, own, ...decor });
        inside.push({ kind: 'box', x0: cx - mech.basketW / 2, x1: cx + mech.basketW / 2, y0: pos.y0, y1: pos.y0 + it.h });
      } else if (opens === 'side') {
        // A hung front is a door over each of its openings (a split fridge's freezer door below its fridge door); any other
        // side-hung front of its own is one door.
        const rows = hung ? spaces.map(q => [q.y0, q.y1, q.row] as const) : [[r.y0, r.y1, undefined] as const];
        const spans = faceWidths.some(s => s.strip || s.covered) ? faceWidths.filter(s => !s.strip) : [{ from: r.x0, to: r.x1, covered: false }];
        for (const [y0, y1, at] of rows) for (const s of spans) {
          const a = Math.max(r.x0, s.from), b = Math.min(r.x1, s.to);
          if (b - a <= 1e-7) continue;
          if (s.covered) fronts.push({ x0: a, x1: b, y0, y1, opens: 'fixed', type: 'fixed', name: 'Corner return panel', covered: true, ...decor });
          else {
            const leaves = hingedLeaves(a, b, hinge, explicit);
            leaves.forEach((leaf, n) => fronts.push({ ...leaf, y0, y1, opens, type, label, name, own, ...decor,
              ...(at === undefined ? {} : leafOf(studioCtx, at, leaves.length > 1 ? n : undefined)) }));
          }
        }
      // A pull-out on its own hardware, not on drawer runners (B80: the laundry basket on its runners): no box is built behind it.
      } else {
        const set = setIn(studioCtx, design, it, pos.w, it.h)?.set, x0 = bayL + pos.off;
        const body = set && wasteBinsBody(set, { x0, x1: x0 + pos.w, floor: pos.y0, depth: design.d });
        for (const s of body?.moving ?? []) if (s.name === 'Bin') inside.push({ kind: 'bin', x0: s.x0, x1: s.x1, y0: s.y0, y1: s.y1 });
        fronts.push({ ...r, opens, type, label, name, own, ...decor, ...(row === undefined ? {} : leafOf(studioCtx, row)),
          ...(opens === 'pull' && !def.hardware?.includes('runners') ? { drawerBox: false as const } : {}), ...(set ? { pullsOut: setTravel(set) } : {}) });
      }
    }
    if (!overlay) {
      for (const d of geometry.sectionDividers(i)) {
        const r = geometry.visibleRect(d);
        inside.push({ kind: 'box', x0: bayL + r.x0, x1: bayL + r.x1, y0: geometry.interiorFloor() + r.y0, y1: geometry.interiorFloor() + r.y1 });
      }
      if (i < widths.length - 1) inside.push({ kind: 'box', x0: bayL + sw, x1: bayL + sw + stock, y0: interiorFloorOf(studioCtx, design), y1: Infinity });
    } else {
      // A kitchen unit's shelves are its loose shelf boards: drawn as a shelf line behind the doors.
      for (const d of geometry.sectionDividers(i).filter(d => d.orientation === 'horizontal')) {
        const r = geometry.visibleRect(d), y = geometry.interiorFloor() + (r.y0 + r.y1) / 2;
        inside.push({ kind: 'shelf', x0: bayL + r.x0, x1: bayL + r.x1, y0: y, y1: y });
      }
    }
    bayL += sw + stock;
  });
  // Doors: each door space's leaves (cabinetDoorLeaves), single leaves hinged nearer the piece's end unless set; on a
  // kitchen unit over the spaces its fittings' own fronts leave (door-layout.ts doorSpaces).
  const covered = design.doors !== 'none';
  if (covered) for (const a of cabinetDoorLeaves(studioCtx, design, widths)) {
    const set = { ...(a.hingeKind ? { hingeKind: a.hingeKind } : {}), ...(a.decorId ? { decorId: a.decorId } : {}), ...(a.style ? { style: a.style } : {}), ...(a.handle ? { handle: a.handle } : {}) };
    const type = a.type ?? 'hinged';
    fronts.push({ x0: a.x0, x1: a.x1, y0: a.y0, y1: a.y1, opens: FRONT_TYPES[type].opens ?? 'side', type, hinge: a.hinge, name: type === 'hinged' ? 'Door' : FRONT_TYPES[type].name, of: a.of, bay: a.bay, leaf: leafKey(a.bay, a.row, a.leaf),
      glass: leafClamped(studioCtx, design, a), ...set });
  }
  // Sliding doors: the leaves running across the whole front (sliding-doors.ts); no opening has a door of its own then.
  if (covered) for (const l of slidingLeaves(studioCtx, design)) fronts.push({ x0: l.x0, x1: l.x1, y0: l.y0, y1: l.y1, opens: 'slide', type: 'sliding', name: 'Sliding door', of: l.of,
    ...(l.decorId ? { decorId: l.decorId } : {}), glass: l.panels.every(p => isGlassDecor(studioCtx, p.decorId)), sliding: l });
  const installed = overlay ? clipToFaceWidths(fronts, faceWidths, doorFit(studioCtx, design).reveal) : fronts;
  if (overlay) for (const s of faceWidths.filter(s => s.strip)) installed.push({ x0: s.from, x1: s.to,
    y0: plinthOf(design), y1: design.h, opens: 'fixed', type: 'fixed', installation: true, name: 'Corner installation strip' });
  return { fronts: installed, inside, covered, cornerPullouts, cargoPullouts, ...(invalidFridgeSplit ? { invalidFridgeSplit: true } : {}) };
}

/** A hung front's place in the fronts model: its key, and the decor, style and handle set on it (LeafSettings). */
function hungLeaf(studioCtx: StudioContext, design: EditorDesign, key: string): Pick<Front, 'leaf' | 'decorId' | 'style' | 'handle'> {
  const set = resolveFronts(studioCtx, design).leaves[key] ?? {};
  return { leaf: key, ...(set.decor ? { decorId: set.decor } : {}), ...(set.style ? { style: set.style } : {}), ...(set.handle ? { handle: set.handle } : {}) };
}
/** Which leaf of a blind corner's opening is its door and which its blind panel: the blind one tucks in on the side away
 * from its door (fitting-fronts.ts cornerDoorSideAt). */
const cornerLeaf = (doorSide: 'left' | 'right', blind: boolean) => (doorSide === 'left') === blind ? 1 : 0;

/** The front hung on the carcass under `key` in the fronts model (a unit door's leaf, a fitting's hung front), or undefined. */
export const hungFrontAt = (studioCtx: StudioContext, design: EditorDesign, key: string, faceWidths: readonly FaceWidth[] = []) =>
  piecefronts(studioCtx, design, faceWidths).fronts.find(f => f.leaf === key);
/** The face of the door chosen under `key`, hung (`bay.row.leaf`) or sliding (`sliding:N`), from the piece's left side and
 * the floor, never past its top. Undefined: no such door. */
export function doorFace(studioCtx: StudioContext, design: EditorDesign, key: string): Box | undefined {
  const of = key.startsWith('sliding:') ? slidingLeaves(studioCtx, design)[Number(key.slice('sliding:'.length))] : hungFrontAt(studioCtx, design, key);
  return of && { x0: of.x0, x1: of.x1, y0: of.y0, y1: Math.min(of.y1, design.h) };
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
