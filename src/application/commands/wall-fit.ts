import { startingStrip } from '../../domain/catalog/starting-values';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import { piecefronts } from '../../domain/drawings/fronts';
import { furnitureModule, standsInRuns } from '../../domain/furniture/furniture';
import { hangsOnWall } from '../../domain/furniture/piece-stand';
import { stripWidthKeyOf } from '../../domain/make/strip-parameters';
import { cabinetBox } from '../../domain/pieces/pieces';
import { gapAtFront, levelCeiling } from '../../domain/studio/strip-gap';
import { wardrobePanelThickness } from '../../domain/wardrobe/carcass';
import { handleExtent, resolveLeafHandle } from '../../domain/wardrobe/handles';
import { isRegularShape } from '../../domain/wardrobe/shape/wardrobe-shape';
import { fitAcross, fitUnder, type FitSide, type FitStrip, type Refused } from '../../domain/wardrobe/wall-fit';
import { stripProblem, type StripSide } from '../../domain/wardrobe/wall-strips';
import type { EditorCabinet, EditorScene, EditorState } from '../projects/editor-scene';
import { createAlignTargets } from './align-commands';
import { createOpeningRoom } from './opening-room';

type Side = 'left' | 'right';
/** A piece fitted between what stands at its two sides. Centimetres. */
export interface WidthFit {
  readonly width: number;
  /** How far its middle moves, along its width. */
  readonly shift: number;
  /** The strips that then close its gaps, each as wide as its gap. */
  readonly strips: { readonly left?: number; readonly right?: number };
  /** Between two walls, a wall and something else, or neither. */
  readonly between: 'walls' | 'wall' | 'pieces';
  /** The space between the two. */
  readonly space: number;
  /** The space is wider than the piece can be made: it fits a second one beside it. */
  readonly second: boolean;
  /** The piece stands so already. */
  readonly stands: boolean;
}
/** What a design an agent describes says of the fit; a tap says nothing. */
export interface FitAsked {
  /** Sides that are to have no strip: the carcass goes up to what stands there. */
  readonly bare?: readonly StripSide[] | undefined;
  /** Its bays keep the widths they were given, equal doors or not. */
  readonly keepBays?: boolean | undefined;
}
export interface HeightFit { readonly height: number; readonly strip: number; readonly stands: boolean }

/** What a door open against the wall keeps free past its handle, in centimetres: a hand's play, and the wall not straight.
 * To confirm with a workshop. */
const HANDLE_PLAY = 1;
/** What a piece without strips keeps off each of the two walls it hangs or stands between, in millimetres, so it can be
 * put in at all. To confirm with a workshop. */
const PLAY = 5;
const SAME = .05;

/**
 * What the rule for fitting a piece into its space (domain/wardrobe/wall-fit.ts) comes to for a piece in a scene: what
 * stands at its sides and over it is read here, with the strips it has and those the business makes. A kitchen unit is not
 * fitted so: its run is (run-fit.ts).
 */
export function createWallFit({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createWallFit');
  const { measureAround } = createAlignTargets({ studioCtx }), { roomBeforeOpening } = createOpeningRoom({ studioCtx });
  const others = (scene: EditorScene, cabinet: EditorCabinet) => scene.wardrobes.filter(c => c.id !== cabinet.id).map(c => cabinetBox(studioCtx, c));

  /** How far a door hung at this end of the piece needs the wall away, for its handle, in millimetres; 0 where none is. */
  function handleRoom(state: EditorState, side: Side): number {
    const board = wardrobePanelThickness(studioCtx, state);
    const doors = piecefronts(studioCtx, state).fronts.filter(f => f.opens === 'side' && f.hinge === side && (side === 'left' ? f.x0 < board : f.x1 > state.w - board));
    return Math.ceil(Math.max(0, ...doors.map(f => {
      const handle = resolveLeafHandle(studioCtx, state.materials, f.handle);
      return (handle.none ? 0 : handleExtent(handle, f.y1 - f.y0).proud) + HANDLE_PLAY;
    })) * 10 - 1e-6);
  }
  /** The strip a side would have: the one the person gave a width, else a new one of the usual width. */
  const stripAt = (state: EditorState, side: StripSide): Omit<FitStrip, 'least'> | undefined => stripProblem(state, side) ? undefined : {
    width: Math.round((state.wallStrips?.[side] ?? startingStrip(state, side, studioCtx.stamp.parameters)) * 10), kept: state.wallStrips?.[side] !== undefined,
    offered: studioCtx.limits.limitFor(studioCtx, stripWidthKeyOf(side), state),
  };

  /** The piece fitted between what stands at its left and its right; null where one side is open floor. */
  function across(scene: EditorScene, cabinet: EditorCabinet, { bare = [] }: FitAsked = {}): WidthFit | Refused | null {
    const { state } = cabinet;
    if (standsInRuns(state)) return null;
    const gaps = measureAround(scene, cabinet, ['left', 'right']).gaps, around = others(scene, cabinet), box = cabinetBox(studioCtx, cabinet);
    const at = (side: Side) => {
      const gap = gaps.find(g => g.side === side);
      if (!gap) return null;
      // The exact distance between the faces: a gap's `distance` is rounded for showing.
      const near = Math.hypot(gap.to.x - gap.from.x, gap.to.z - gap.from.z), free = roomBeforeOpening(scene, cabinet, side, near), wall = gap.target === 'wall' && free > near - SAME;
      const front = wall ? gapAtFront(box, around, scene.studio, side) : undefined, strip = front === undefined || bare.includes(side) ? undefined : stripAt(state, side);
      // Where the wall leans in towards the back, the carcass meets it there before it does at the front.
      return { wall, space: (front ?? free) * 10, lean: Math.max(0, (front ?? free) - near) * 10, strip };
    };
    const left = at('left'), right = at('right');
    if (!left || !right) return null;
    const between = left.wall && right.wall ? 'walls' : left.wall || right.wall ? 'wall' : 'pieces';
    // Where neither wall can have a strip (a piece on the wall, a rounded corner at both ends) it still has to go in.
    const play = between === 'walls' && !left.strip && !right.strip && !bare.length ? PLAY : 0;
    const side = (key: Side, { space, lean, strip }: typeof left): FitSide => ({ space, off: lean + play, ...(strip ? { strip: { ...strip, least: Math.max(lean, handleRoom(state, key)) } } : {}) });
    const [min, max] = furnitureModule(state).sizes(studioCtx, state).w, fit = fitAcross({ width: state.w * 10, min: min * 10, max: max * 10 }, side('left', left), side('right', right));
    if ('refused' in fit) return fit;
    const width = fit.width / 10, shift = ((right.space - fit.right) - (left.space - fit.left)) / 20, strips = { ...(fit.strips.left ? { left: fit.strips.left / 10 } : {}), ...(fit.strips.right ? { right: fit.strips.right / 10 } : {}) };
    const closed = (['left', 'right'] as const).every(key => strips[key] === undefined || state.wallStrips?.[key] !== undefined);
    return { width, shift, strips, between, space: Math.floor(left.space + right.space + state.w * 10 + 1e-6) / 10, second: fit.second,
      stands: Math.abs(width - state.w) < SAME && (fit.second || Math.abs(shift) < SAME && closed) };
  }

  /** The piece fitted under the ceiling over it; null for one that hangs, or has another piece over it, or whose own top
   * follows the ceiling. */
  function under(scene: EditorScene, cabinet: EditorCabinet): HeightFit | Refused | null {
    const { state } = cabinet;
    if (standsInRuns(state) || hangsOnWall(state) || !isRegularShape(state.shape)) return null;
    const ceiling = levelCeiling(cabinetBox(studioCtx, cabinet), others(scene, cabinet), scene.studio), strip = stripAt(state, 'top');
    if (ceiling === undefined) return null;
    if (ceiling === 'uneven') return { refused: 'The ceiling is not level over this piece, so no filler strip closes the gap under it.' };
    if (!strip) return { refused: stripProblem(state, 'top')! };
    const [min, max] = furnitureModule(state).sizes(studioCtx, state).h;
    const fit = fitUnder({ depth: state.d * 10, min: min * 10, max: max * 10 }, (ceiling - (cabinet.y || 0)) * 10, strip);
    if ('refused' in fit) return fit;
    return { height: fit.height / 10, strip: fit.strip / 10, stands: Math.abs(fit.height / 10 - state.h) < SAME && state.wallStrips?.top !== undefined };
  }
  return { across, under };
}
