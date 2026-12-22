import { startingStrip } from '../../domain/catalog/starting-values';
import type { StudioContext } from '../../domain/catalog/studio-context';
import { stripWidthKeyOf } from '../../domain/make/strip-parameters';
import { cabinetBox, carcassBox } from '../../domain/pieces/pieces';
import { wallBehind } from '../../domain/studio/wall-behind';
import { STRIP_SIDES, setWallStrips, stripProblem, withStrip, type StripSide } from '../../domain/wardrobe/wall-strips';
import type { EditorCabinet, EditorScene, EditorState } from '../projects/editor-scene';
import { createStripsFollow } from '../projects/strips-follow';

interface WallStripOptions {
  checkpoint(): void;
  discardCheckpoint(): void;
  report(message: string): void;
  active(): EditorCabinet;
  /** Sets the chosen piece's size without an undo step of its own. */
  resize(axis: 'w' | 'h', value: number): boolean;
}
/** A side of a piece a filler strip can go on now, or has one on. */
export interface WallStripOffer {
  readonly side: StripSide;
  /** The strip's width, the gap it closes (cm); none where there is no strip. */
  readonly width?: number | undefined;
}

const TENTH = .1 - 1e-6;
/** How many things stand in a piece: a strip never costs one of them. */
export const held = ({ n, secs, dividers }: EditorState) => n + dividers.length + secs.slice(0, n).reduce((sum, bay) => sum + bay.length, 0);
/** Puts a piece back as it was before an edit that did not come off, its design the same object the editor holds. */
export function putBack(cabinet: EditorCabinet, before: EditorCabinet): void {
  const { state } = cabinet;
  Object.assign(cabinet, before, { state });
  for (const key of Object.keys(state)) if (!Object.hasOwn(before.state, key)) delete state[key as keyof typeof state];
  Object.assign(state, before.state);
}

/**
 * Filler strips on the chosen piece, side by side: put on, taken off, made wider or narrower, each one undo step. A strip
 * closes the gap there is. Where the piece touches the wall, or another width is asked for, the carcass gives way (or
 * grows) on that side alone and its other side stays; what is inside must fit, else the edit is refused with the reason.
 */
export function createWallStripCommands(studioCtx: StudioContext, getScene: () => EditorScene, options: WallStripOptions) {
  const { checkpoint, discardCheckpoint, report, active, resize } = options;
  const { gapOf, offers } = createStripsFollow({ studioCtx });
  return {
    /** The sides of the chosen piece a strip can go on, or has one on: those with a wall, or the ceiling, within reach. */
    wallStripOffers(): WallStripOffer[] {
      const cabinet = active();
      return STRIP_SIDES.flatMap((side): WallStripOffer[] => {
        const width = cabinet.state.wallStrips?.[side];
        if (stripProblem(cabinet.state, side)) return [];
        return width !== undefined ? [{ side, width }] : gapOf(getScene(), cabinet, side) !== undefined ? [{ side }] : [];
      });
    },
    /** The wall behind the chosen piece, by its id, where a side wall stands beside the piece that meets it: what is measured
     * at three heights for the strips there (studio/wall-widths.ts). */
    wallToMeasure(): string | null {
      const cabinet = active(), { wardrobes, studio } = getScene(), others = wardrobes.filter(c => c !== cabinet).map(c => cabinetBox(studioCtx, c));
      const behind = wallBehind(carcassBox(studioCtx, cabinet), others, studio);
      return behind?.sides.length ? behind.wall.id : null;
    },
    /** Puts a strip on this side (`width` in cm; none given: the gap there is where a strip closes it, else the business's
     * usual width), or takes it off (null). */
    setWallStrip(side: StripSide, width?: number | null): boolean {
      const cabinet = active(), { state } = cabinet, was = state.wallStrips?.[side];
      if (width === null) {
        if (was === undefined) return false;
        checkpoint();
        setWallStrips(state, withStrip(state.wallStrips, side, undefined));
        return true;
      }
      const problem = stripProblem(state, side), gap = problem ? undefined : gapOf(getScene(), cabinet, side);
      if (gap === undefined) {
        report(problem ?? (side === 'top' ? 'No level ceiling is close enough over this piece for a filler strip.' : 'No wall is close enough beside this piece for a filler strip.'));
        return false;
      }
      const wanted = Math.round((width ?? was ?? (offers(cabinet, side, gap) ? gap : startingStrip(state, side, studioCtx.stamp.parameters))) * 10) / 10;
      const refused = studioCtx.limits.refusal(studioCtx, stripWidthKeyOf(side), state, Math.round(wanted * 10));
      if (refused) { report(refused.message); return false; }
      if (was === wanted && gap === wanted) return false;
      const before = structuredClone(cabinet), give = wanted - gap, axis = side === 'top' ? 'h' : 'w';
      checkpoint();
      if (Math.abs(give) > TENTH) {
        const size = Math.floor((state[axis] - give) * 10 + 1e-6) / 10, turn = cabinet.angle * Math.PI / 180;
        // The other side stays: its middle moves by half of what the carcass changes by.
        const shift = side === 'top' ? 0 : (size - state.w) / 2 * (side === 'left' ? -1 : 1);
        cabinet.x += Math.cos(turn) * shift; cabinet.z -= Math.sin(turn) * shift;
        const inside = held(state), reached = resize(axis, size) ? gapOf(getScene(), cabinet, side) : undefined;
        if (reached === undefined || Math.abs(reached - wanted) > TENTH || held(state) < inside) {
          putBack(cabinet, before);
          discardCheckpoint();
          report(give > 0 ? 'There is no room for that strip: what is inside needs the piece as it is.' : 'This piece cannot be made that much larger, so the strip stays as wide as it is.');
          return false;
        }
      }
      setWallStrips(state, withStrip(state.wallStrips, side, gapOf(getScene(), cabinet, side)));
      return true;
    },
  };
}
