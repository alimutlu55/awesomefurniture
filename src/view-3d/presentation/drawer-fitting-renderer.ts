/**
 * A drawer and a shoe pull-out in 3D, inside a wardrobe or a storage piece: the box and its runners, the front of its own and
 * its handle.
 */
import type { LeafHandleOverride } from '../../design/domain/wardrobe/front-settings';
import type * as THREE from 'three';
import type { RunnerGeometry } from '../../catalogue/domain/hardware/runner-geometry';
import { drawerBoxWallThickness } from '../../catalogue/domain/make/board-values';
import { WardrobePlanner } from '../../furniture/domain/planner/wardrobe-planner.js';
import { backFaceOf, innerFront, wardrobePanelThickness } from '../../furniture/domain/wardrobe/carcass';
import { drawerMechanism } from '../../furniture/domain/wardrobe/drawer-mechanism';
import { styleGrips } from '../../furniture/domain/wardrobe/front-styles';
import { handleHeightOf } from '../../furniture/domain/wardrobe/front-values';
import { handlePlacement, type resolveLeafHandle } from '../../catalogue/domain/wardrobe/handles';
import { frontMadeStyle } from '../../furniture/domain/wardrobe/made-fronts';
import { trayFrontHeight } from '../../furniture/domain/wardrobe/shoe-tray';
import { drawerSlide } from './drawer-slide';
import type { DrawerFrontBoard, FrontSpot, FittingPlace, FittingTools } from './fitting-place';
import { styledPanel } from './front-style-geometry';
import { handleMesh } from './hardware';
import type { RunningFigure } from './running-figure';
import { drawShoeTray } from './shoe-tray-3d';

/** How far something stands in from each side of its space. */
interface Beside { readonly left: number; readonly right: number }

export interface DrawerTools extends FittingTools {
  /** What its drawers run on (piece-runner.ts). */
  readonly runner: RunnerGeometry;
  /** Draws the strips a drawer or shoe tray stands clear of a door's hinges by, and says how far each takes from its side. */
  hingeSpacers(cx: number, sw: number, y0: number, y1: number, material: THREE.Material): Beside;
  /** The drawer's front inside the carcass as Make cuts it, by its span from the piece's left face and its lower edge. */
  drawerFrontAt(x0: number, x1: number, y0: number): DrawerFrontBoard | undefined;
  /** Where the figure runs on from front to front (running-figure.ts). */
  readonly figure: RunningFigure;
  /** A front style's metal and infill. */
  readonly styleMaterials: { metal(): THREE.Material; infill(id: string): THREE.Material };
  /** A front's own handle, else the piece's, and the metal it is in. */
  pullOf(own: LeafHandleOverride | undefined): { readonly handle: ReturnType<typeof resolveLeafHandle>; readonly metal: THREE.Material };
}

/** What is taken from each side of a drawer's box: a drawer stack's own side within the drawer's width
 * (shared-board-spans.ts), and the strips clear of a door's hinges. */
function besideBox({ sides, sw }: Pick<FittingPlace, 'sides' | 'sw'>, spacers: Beside): Beside {
  const widest = (of: FittingPlace['sides']) => Math.max(0, ...of.map(s => s.x1 - s.x0));
  return { left: widest(sides.filter(s => s.x0 < sw / 2)) + spacers.left, right: widest(sides.filter(s => s.x0 >= sw / 2)) + spacers.right };
}

/** The drawer's open box and its runners (drawer-mechanism.ts), and the part of it that travels: the boards over and under it
 * and the runners' cabinet members stay with the carcass. */
function drawBox(tools: DrawerTools, place: FittingPlace, front: FrontSpot, spacers: Beside): THREE.Group {
  const { studioCtx, design, box, group, d, runner, metal } = tools;
  const { y, core, base, shelf, frontStock, finish } = place, taken = besideBox(place, spacers);
  const capped = y + place.it.h < place.ceiling - .05 && place.topSpans.length > 0;
  const mechanism = drawerMechanism(runner, { x0: core.x - core.w / 2 + taken.left, x1: core.x + core.w / 2 - taken.right, floor: base, ceiling: y + core.h - (capped ? shelf : 0),
    frontY1: front.y1, frontBack: front.centre - frontStock / 2, edge: d / 2, rear: backFaceOf(studioCtx, design) - d / 2, applied: !!place.overlay, thickness: drawerBoxWallThickness(studioCtx, design, frontStock) });
  return drawerSlide(group, box, mechanism, { box: finish.box, bottom: finish.boxBottom, metal });
}

/** A drawer's front as it is drawn: its middle and width across, the board Make cuts it from where it is on show and whole,
 * the style it is made in, and whether a door covers it. */
interface DrawnFront extends FrontSpot {
  readonly cx: number; readonly w: number;
  readonly behind: boolean;
  readonly board: DrawerFrontBoard | undefined;
  readonly made: ReturnType<typeof frontMadeStyle> | undefined;
}
/** A drawer's front on show is made in the piece's front style (made-fronts.ts); behind a door that covers it, it is a plain
 * board with a finger grip: a handle would reach through the door (D4). Decided drawer by drawer. */
function drawnFront(tools: DrawerTools, { cx, sw, fit, overlay, cut }: FittingPlace, { y0, y1, centre }: FrontSpot, spacers: Beside): DrawnFront {
  const { studioCtx, getRenderDesign, drawerFrontAt } = tools, design = getRenderDesign(), half = design.w / 2;
  const across = overlay ? { w: overlay.x1 - overlay.x0, cx: (overlay.x0 + overlay.x1) / 2 - half }
    : { w: sw - spacers.left - spacers.right - 2 * fit.side, cx: cx + (spacers.left - spacers.right) / 2 };
  // Its style is decided on the front as Make cuts it (drawer-fronts.ts), the one every reader uses.
  const asCut = overlay ?? drawerFrontAt(across.cx - across.w / 2 + half, across.cx + across.w / 2 + half, y0);
  const behind = asCut ? asCut.behindDoor : design.doors !== 'none', board = behind || cut ? undefined : asCut;
  return { ...across, y0, y1, centre, behind, board, made: board ? frontMadeStyle(studioCtx, design, board) : undefined };
}
/** The front on the part that travels: in its style, or a plain board. */
function drawFront({ getRenderDesign, figure, styleMaterials }: DrawerTools, { slab, frontStock, finish }: FittingPlace, front: DrawnFront, slide: THREE.Group): void {
  const { cx, w, y0, y1, centre, made } = front, x0 = cx - w / 2, x1 = cx + w / 2;
  const place = front.board && figure(front.board), outline = [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
  if (made && styledPanel(outline, frontStock, centre, made, { ...styleMaterials, face: finish.front }, slide, { offsetCm: x0 + getRenderDesign().w / 2, place })) return;
  slab(w, y1 - y0, frontStock, cx, (y0 + y1) / 2, centre, finish.front, slide, place);
}
/** Its handle on the part that travels; none behind a door, nor on a style that is gripped by its own edge. */
function drawPull({ design, pullOf }: DrawerTools, { it, overlay, frontStock }: FittingPlace, { cx, w, y0, y1, centre, behind, made }: DrawnFront, slide: THREE.Group): void {
  const { handle, metal } = pullOf(it.handle), pull = behind || (made && styleGrips(made)) ? null : handleMesh(handle, w, metal, false, false, made);
  if (!pull) return;
  // Across its middle, as Make drills it: the same place on every drawer (handles.ts `centred`).
  const at = handlePlacement({ x0: cx - w / 2, x1: cx + w / 2, y0, y1, door: false, centred: !!overlay }, handle, handleHeightOf(design));
  pull.position.set(at.x, at.y, centre + frontStock / 2);
  slide.add(pull);
}

/** The drawer as it is built and hung: its front, handle, open box and the drawer member of each runner travel. */
export function drawDrawer(tools: DrawerTools, place: FittingPlace): void {
  const front = place.front!;
  const spacers = place.overlay ? { left: 0, right: 0 } : tools.hingeSpacers(place.cx, place.sw, front.y0, front.y1, place.finish.panel);
  const slide = drawBox(tools, place, front, spacers), drawn = drawnFront(tools, place, front, spacers);
  drawFront(tools, place, drawn, slide);
  drawPull(tools, place, drawn, slide);
}

/** A shoe pull-out: its low tray box behind its board upstand, set where a drawer's inner front is (shoe-tray.ts). */
export function drawShoePullOut(tools: DrawerTools, { it, cx, sw, core, base, fit, inside, finish, riseAt }: FittingPlace): void {
  const { studioCtx, design, box, group, d, runner, metal, hingeSpacers, sliding, matte } = tools;
  const stock = wardrobePanelThickness(studioCtx, design), up = innerFront(d, base, trayFrontHeight(runner), fit, inside, stock);
  const spacers = hingeSpacers(cx, sw, up.y0, up.y1, finish.panel);
  drawShoeTray({ box, still: group, slide: sliding(runner, d), it, runner, cx: core.x + (spacers.left - spacers.right) / 2, width: core.w - spacers.left - spacers.right,
    gap: fit.side, floor: base,
    frontZ0: up.z0 - d / 2, frontZ1: up.z1 - d / 2, rearZ: backFaceOf(studioCtx, design) - d / 2 + 1, room: core.h - riseAt(), wall: drawerBoxWallThickness(studioCtx, design),
    materials: { panel: finish.panel, box: finish.box, metal, leather: matte }, pairs: Math.max(1, WardrobePlanner.geo.shoePairs(core.w)), pitch: WardrobePlanner.geo.shoeW() });
}
