import type { EditorDesign, EditorItem } from '../wardrobe/editor-design';
import { getDecor } from '../materials/decor-catalog';
import { plinthOf } from '../wardrobe/carcass';
import { wardrobePanelThickness } from '../wardrobe/carcass';
import { interiorFloorOf } from '../wardrobe/carcass';
import { railDropOf } from '../wardrobe/interior-values';
import { cabinetDoorLeaves, leafClamped } from '../wardrobe/door-layout';
import type { FrontStyle, LeafHandleOverride } from '../wardrobe/front-styles';
import { slidingLeaves, type SlidingLeaf } from '../wardrobe/sliding-doors';
import { fitting, hasTrait, kitchenFrontOpening, type FrontOpening } from '../wardrobe/fittings';
import { createWardrobeGeometry } from '../geometry/wardrobe-geometry.js';
import { cornerDoorSide, cornerFrontSplit, cornerPulloutGeometry, fridgeSplit, fullHeightFridgeHousing,
  hingedLeaves, itemHingeSide, kitchenFrontRect, shelfHeights } from '../kitchen/kitchen-fronts';
import { cargoPulloutGeometry, isTallCargo, type CargoPullout } from '../kitchen/cargo-pullout';
import { isKitchen } from '../furniture/furniture';
import { type FaceWidth } from '../kitchen/corner-widths';

interface Box { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number }
/** A front as the drawings show it: how it opens, the side its hinges are on, and an appliance's name. */
export interface Front extends Box {
  readonly opens: FrontOpening | 'open';
  readonly hinge?: 'left' | 'right' | undefined;
  readonly label?: string | undefined;
  /** What it is called in the cutting list ("Cupboard door", "Drawer front"). */
  readonly name: string;
  /** A pull-out front with nothing built behind it in Make: its fitting pulls out on its own hardware (B80: the basket). */
  readonly drawerBox?: false | undefined;
  /** The appliance's own front (an oven): nothing is cut for it. */
  readonly own?: boolean | undefined;
  readonly installation?: boolean | undefined;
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
  /** Its own decor, when it has one: a wardrobe door's (front-styles LeafSettings.decor), a kitchen fitting's front's
   * (the fitting's `decor`, itemFrontTools). */
  readonly decorId?: string | undefined;
  /** A wardrobe door: its own style override, when it has one (front-styles LeafSettings.style). */
  readonly style?: FrontStyle | undefined;
  /** A wardrobe door: its own handle override, when it has one (front-styles LeafSettings.handle). */
  readonly handle?: LeafHandleOverride | undefined;
  /** A wardrobe door clamped at its edge (leafClamped: a pane of glass or mirror): clamp hinges, nothing bored. */
  readonly glass?: boolean | undefined;
  /** A sliding door leaf (opens 'slide'): its track, depth, grip and panels (sliding-doors.ts). */
  readonly sliding?: SlidingLeaf | undefined;
}
/** What is inside, behind the fronts: fittings and boards, rails, and a cupboard's shelves. */
export interface Inside extends Box { readonly kind: 'box' | 'rail' | 'shelf' }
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
export function piecefronts(design: EditorDesign, faceWidths: readonly FaceWidth[] = []): PiecefrontsResult {
  // The rules read a design being edited; nothing is selected in a drawing.
  const editing = { ...design, sel: 0, item: -1, divider: -1, space: null }, geometry = createWardrobeGeometry(() => editing), widths = geometry.widths();
  const fronts: Front[] = [], inside: Inside[] = [], cornerPullouts: CornerPullout[] = [], cargoPullouts: CargoPulloutDetail[] = [], kitchen = isKitchen(design);
  let invalidFridgeSplit = false;
  const stock = wardrobePanelThickness(design), railDrop = railDropOf(design);
  let bayL = stock;
  widths.forEach((sw, i) => {
    for (const [j, pos] of geometry.computeLayout(i).entries()) {
      const it = design.secs[i]![j]!, def = fitting(it.k)!, cx = bayL + pos.off + pos.w / 2;
      if (!kitchen) {
        inside.push({ kind: 'box', x0: bayL + pos.off, x1: bayL + pos.off + pos.w, y0: pos.y0, y1: pos.y1 });
        if (hasTrait(it.k, 'hanging')) inside.push({ kind: 'rail', x0: bayL + pos.off, x1: bayL + pos.off + pos.w, y0: pos.y1 - railDrop, y1: pos.y1 - railDrop });
        continue;
      }
      const r = kitchenFrontRect(design.unit, cx, pos.y0, pos.w, it.h, { bottom: interiorFloorOf(design), top: design.h - stock },
        { left: stock, right: design.w - stock }, fullHeightFridgeHousing(design), stock);
      if (it.k === 'fridge' && design.fridgeSplit && design.fridgeSplit >= r.y1 - r.y0) invalidFridgeSplit = true;
      const opens = kitchenFrontOpening(it.k) ?? 'open', label = hasTrait(it.k, 'appliance') ? def.zone.label : undefined, own = !!def.ownFront;
      const name = (def.zone.label ?? def.name) + (opens === 'side' ? ' door' : ' front'), hinge = itemHingeSide(it, design), explicit = !!(it.hinge ?? design.doorHang);
      // A front cut from board in its own decor (the Material tool on the chosen fitting, itemFrontTools).
      const decor = { item: [i, j] as const, ...(it.decor && itemFrontTools(design, it).ownDecor ? { decorId: it.decor } : {}) };
      if (it.k === 'corner') {
        let doorSide = cornerDoorSide(it);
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
            opens: s.covered || s.strip ? 'fixed' : 'side', hinge: door.hinge, corner: true, ...(s.strip ? { installation: true } : decor),
            name: s.strip ? 'Corner installation strip' : s.covered ? 'Corner blind panel' : 'Corner pull-out door' });
        } else {
          fronts.push({ ...blind, y0: r.y0, y1: r.y1, opens: 'fixed', name: 'Corner blind panel', ...decor });
          fronts.push({ ...door, y0: r.y0, y1: r.y1, opens: 'side', name: 'Corner pull-out door', corner: true, ...decor });
        }
        inside.push({ kind: 'box', x0: mech.post.x0, x1: mech.post.x1, y0: mech.post.y0, y1: mech.post.y1 });
        for (const t of mech.trays) {
          inside.push({ kind: 'box', x0: t.rail.x0, x1: t.rail.x1, y0: t.base.y0, y1: t.rail.y1 });
          inside.push({ kind: 'shelf', x0: t.base.x0, x1: t.base.x1, y0: t.base.y1, y1: t.base.y1 });
        }
        cornerPullouts.push({ ...mech, bayIndex: i, cx, y0: pos.y0, sw: pos.w, hh: it.h, doorSide, blind: { ...blind, y0: r.y0, y1: r.y1 }, door: { ...door, y0: r.y0, y1: r.y1 } });
      } else if (it.k === 'cargo') {
        const mech = cargoPulloutGeometry(cx, pos.y0, pos.w, it.h, design.d, {
          tiers: it.tiers,
          basketStyle: it.basketStyle,
          mount: it.cargoMount,
          isTall: isTallCargo(it.h),
        });
        cargoPullouts.push({ ...mech, bayIndex: i, cx, y0: pos.y0, sw: pos.w, hh: it.h });
        fronts.push({ ...r, opens, label, name, own, ...decor });
        inside.push({ kind: 'box', x0: cx - mech.basketW / 2, x1: cx + mech.basketW / 2, y0: pos.y0, y1: pos.y0 + it.h });
      } else if (opens === 'side') {
        const split = fridgeSplit(r.y0, r.y1, it.h, it.k === 'fridge' ? design.fridgeSplit : undefined), rows = split === null ? [[r.y0, r.y1]] : [[r.y0, split], [split, r.y1]];
        const spans = faceWidths.some(s => s.strip || s.covered) ? faceWidths.filter(s => !s.strip) : [{ from: r.x0, to: r.x1, covered: false }];
        for (const [y0, y1] of rows) for (const s of spans) {
          const a = Math.max(r.x0, s.from), b = Math.min(r.x1, s.to);
          if (b - a <= 1e-7) continue;
          if (s.covered) fronts.push({ x0: a, x1: b, y0: y0!, y1: y1!, opens: 'fixed', name: 'Corner return panel', ...decor });
          else for (const leaf of hingedLeaves(a, b, hinge, explicit)) fronts.push({ ...leaf, y0: y0!, y1: y1!, opens, label, name, own, ...decor });
        }
        if (!label) for (const y of shelfHeights(pos.y0, pos.y0 + it.h)) inside.push({ kind: 'shelf', x0: cx - pos.w / 2, x1: cx + pos.w / 2, y0: y, y1: y });
      // A pull-out on its own hardware, not on drawer runners (B80: the laundry basket on its runners): no box is built behind it.
      } else fronts.push({ ...r, opens, label, name, own, ...decor, ...(opens === 'pull' && !def.hardware?.includes('runners') ? { drawerBox: false as const } : {}) });
    }
    if (!kitchen) {
      for (const d of geometry.sectionDividers(i)) {
        const r = geometry.visibleRect(d);
        inside.push({ kind: 'box', x0: bayL + r.x0, x1: bayL + r.x1, y0: geometry.interiorFloor() + r.y0, y1: geometry.interiorFloor() + r.y1 });
      }
      if (i < widths.length - 1) inside.push({ kind: 'box', x0: bayL + sw, x1: bayL + sw + stock, y0: interiorFloorOf(design), y1: Infinity });
    }
    bayL += sw + stock;
  });
  // Wardrobe doors: each opening's leaves (cabinetDoorLeaves), single leaves hinged nearer the wardrobe's end unless set.
  const covered = !kitchen && design.doors !== 'none';
  if (covered) for (const a of cabinetDoorLeaves(design, widths)) {
    const set = { ...(a.hingeKind ? { hingeKind: a.hingeKind } : {}), ...(a.decorId ? { decorId: a.decorId } : {}), ...(a.style ? { style: a.style } : {}), ...(a.handle ? { handle: a.handle } : {}) };
    fronts.push({ x0: a.x0, x1: a.x1, y0: a.y0, y1: a.y1, opens: 'side', hinge: a.hinge, name: 'Door', of: a.of, bay: a.bay, glass: leafClamped(design, a), ...set });
  }
  // Sliding doors: the leaves running across the whole front (sliding-doors.ts); no opening has a door of its own then.
  if (covered) for (const l of slidingLeaves(design)) fronts.push({ x0: l.x0, x1: l.x1, y0: l.y0, y1: l.y1, opens: 'slide', name: 'Sliding door', of: l.of,
    ...(l.decorId ? { decorId: l.decorId } : {}), glass: l.panels.every(p => isGlassDecor(p.decorId)), sliding: l });
  const installed = !kitchen || !faceWidths.some(s => s.strip || s.covered) ? fronts : fronts.flatMap(f => {
    if (f.installation) return [];
    return faceWidths.filter(s => !s.strip).flatMap(s => {
      const x0 = Math.max(f.x0, s.from), x1 = Math.min(f.x1, s.to);
      return x1 - x0 > 1e-7 ? [{ ...f, x0, x1, ...(s.covered ? { opens: 'fixed' as const, name: 'Corner return panel' } : {}) }] : [];
    });
  });
  if (kitchen) for (const s of faceWidths.filter(s => s.strip)) installed.push({ x0: s.from, x1: s.to,
    y0: plinthOf(design), y1: design.h, opens: 'fixed', installation: true, name: 'Corner installation strip' });
  return { fronts: installed, inside, covered, cornerPullouts, cargoPullouts, ...(invalidFridgeSplit ? { invalidFridgeSplit: true } : {}) };
}

const isGlassDecor = (id: string) => { try { return getDecor(id).category === 'glass_mirror'; } catch { return false; } };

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
  const side = hasTrait(it.k, 'sideHandle') ? opens === 'side' ? 'door' as const : 'handle' as const : undefined;
  const ownDecor = isKitchen(design) ? !!def && !def.ownFront && (opens ?? 'open') !== 'open' : !!def?.innerFront;
  return { ...(side ? { side } : {}), ownDecor };
}

/** How many door leaves a kitchen fitting's front hangs as (a wide cupboard's pair: two), none when it has no door. */
export const itemDoorLeaves = (design: EditorDesign, bay: number, index: number) =>
  piecefronts(design).fronts.filter(f => f.opens === 'side' && f.item?.[0] === bay && f.item[1] === index).length;

/** Whether a kitchen fitting's front swings open on its hinges: a side-hung front that is not an appliance's (a cupboard's
 * door, a blind corner's door; a sink's or a fridge's door is the appliance's). The fronts Make swings (make-hardware.ts
 * frontMotions: a side front with no appliance label), which the editor opens and closes. */
export const kitchenFrontSwings = (kind: string | undefined) => kitchenFrontOpening(kind) === 'side' && !hasTrait(kind, 'appliance');

/** Whether a fitting's own inner front (a drawer's, inside a wardrobe) stands behind the wardrobe's closed doors. Then it
 * has no handle, which would reach through the door, only a finger grip (decision D4). */
export const innerFrontBehindDoor = (design: Pick<EditorDesign, 'doors' | 'product'>, item: Pick<EditorItem, 'k'>) =>
  !isKitchen(design) && design.doors !== 'none' && !!fitting(item.k)?.innerFront;

/** Whether a cut board is this front: the same rectangle on the face, to the millimetre or so. A drawer front behind a
 * door is not the door (it lies within it). A door that runs up to the top has no finite top here, so its top is not
 * compared; the board's own top is the real one. */
export const isFrontBoard = (f: Box, b: Box) => Math.abs(f.x0 - b.x0) < .3 && Math.abs(f.x1 - b.x1) < .3 && Math.abs(f.y0 - b.y0) < .3
  && (Math.abs(f.y1 - b.y1) < .3 || !Number.isFinite(f.y1));
