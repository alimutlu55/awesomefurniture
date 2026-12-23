/**
 * A piece made another size, step by step: the size it can be made, its top at that size, the size put on with its bays, its
 * inside refitted, and all of it taken back. The order of the steps, what is recorded and what is said is the command's
 * (`resize` in cabinet-piece-commands.ts), but for the one thing said here: that the new width was widened to keep all the
 * modules (`settleWidth`).
 */
import type { WardrobeShape } from '../../../design/domain/wardrobe/shape/outline';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { chooseInside, type EditorCabinet } from '../../../editing/application/projects/editor-scene';
import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';
import { resizedBayWeights } from '../../../furniture/domain/preset-builder';
import type { createWardrobeGeometry } from '../../../furniture/domain/geometry/wardrobe-geometry';
import type { Size, SizeLimits } from '../../domain/pieces/piece-model';
import { plinthOf, wardrobePanelThickness } from '../../../furniture/domain/wardrobe/carcass';
import { keepDoorsEqual } from '../../../furniture/domain/wardrobe/equal-doors';
import { savedShape, toppedShape } from '../../../furniture/domain/wardrobe/shape/own-top';
import { isRegularShape, maxHeight, regularShape, resizeShape, resolveShape, shapePanels, shapeProblems } from '../../../furniture/domain/wardrobe/shape/wardrobe-shape';
import type { createCeilingCommands } from './ceiling-commands';
import type { PieceDesignCommands } from '../../../furniture/application/commands/piece-design-commands';
import { createDrawerRefits } from '../../../furniture/application/commands/drawer-refits';

type Geometry = ReturnType<typeof createWardrobeGeometry>;
/** Where a piece stands, however it is turned. */
interface Spot { readonly x: number; readonly y: number; readonly z: number }

/** A size asked of a piece. */
interface AskedSize {
  readonly key: 'w' | 'h' | 'd'; readonly axis: keyof Size;
  /** The size as near as the piece's own limits allow, and as what is in it allows too. */
  readonly asked: number; readonly requested: number;
}
/** What a piece was before its new size: what it is taken back to. */
interface BeforeSize { readonly state: EditorDesign; readonly pose: Spot; /** The inside widths of its bays. */ readonly widths: readonly number[] }
/** A piece's top at its new size, and where the piece stands with it. */
interface TopAtSize { readonly shape: WardrobeShape | undefined; readonly pose: Spot }

/** The size a piece is made for a value typed or dragged to, held to its limits; null for what is no size. An appliance housing
 * is no wider than its appliance, and a set of bins goes in the widths it is made for. */
export function askedSize(key: string, value: number, limits: SizeLimits, design: Pick<PieceDesignCommands, 'limitWidth'>, geometry: Pick<Geometry, 'minTotal'>): AskedSize | null {
  const axis = key === 'w' ? 'width' : key === 'd' ? 'depth' : key === 'h' ? 'height' : null, range = axis && limits[axis];
  if (!axis || !range || !Number.isFinite(value)) return null;
  const asked = Math.max(range[0], Math.min(range[1], Math.round(value * 10) / 10));
  return { key: key as AskedSize['key'], axis, asked, requested: key === 'w' ? design.limitWidth(asked, Math.max(range[0], geometry.minTotal()), range[1]) : asked };
}

/** The piece as it was before its new size. */
export function takeBackSize(cabinet: EditorCabinet, { state, pose }: BeforeSize) {
  Object.assign(cabinet.state, state);
  Object.assign(cabinet, pose);
  cabinet.state.shape = state.shape;
}

/** What a new width made of a slope, which it scales: its longest panel's angle now. Undefined for a piece with no top of its
 * own, or one that follows the ceiling. */
export function slopeNote({ shape, w }: EditorDesign): string | undefined {
  if (!shape || shape.template === 'room') return undefined;
  const longest = shapePanels(shape).filter(p => p.kind === 'top').sort((a, b) => b.length - a.length)[0];
  return longest && 'Width ' + w + ' cm · top panel now ' + Math.round(longest.angle) + '°';
}

interface ResizePorts {
  readonly studioCtx: StudioContext;
  readonly report: (message: string) => void;
  readonly ceilings: Pick<ReturnType<typeof createCeilingCommands>, 'shapeBlocked'>;
  /** A front that rises with its rear following as far as the ceiling lets it. */
  readonly growFrontShape: (cabinet: EditorCabinet, shape: WardrobeShape, original: WardrobeShape, frame: { w: number; x: number; z: number }) => WardrobeShape;
}
/** The steps of a new size, under the studio's items. */
export function createCabinetResize({ studioCtx, report, ceilings, growFrontShape }: ResizePorts) {
  requireStudioCtx(studioCtx, 'createCabinetResize');
  const { refitDrawers } = createDrawerRefits({ studioCtx });

  /** The piece's top at its new size, standing at `pose`. A height the ceiling does not allow is taken with a front that rises
   * alone, or by a piece that hangs lower for it, where nothing is in its way there; null where neither will do. */
  function topAtSize(cabinet: EditorCabinet, { key, requested }: AskedSize, pose: Spot, inTheWay: (candidate: EditorCabinet) => boolean): TopAtSize | null {
    const { state } = cabinet;
    const shape = state.shape && key !== 'd' ? resizeShape(state.shape, state.w, key === 'w' ? requested : state.w, state.h, key === 'h' ? requested : state.h) : state.shape;
    if (key !== 'h') return { shape, pose };
    const top = shape ?? regularShape(state.w, requested);
    if (!ceilings.shapeBlocked({ ...cabinet, ...pose }, top)) return { shape, pose };
    if (requested <= state.h) return null;
    const original = resolveShape(studioCtx, state), front = growFrontShape(cabinet,
      { ...top, template: 'custom', back: original.back ?? original.top.map(p => p.y) }, original, { w: state.w, x: pose.x, z: pose.z });
    if (!ceilings.shapeBlocked({ ...cabinet, ...pose }, front)) return { shape: savedShape(front), pose };
    if (pose.y < requested - state.h) return null;
    const lowered = { ...pose, y: pose.y - (requested - state.h) };
    return !inTheWay({ ...cabinet, ...lowered, state: { ...state, h: requested } })
      && !ceilings.shapeBlocked({ ...cabinet, ...lowered }, top) ? { shape, pose: lowered } : null;
  }

  /** Why a piece cannot be built with that top at its new width; undefined where it can. */
  function topProblem(state: EditorDesign, { key, requested }: AskedSize, shape: WardrobeShape | undefined): string | undefined {
    if (!shape || key === 'd') return undefined;
    return shapeProblems(toppedShape({ ...state, shape }, shape), key === 'w' ? requested : state.w, wardrobePanelThickness(studioCtx, state), plinthOf(state))[0];
  }

  /** The new width kept wide enough for the modules, the skeleton and the bays following it. */
  function settleWidth(state: EditorDesign, previous: EditorDesign, geometry: Geometry) {
    const minimum = geometry.minTotal();
    if (state.w < minimum) {
      state.w = minimum;
      report('Narrowest width that keeps all your modules: ' + minimum + ' cm');
    }
    // Clamping to the narrowest width must keep the skeleton in step.
    if (state.shape) state.shape = resizeShape(state.shape, state.shape.top[state.shape.top.length - 1]!.x, state.w, state.h, state.h);
    state.wt = resizedBayWeights(studioCtx, previous, state);
  }
  /** The size put on the piece, with the top and the place it has there; what is in it waits for `refitInside`. */
  function applySize(cabinet: EditorCabinet, { key, requested }: AskedSize, { shape, pose }: TopAtSize, before: BeforeSize, geometry: Geometry) {
    const { state } = cabinet;
    Object.assign(cabinet, pose);
    state.shape = shape;
    state[key] = requested;
    // The skeleton's tallest point is the cabinet height.
    if (state.shape) state.h = maxHeight(state.shape);
    state.n = Math.min(state.n, geometry.maxN());
    chooseInside(cabinet, { bay: Math.min(cabinet.chosen.bay, state.n - 1) });
    if (key === 'w') settleWidth(state, before.state, geometry);
    // Preview and commit use the same fitted top at the new footprint and pose.
    if (state.shape?.template === 'room' && key === 'h') state.shape.template = 'custom';
  }

  /** What is in the piece fitted to its new size: the bay with something in the way of it, if any. */
  function refitInside(state: EditorDesign, key: AskedSize['key'], before: BeforeSize, design: Pick<PieceDesignCommands, 'refitAfterSize'>, geometry: Geometry): number | undefined {
    const previous = before.state;
    // Doors that were equal stay so: the bays and the boards behind are set out for them, then refitted as at any width.
    const equal = key === 'w' ? keepDoorsEqual(studioCtx, previous, state) : null;
    if (equal) Object.assign(state, equal);
    let tight: readonly number[] = [];
    const refit = () => { tight = design.refitAfterSize(key === 'h' ? state.h - previous.h : 0, equal ? undefined : before.widths); };
    if (key === 'h' && isRegularShape(state.shape)) refitDrawers(previous, state, refit); else refit();
    return tight[0] ?? state.dividers.find((d, j) => !geometry.dividerValid(d, j))?.i;
  }
  return { topAtSize, topProblem, applySize, refitInside };
}
