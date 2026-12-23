import { cargoPulloutGeometry } from '../kitchen/cargo-pullout';
import { isTallCargo } from '../kitchen/cargo-sizes';
import { cornerPulloutGeometry } from '../kitchen/kitchen-fronts';
import type { EditorDesign, EditorItem } from '../../../design/domain/wardrobe/editor-design';
import { pieceRunner } from '../../../catalogue/domain/hardware/piece-runner';
import { SET_SLIDES } from '../../../catalogue/domain/hardware/pullout-hardware';
import type { PullOutSlides } from '../../../catalogue/domain/hardware/runner-geometry';
import { drawerExtension, drawerTravel, runnerSideGap } from '../wardrobe/drawer-runners';
import { fittingDepthOf, frontInside } from '../wardrobe/door-fit';
import { innerFrontFit } from '../wardrobe/front-values';
import { innerFront, wardrobePanelThickness } from '../wardrobe/carcass';
import { drawerBoxWallThickness } from '../../../catalogue/domain/make/board-values';
import { shoeTray, trayFrontHeight, trayReach } from '../wardrobe/shoe-tray';
import type { FittingKind } from '../../../design/domain/wardrobe/fittings';
import { nearestSet, setIn } from '../wardrobe/fitting-sets';
import { railDropOf, railRadius } from '../wardrobe/interior-values';
import { slides } from '../wardrobe/sliding-doors';
import { cargoBody } from './cargo-body';
import { laundryBasketBody } from './laundry-basket-body';
import { wasteBinsBody } from './waste-bins-body';
import { type BodySolids, type Solid, solidAt } from './solid';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * The body of every fitting: the space its parts take up and how far they come out, as the 3D view draws them and the fit
 * proof (fit-proof.ts) checks them.
 *
 * THIS LIST MUST NAME EVERY FITTING KIND: a kind added to fittings.ts without a body here does not compile, so there is no
 * fitting the proof does not know about. A fitting says one of three things:
 *   - `solids`: its own parts (a pull-out's frame and baskets, a rail), built for the opening it stands in;
 *   - `runners`: it is boards on drawer runners, which Make sets out (make/drawer-box.ts): the proof takes both from there;
 *   - `boards`: everything it is made of is a board Make sets out, with the reason nothing else takes up room.
 */

/** The opening a fitting stands in, in the piece's frame (solid.ts). */
export interface BodyOpening {
  readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number;
  readonly depth: number;
  /** The face of the back, and the back of the fronts over the carcass. */
  readonly rear: number; readonly front: number;
  readonly item: EditorItem;
  readonly design: EditorDesign;
  /** Whether its fittings show their own fronts (a kitchen unit), rather than standing behind the piece's doors. */
  readonly showsFront: boolean;
  /** The studio's items, for what the opening's fittings are made of. */
  readonly studioCtx: StudioContext;
}
export type FittingBody =
  | { readonly solids: (o: BodyOpening) => BodySolids }
  | { readonly runners: string; readonly solids?: (o: BodyOpening) => BodySolids }
  | { readonly boards: string };

const stays = (...still: readonly Solid[]): BodySolids => ({ still, moving: [], travel: 0 });
/** How far a pull-out in a wardrobe comes out on what it slides on. */
const pull = (o: BodyOpening, slides: PullOutSlides, depth = o.depth) => drawerTravel(slides, drawerExtension(slides, depth, o.rear));
/** The depth a basket or a rack has behind a wardrobe's doors, from the piece's back: short of a sliding front's tracks or
 * of a door that stands inside the carcass (door-fit.ts frontInside). */
export const depthBehindDoors = (studioCtx: StudioContext, design: EditorDesign): number => design.d - frontInside(studioCtx, design);

/** A hanging rail across its opening, or front to back where it hangs facing the front. */
const rail = (o: BodyOpening): BodySolids => {
  const { studioCtx: known } = o;
  const r = railRadius(), y = o.y1 - railDropOf(o.design), cx = (o.x0 + o.x1) / 2;
  // Behind sliding doors it is centred in the depth their tracks leave, as the 3D view draws it.
  const behind = slides(o.design) ? fittingDepthOf(known, o.design) : null, long = behind ? behind.depth + 2 : o.depth, z = behind ? (behind.z0 + behind.z1) / 2 : o.depth / 2;
  return stays(o.item.front ? solidAt('Rail', 2 * r, 2 * r, long - 8, cx, y, z)
    : solidAt('Rail', Math.max(4, o.x1 - o.x0 - 3), 2 * r, 2 * r, cx, y, z));
};
/** An appliance in its housing: its casing fills the opening from the back to the carcass's front edge. */
const casing = (name: string) => (o: BodyOpening): BodySolids =>
  stays({ name, x0: o.x0 + .2, x1: o.x1 - .2, y0: o.y0 + .2, y1: o.y1 - .2, z0: o.rear, z1: o.depth });

/** A pull-out frame: in a kitchen unit it carries its own front; in any other piece it stands behind the doors. */
const cargo = (o: BodyOpening): BodySolids => {
  const { studioCtx: known } = o;
  const inside = o.showsFront ? 0 : frontInside(known, o.design), depth = o.depth - inside;
  return cargoBody(cargoPulloutGeometry((o.x0 + o.x1) / 2, o.y0, o.x1 - o.x0, o.y1 - o.y0, depth,
    { tiers: o.item.tiers, basketStyle: o.item.basketStyle, mount: o.item.cargoMount, isTall: isTallCargo(o.item.h) }),
  { x0: o.x0, x1: o.x1, back: inside ? depth : o.front });
};

/** A trouser rack: its two runners, the bars across its ends and its rods. The clothes on it are not part of it. */
export function trouserRackBody(o: Pick<BodyOpening, 'x0' | 'x1' | 'y1' | 'depth'>): readonly Solid[] {
  const cx = (o.x0 + o.x1) / 2, w = o.x1 - o.x0, deep = Math.min(o.depth - 10, 44), y = o.y1 - 7, z = o.depth / 2;
  return [...[-1, 1].map(s => solidAt('Trouser rack runner', 1.2, 2.2, deep, cx + s * (w / 2 - 2), y, z)),
    ...[-1, 1].map(s => solidAt('Trouser rack', w - 4, 1.2, 1.2, cx, y - .3, z + s * deep / 2)),
    solidAt('Trouser rack', w - 5.2, 1.2, Math.min(deep, 32), cx, y - 2, z)];
}

/** A wire basket behind a wardrobe's doors: its cage and the pull on its front edge. */
export function wireBasketBody(o: Pick<BodyOpening, 'x0' | 'x1' | 'y0' | 'y1' | 'depth'>): readonly Solid[] {
  const cx = (o.x0 + o.x1) / 2, w = o.x1 - o.x0, high = Math.min(o.y1 - o.y0 - 5, 32);
  return [solidAt('Basket', Math.max(4, w - 6), high, o.depth - 9, cx, o.y0 + high / 2, o.depth / 2),
    solidAt('Basket pull', Math.max(4, w - 7), 2, 2, cx, o.y1 - 7, o.depth - 3)];
}

/** A pull-out set on its own slides in the depth the doors leave it. */
const behindDoors = (studioCtx: StudioContext, o: BodyOpening, body: (o: BodyOpening) => readonly Solid[]): BodySolids => {
  const depth = depthBehindDoors(studioCtx, o.design);
  return { still: [], moving: body({ ...o, depth }), travel: pull(o, SET_SLIDES, depth) };
};

/** A shoe tray laid at an angle: the room its box takes over its front, its back raised (shoe-tray-3d.ts draws it). One
 * laid flat is its boards. */
const leaningTray = (o: BodyOpening): BodySolids => {
  const { studioCtx: known } = o;
  const runner = pieceRunner(known, o.design), front = trayFrontHeight(runner), side = runnerSideGap(runner, drawerBoxWallThickness(known, o.design));
  const stock = wardrobePanelThickness(known, o.design), z1 = innerFront(o.depth, o.y0, front, innerFrontFit(o.design), frontInside(known, o.design), stock).z0;
  const room = o.y1 - o.y0, length = z1 - o.rear - 1, { angle, lip } = shoeTray(o.item, room, length);
  return { still: [], travel: pull(o, runner), moving: angle ? [{ name: 'Shoe tray', x0: o.x0 + side, x1: o.x1 - side,
    y0: o.y0 + front - lip, y1: o.y0 + trayReach(runner, o.item, room, length), z0: o.rear + 1, z1 }] : [] };
};

export const FITTING_BODIES = {
  drawer: { runners: 'A box of boards on runners.' },
  sdrawer: { runners: 'A box of boards on runners.' },
  shoepull: { runners: 'A low tray of boards on runners; one laid at an angle stands higher at its back.', solids: leaningTray },
  hob: { runners: 'The shallow drawer under it is a box of boards on runners; the hob itself is let into the worktop (PlacedPiece.letIn).' },
  cargo: { solids: cargo },
  pantry: { solids: cargo },
  basket: { solids: o => o.showsFront
    ? laundryBasketBody({ x0: o.x0, x1: o.x1, floor: o.y0, height: o.y1 - o.y0, depth: o.depth, rear: o.rear })
    : behindDoors(o.studioCtx, o, wireBasketBody) },
  bins: { solids: o => wasteBinsBody((setIn(o.studioCtx, o.design, o.item, o.x1 - o.x0, o.y1 - o.y0) ?? nearestSet(o.item.k, o.x1 - o.x0)).set,
    { x0: o.x0, x1: o.x1, floor: o.y0, depth: o.depth }) },
  pants: { solids: o => behindDoors(o.studioCtx, o, trouserRackBody) },
  short: { solids: rail }, long: { solids: rail }, lift: { solids: rail },
  corner: { solids: o => {
    const w = o.x1 - o.x0, { post, trays } = cornerPulloutGeometry((o.x0 + o.x1) / 2, o.y0, w, o.y1 - o.y0, o.depth, { x0: o.x0, x1: (o.x0 + o.x1) / 2 });
    return stays({ name: 'Corner post', ...post }, ...trays.flatMap(t => [{ name: 'Corner tray', ...t.base }, { name: 'Corner tray', ...t.rail }]));
  } },
  oven: { solids: casing('Oven') }, fridge: { solids: casing('Fridge') }, wine: { solids: casing('Wine cooler') },
  microwave: { solids: casing('Microwave') }, dishwasher: { solids: casing('Dishwasher') }, washer: { solids: casing('Washing machine') },
  dryer: { solids: casing('Tumble dryer') }, hood: { solids: casing('Cooker hood') },
  sink: { boards: 'Its bowl hangs from the worktop, so it is counted there with every other one (PlacedPiece.letIn).' },
  flap: { boards: 'Its front is a board; its lift fitting folds flat against the uprights.' },
  cover: { boards: 'It is one board.' },
  shelf: { boards: 'Open room; its shelf is a board.' }, folded: { boards: 'Open room; its shelf is a board.' },
  seasonal: { boards: 'Open room; its shelf is a board.' }, shoe: { boards: 'Open room; its shelf is a board.' },
  void: { boards: 'Open room with nothing in it.' },
} satisfies Record<FittingKind, FittingBody>;

export const fittingBody = (kind: FittingKind): FittingBody => FITTING_BODIES[kind];
