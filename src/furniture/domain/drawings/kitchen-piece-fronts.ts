/**
 * What one fitting of a kitchen unit shows, and what stands behind it (fronts.ts piecefronts): a blind corner's door, its
 * blind panel and its swing-out trays; a pull-out frame's front and its baskets; a side-hung front's leaves; any other front
 * as one panel. Centimetres from the unit's left face and its bottom.
 */
import type { EditorDesign, EditorItem } from '../../../design/domain/wardrobe/editor-design';
import { fitting, hasTrait } from '../../../design/domain/wardrobe/fittings';
import { leafKey, resolveFronts } from '../wardrobe/front-styles';
import { setIn } from '../wardrobe/fitting-sets';
import { cargoPulloutGeometry } from '../kitchen/cargo-pullout';
import { isTallCargo } from '../kitchen/cargo-sizes';
import type { FaceWidth } from '../kitchen/corner-widths';
import { cornerDoorSideAt, type FittingFrontSpace } from '../kitchen/fitting-fronts';
import { cornerDoorSide, cornerFrontSplit, cornerPulloutGeometry, hingedLeaves } from '../kitchen/kitchen-fronts';
import { onCargoFrame, pulloutRoomOf } from '../kitchen/kitchen-seats';
import { setTravel, wasteBinsBody } from '../fit/waste-bins-body';
import type { Front, PiecefrontsResult } from './fronts';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

/** The lists a piece's fronts and insides are written into, in the order they are drawn. */
export interface FrontLists {
  readonly fronts: Front[];
  readonly inside: PiecefrontsResult['inside'][number][];
  readonly cornerPullouts: PiecefrontsResult['cornerPullouts'][number][];
  readonly cargoPullouts: PiecefrontsResult['cargoPullouts'][number][];
}
/** A bay as its fronts are read: its index, where its inside starts from the piece's left face, its fittings as laid out. */
export interface FrontBay {
  readonly index: number;
  readonly left: number;
  readonly layout: readonly { readonly off: number; readonly w: number; readonly y0: number; readonly y1: number }[];
}
/** A kitchen fitting that shows a front of its own. */
export interface FittingFront {
  readonly item: EditorItem;
  readonly bay: FrontBay;
  /** Its place in the bay's list of fittings, and in the bay. */
  readonly index: number;
  readonly pos: FrontBay['layout'][number];
  /** Its middle, across. */
  readonly cx: number;
  /** Its front's rectangle over the boards (owned-fronts.ts). */
  readonly rect: { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number };
  /** The openings its front closes when it hangs on the carcass, lowest first (fitting-fronts.ts); none: its fitting carries it. */
  readonly spaces: readonly FittingFrontSpace[];
  /** The side its door hangs on, and whether that was set for it or for the unit. */
  readonly hinge: 'left' | 'right';
  readonly explicit: boolean;
  /** How it moves, what it is called, whether it is the appliance's own face. */
  readonly about: Pick<Front, 'opens' | 'type' | 'label' | 'name' | 'own'>;
  /** Whose front it is, and the decor, style and handle that fitting has of its own. */
  readonly look: Pick<Front, 'item' | 'decorId' | 'style' | 'handle'>;
}

/** A hung front's place in the fronts model: its key, and the decor, style and handle set on it (LeafSettings). */
function hungLeaf(studioCtx: StudioContext, design: EditorDesign, key: string): Pick<Front, 'leaf' | 'decorId' | 'style' | 'handle'> {
  const set = resolveFronts(studioCtx, design).leaves[key] ?? {};
  return { leaf: key, ...(set.decor ? { decorId: set.decor } : {}), ...(set.style ? { style: set.style } : {}), ...(set.handle ? { handle: set.handle } : {}) };
}
/** Which leaf of a blind corner's opening is its door and which its blind panel: the blind one tucks in on the side away
 * from its door (fitting-fronts.ts cornerDoorSideAt). */
const cornerLeaf = (doorSide: 'left' | 'right', blind: boolean) => (doorSide === 'left') === blind ? 1 : 0;

/** Where a blind corner's door and blind panel are across its face, and the side its door is on. */
type CornerFace = { readonly doorSide: 'left' | 'right' } & ReturnType<typeof cornerFrontSplit>;
/** They split the front in two halves; a corner unit that stands in a corner, an installation strip beside it, has its blind
 * panel behind the return and its door over the rest, hinged by the strip unless a side was set. */
function cornerFace(studioCtx: StudioContext, design: EditorDesign, f: FittingFront, faceWidths: readonly FaceWidth[]): CornerFace {
  const hidden = faceWidths.find(s => s.covered), open = faceWidths.find(s => !s.covered && !s.strip);
  if (hidden && open && faceWidths.some(s => s.strip)) {
    const doorSide = open.from < hidden.from ? 'left' : 'right';
    const hinge = f.explicit ? f.hinge : (doorSide === 'left' ? 'right' : 'left');
    return { doorSide, blind: { x0: hidden.from, x1: hidden.to }, door: { x0: open.from, x1: open.to, hinge } };
  }
  const doorSide = f.spaces[0] ? cornerDoorSideAt(studioCtx, design, f.spaces[0]) : cornerDoorSide(f.item);
  return { doorSide, ...cornerFrontSplit(f.rect.x0, f.rect.x1, f.hinge, doorSide) };
}
/** A blind corner's fronts: where an installation strip stands beside it, one over each width of its face as they come; else
 * its blind panel, then its door. */
function cornerFronts(studioCtx: StudioContext, design: EditorDesign, f: FittingFront, { doorSide, blind, door }: CornerFace, faceWidths: readonly FaceWidth[]): Front[] {
  const { x0, x1, y0, y1 } = f.rect, row = f.spaces[0]?.row;
  const leaf = (blindOne: boolean) => row === undefined ? {} : hungLeaf(studioCtx, design, leafKey(f.bay.index, row, cornerLeaf(doorSide, blindOne)));
  if (faceWidths.some(s => s.strip)) {
    return faceWidths.map((s): Front => ({ x0: Math.max(x0, s.from), x1: Math.min(x1, s.to), y0, y1,
      opens: s.covered || s.strip ? 'fixed' : 'side', type: s.covered || s.strip ? 'fixed' : 'hinged', hinge: door.hinge, corner: true,
      ...(s.strip ? { installation: true } : { ...f.look, ...leaf(!!s.covered) }),
      name: s.strip ? 'Corner installation strip' : s.covered ? 'Corner blind panel' : 'Corner pull-out door' }));
  }
  return [
    { ...blind, y0, y1, opens: 'fixed', type: 'fixed', name: 'Corner blind panel', ...f.look, ...leaf(true) },
    { ...door, y0, y1, opens: 'side', type: 'hinged', name: 'Corner pull-out door', corner: true, ...f.look, ...leaf(false) },
  ];
}
/** A blind corner: its fronts, and behind them its post and swing-out trays on the side its door leaves. */
function cornerPulloutFronts(studioCtx: StudioContext, design: EditorDesign, f: FittingFront, faceWidths: readonly FaceWidth[], found: FrontLists): void {
  const { item, pos, cx, rect: { y0, y1 } } = f, face = cornerFace(studioCtx, design, f, faceWidths);
  const mech = cornerPulloutGeometry(cx, pos.y0, pos.w, item.h, design.d, face.blind, face.doorSide);
  found.fronts.push(...cornerFronts(studioCtx, design, f, face, faceWidths));
  found.inside.push({ kind: 'box', x0: mech.post.x0, x1: mech.post.x1, y0: mech.post.y0, y1: mech.post.y1 });
  for (const t of mech.trays) {
    found.inside.push({ kind: 'box', x0: t.rail.x0, x1: t.rail.x1, y0: t.base.y0, y1: t.rail.y1 });
    found.inside.push({ kind: 'shelf', x0: t.base.x0, x1: t.base.x1, y0: t.base.y1, y1: t.base.y1 });
  }
  found.cornerPullouts.push({ ...mech, bayIndex: f.bay.index, cx, y0: pos.y0, sw: pos.w, hh: item.h, doorSide: face.doorSide, blind: { ...face.blind, y0, y1 }, door: { ...face.door, y0, y1 } });
}

/** A pull-out frame (a cargo, a pantry): its front, and its baskets in the room its runners leave it. */
function cargoFronts(studioCtx: StudioContext, design: EditorDesign, f: FittingFront, found: FrontLists): void {
  const { item, bay, pos, cx } = f, room = pulloutRoomOf(studioCtx, design, bay.index, f.index, bay.layout);
  const mech = cargoPulloutGeometry(cx, room.y0, pos.w, room.y1 - room.y0, design.d, { tiers: item.tiers, basketStyle: item.basketStyle, mount: item.cargoMount, isTall: isTallCargo(item.h) });
  found.cargoPullouts.push({ ...mech, bayIndex: bay.index, cx, y0: pos.y0, sw: pos.w, hh: item.h });
  found.fronts.push({ ...f.rect, ...f.about, ...f.look });
  found.inside.push({ kind: 'box', x0: cx - mech.basketW / 2, x1: cx + mech.basketW / 2, y0: pos.y0, y1: pos.y0 + item.h });
}

/** A side-hung front. Hung on the carcass, it is a door over each of its openings (a split fridge's freezer door below its
 * fridge door); any other side-hung front of its own is one door. Where a return or a strip stands before the unit, the part
 * a return covers is a fixed panel and the door is the rest. */
function sideHungFronts(studioCtx: StudioContext, design: EditorDesign, f: FittingFront, faceWidths: readonly FaceWidth[]): Front[] {
  const { rect: r, bay } = f, out: Front[] = [];
  const rows = f.spaces.length ? f.spaces.map(q => [q.y0, q.y1, q.row] as const) : [[r.y0, r.y1, undefined] as const];
  const spans = faceWidths.some(s => s.strip || s.covered) ? faceWidths.filter(s => !s.strip) : [{ from: r.x0, to: r.x1, covered: false }];
  for (const [y0, y1, row] of rows) for (const s of spans) {
    const x0 = Math.max(r.x0, s.from), x1 = Math.min(r.x1, s.to);
    if (x1 - x0 <= 1e-7) continue;
    if (s.covered) out.push({ x0, x1, y0, y1, opens: 'fixed', type: 'fixed', name: 'Corner return panel', covered: true, ...f.look });
    else {
      const leaves = hingedLeaves(x0, x1, f.hinge, f.explicit);
      leaves.forEach((leaf, n) => out.push({ ...leaf, y0, y1, ...f.about, ...f.look,
        ...(row === undefined ? {} : hungLeaf(studioCtx, design, leafKey(bay.index, row, leaves.length > 1 ? n : undefined))) }));
    }
  }
  return out;
}

/** Any other front, one panel over its fitting however it moves: a drawer's, a flap's, a cover, an appliance's face; waste
 * bins' with each bin behind it. A pull-out on its own hardware, not on drawer runners (B80: the laundry basket on its
 * runners), has no box built behind it. */
function wholeFront(studioCtx: StudioContext, design: EditorDesign, f: FittingFront, found: FrontLists): void {
  const { item, bay, pos, about } = f, row = f.spaces[0]?.row, set = setIn(studioCtx, design, item, pos.w, item.h)?.set, x0 = bay.left + pos.off;
  const body = set && wasteBinsBody(set, { x0, x1: x0 + pos.w, floor: pos.y0, depth: design.d });
  for (const s of body?.moving ?? []) if (s.name === 'Bin') found.inside.push({ kind: 'bin', x0: s.x0, x1: s.x1, y0: s.y0, y1: s.y1 });
  found.fronts.push({ ...f.rect, ...about, ...f.look, ...(row === undefined ? {} : hungLeaf(studioCtx, design, leafKey(bay.index, row))),
    ...(about.opens === 'pull' && !fitting(item.k)!.hardware?.includes('runners') ? { drawerBox: false as const } : {}), ...(set ? { pullsOut: setTravel(set) } : {}) });
}

/** Writes what a fitting shows and what is behind it. `faceWidths`: the unit's face where it stands in a corner. */
export function kitchenFittingFronts(studioCtx: StudioContext, design: EditorDesign, f: FittingFront, faceWidths: readonly FaceWidth[], found: FrontLists): void {
  if (hasTrait(f.item.k, 'blindCorner')) cornerPulloutFronts(studioCtx, design, f, faceWidths, found);
  else if (onCargoFrame(f.item.k)) cargoFronts(studioCtx, design, f, found);
  else if (f.about.opens === 'side') found.fronts.push(...sideHungFronts(studioCtx, design, f, faceWidths));
  else wholeFront(studioCtx, design, f, found);
}
