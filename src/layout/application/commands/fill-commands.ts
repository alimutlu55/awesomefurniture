import type { StripSide } from '../../../design/domain/wardrobe/wall-strips';
import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';
import { furnitureModule } from '../../../furniture/domain/furniture';
import { standsInRuns } from '../../../design/domain/furniture/furniture-traits';
import { equalDoors } from '../../../furniture/domain/wardrobe/equal-doors';
import { setWallStrips, withStrip } from '../../../furniture/domain/wardrobe/wall-strips';
import type { EditorCabinet, EditorScene } from '../../../editing/application/projects/editor-scene';
import { createStripsFollow } from '../projects/strips-follow';
import { FILL_REACH, createAlignTargets } from './align-commands';
import { createOpeningRoom } from './opening-room';
import { createWallFit, type FitAsked, type HeightFit } from './wall-fit';
import { held, putBack } from './wall-strip-commands';

interface Ports {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
  getScene(): EditorScene;
  active(): EditorCabinet | undefined;
  checkpoint(): void;
  discardCheckpoint(): void;
  report(message: string): void;
  /** Sets the selected cabinet's size without a checkpoint of its own. */
  resize(axis: 'w' | 'h', value: number): boolean;
}
/** What filling the space beside the selected piece comes to, for the button that does it: fitted between two walls, or a
 * wall and something else, `space` apart; or grown by the `space` left beside it. Centimetres.
 * `strips`: how many of its ends a filler strip then closes. */
export interface FillOffer { readonly between: 'walls' | 'wall' | 'pieces'; readonly space: number; readonly strips: number }

/** Filling the gap beside a piece. Kitchen units stand between walls and neighbours that are rarely a whole number of
 * unit widths apart, and a cabinet maker fills what is left by making a unit wider (up to FILL_REACH each side). A
 * wardrobe, chest or sideboard between two walls or neighbours (an alcove, a wall between two corners) fills the whole
 * stretch between them, as wide as it may be: the built-in people draw rooms for, made to slide in with a filler strip at
 * each wall (wall-fit.ts). The same rule takes it up to the ceiling. */
export function createFillCommands({ getScene, active, checkpoint, discardCheckpoint, report, resize, studioCtx }: Ports) {
  requireStudioCtx(studioCtx, 'createFillCommands');
  // The exact distance between the faces: a gap's `distance` is rounded for showing, and adding rounded gaps can come
  // out a fraction of a millimetre wider than the room there is.
  const { measureAround } = createAlignTargets({ studioCtx });
  const exact = (g: { from: { x: number; z: number }; to: { x: number; z: number } }) => Math.hypot(g.to.x - g.from.x, g.to.z - g.from.z);
  const { roomBeforeOpening } = createOpeningRoom({ studioCtx }), { across, under } = createWallFit({ studioCtx }), { gapOf, offers } = createStripsFollow({ studioCtx });
  /** The gaps beside a unit in a run: it slides and widens a little either side, to close a gap in its run. */
  const near = (cabinet: EditorCabinet) => measureAround(getScene(), cabinet, ['left', 'right']).gaps
    .map(g => ({ ...g, distance: roomBeforeOpening(getScene(), cabinet, g.side as 'left' | 'right', exact(g)) })).filter(g => g.distance > .05 && g.distance <= FILL_REACH);
  /** How much wider a unit in a run can grow: the gaps, but never past the widest this kind of furniture is made. */
  const room = (cabinet: EditorCabinet) => {
    // Whole millimetres, rounded down: rounded up, a 29.996 cm gap would be offered as 30 and the piece refused for overlapping.
    const gaps = Math.floor(near(cabinet).reduce((sum, g) => sum + g.distance, 0) * 10 + 1e-6) / 10;
    return Math.max(0, Math.min(gaps, furnitureModule(cabinet.state).sizes(studioCtx, cabinet.state).w[1] - cabinet.state.w));
  };
  /** The selected piece fitted into the space beside it, where that changes it. */
  const fitOf = (cabinet: EditorCabinet | undefined) => { const fit = cabinet && across(getScene(), cabinet); return !fit || 'refused' in fit || fit.stands ? null : fit; };
  /** How much wider filling the room beside the selected piece makes it (0 when none). */
  const fillableSpace = () => {
    const cabinet = active(), fit = fitOf(cabinet);
    return !cabinet ? 0 : standsInRuns(cabinet.state) ? room(cabinet) : fit ? Math.max(0, Math.round((fit.width - cabinet.state.w) * 10) / 10) : 0;
  };
  /** Moves a piece along its width. */
  const slide = (cabinet: EditorCabinet, by: number) => {
    const turn = cabinet.angle * Math.PI / 180;
    cabinet.x += Math.cos(turn) * by; cabinet.z -= Math.sin(turn) * by;
  };

  function fillRun(cabinet: EditorCabinet): boolean {
    const space = room(cabinet);
    if (space < .05) { report('There is no gap beside this cabinet to fill.'); return false; }
    // Whole millimetres, rounded down: never into the neighbour. The unit first slides to the middle of its gaps, so that
    // growing evenly on both sides takes up each of them exactly.
    const gaps = near(cabinet), left = gaps.find(g => g.side === 'left')?.distance ?? 0, right = gaps.find(g => g.side === 'right')?.distance ?? 0;
    const before = { x: cabinet.x, z: cabinet.z };
    checkpoint();
    slide(cabinet, (right - left) / 2);
    if (resize('w', Math.floor((cabinet.state.w + space) * 10 + 1e-6) / 10)) return true;
    Object.assign(cabinet, before);
    discardCheckpoint();
    return false;
  }
  /** Gives the piece its fitted size, then the strips that close its gaps, or puts it back whole: what is inside must
   * fit. One undo step. */
  function fitted(cabinet: EditorCabinet, axis: 'w' | 'h', size: number, sides: readonly StripSide[], shift = 0): boolean {
    const { state } = cabinet, before = structuredClone(cabinet), inside = held(state);
    checkpoint();
    slide(cabinet, shift);
    if (Math.abs(state[axis] - size) > 1e-6 && !(resize(axis, size) && Math.abs(state[axis] - size) < .05 && held(state) >= inside)) {
      putBack(cabinet, before);
      discardCheckpoint();
      report(size < state[axis] ? 'There is no room for that strip: what is inside needs the piece as it is.' : 'What is inside this piece does not take that size.');
      return false;
    }
    for (const side of sides) {
      const gap = gapOf(getScene(), cabinet, side);
      if (gap !== undefined && offers(cabinet, side, gap)) setWallStrips(state, withStrip(state.wallStrips, side, gap));
    }
    return true;
  }
  return {
    fillableSpace,
    /** What fitting the selected piece into the space beside it would do; null where there is nothing to do, or it is a
     * unit of a run. */
    fillOffer(): FillOffer | null {
      const fit = fitOf(active());
      if (!fit) return null;
      const strips = Object.keys(fit.strips).length;
      return fit.second || fit.between === 'pieces' ? { between: 'pieces', space: fillableSpace(), strips } : { between: fit.between, space: fit.space, strips };
    },
    /** Fits the selected piece into the space beside it, between the walls or neighbours on either side: one undo step.
     * At a wall it leaves the gap its filler strip closes, and its doors are made equal. */
    fillSpace(asked: FitAsked = {}): boolean {
      const cabinet = active();
      if (cabinet && standsInRuns(cabinet.state)) return fillRun(cabinet);
      const fit = cabinet && across(getScene(), cabinet, asked);
      if (!cabinet || !fit || 'refused' in fit || fit.stands) { report(fit && 'refused' in fit ? fit.refused : 'There is no gap beside this cabinet to fill.'); return false; }
      if (!fitted(cabinet, 'w', fit.width, Object.keys(fit.strips) as StripSide[], fit.shift)) return false;
      const doors = asked.keepBays ? null : equalDoors(studioCtx, cabinet.state);
      if (doors && 'placed' in doors) Object.assign(cabinet.state, doors.placed);
      if (fit.second) report('This is as wide as one piece can be. A second one fits beside it.');
      return true;
    },
    /** What the selected piece fitted up to the ceiling comes to, or why it cannot be; null where there is nothing to do,
     * and for a low piece (a chest, a desk), one that would more than double: it is not meant to go up there. */
    ceilingOffer(): HeightFit | { readonly refused: string } | null {
      const cabinet = active(), fit = cabinet && under(getScene(), cabinet);
      if (!cabinet || !fit || 'stands' in fit && fit.stands) return null;
      return cabinet.state.h * 2 < ('refused' in fit ? furnitureModule(cabinet.state).sizes(studioCtx, cabinet.state).h[1]! : fit.height) ? null : fit;
    },
    /** Makes the selected piece as high as it can still be stood up under the ceiling over it, and closes the rest with a
     * filler strip: one undo step. */
    fillHeight(): boolean {
      const cabinet = active(), fit = cabinet && under(getScene(), cabinet);
      if (!cabinet || !fit || 'refused' in fit || fit.stands) { report(fit && 'refused' in fit ? fit.refused : 'There is no gap over this piece to fill.'); return false; }
      return fitted(cabinet, 'h', fit.height, ['top']);
    },
  };
}
