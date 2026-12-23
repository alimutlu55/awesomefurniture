import { furnitureOffer } from '../../../furniture/domain/furniture-offer';
import { stampNewPiece } from '../../../furniture/domain/catalog/stamp';
import { createInitialDesign } from '../../../furniture/domain/wardrobe/default-design';
import { nothingChosen, type EditorCabinet } from '../../../editing/application/projects/editor-scene';
import { createEditorState } from '../../../furniture/application/projects/editor-state';
import { sketchToDesign } from '../../../furniture/domain/sketch/sketch-design';
import { createCornerChanges } from '../../../furniture/application/commands/corner-commands';
import { CARCASS_CORNERS } from '../../../design/domain/wardrobe/shape/piece-corners';
import { designToSketch, type SketchRead } from '../../../furniture/domain/sketch/sketch-read';
import { sketchProblems, type SketchProblem } from '../../../furniture/domain/sketch/sketch-rules';
import { furnitureTraits } from '../../../design/domain/furniture/furniture-traits';
import { underCarcassTop } from '../../../furniture/domain/wardrobe/top-change';
import type { Sketch } from '../../../design/domain/sketch/sketch';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

export interface SketchCheck { readonly design: EditorDesign; readonly problems: readonly SketchProblem[] }

/**
 * Sketches in the editor: a piece read as a sketch to redraw it, a sketch checked as it is drawn, and a sketch put into
 * a piece as one undo step. The piece keeps its name, place, materials, front style and what it holds; its size, boards,
 * fittings and doors become the sketch's.
 */
export function createSketchCommands({ active, checkpoint, studioCtx }: {
  active(): EditorCabinet;
  checkpoint(): void;
  /** The business's catalog, the one input (B78): a new piece a sketch makes is stamped with it, a sketch builds and reads
   * its spaces with the fittings it offers (B23), and a glazed door takes its decor from the materials it offers. */
  studioCtx: StudioContext;
}) {
  const { cornerChange } = createCornerChanges({ studioCtx });
  const offersFitting = furnitureOffer(studioCtx).offersFitting, materials = studioCtx.offered('materials').map(entry => entry.item);
  /** A new piece a sketch makes is built on: a new piece of its storage preset as Add furniture makes one (B75), else the
   * plain stamped wardrobe. */
  function newPiece(preset?: string): EditorDesign {
    if (preset !== undefined) return createEditorState(studioCtx, preset);
    return stampNewPiece(studioCtx, createInitialDesign()).design;
  }
  /** The design a sketch makes, from the piece it redraws (or a fresh one of the sketch's preset), and every problem to
   * put right first. */
  function check(sketch: Sketch, base?: EditorDesign): SketchCheck {
    // Drawn under a top as thick as the sides, whatever its own (wardrobe/top-values.ts); its own is put back on what was drawn.
    const plain = underCarcassTop(studioCtx, base ?? newPiece(sketch.preset));
    const { design: drawn, leaves } = sketchToDesign(studioCtx, sketch, offersFitting, plain.design, materials), topped = plain.back(drawn);
    const design = 'design' in topped ? topped.design : drawn;
    const problems = [...sketchProblems(studioCtx, sketch, drawn, offersFitting, leaves), ...('refusal' in topped ? [{ path: 'frame', message: topped.refusal }] : [])];
    // The frame's corners through the corner command (D11): its method set, or the reason it cannot round them.
    if (!sketch.corners && !base?.corners) return { design, problems };
    const flags = Object.fromEntries(CARCASS_CORNERS.map(at => [at, sketch.corners?.[at]]));
    const rounded = cornerChange(design, { ...sketch.corners, ...flags });
    return 'refusal' in rounded ? { design, problems: [...problems, { path: 'frame', message: rounded.refusal }] } : { design: rounded.design, problems };
  }
  /** The sketch into a piece, as it stands: no undo step of its own (a new piece's is the one adding it). */
  function apply(cabinet: EditorCabinet, sketch: Sketch): SketchCheck {
    const result = check(sketch, cabinet.state);
    if (result.problems.length) return result;
    Object.assign(cabinet.state, result.design);
    cabinet.chosen = nothingChosen();
    // Drawn by hand: Auto design proposes again only when asked.
    cabinet.state.profile = { ...cabinet.state.profile, engaged: false };
    return result;
  }
  return {
    newPiece,
    check,
    apply,
    /** The selected piece as a sketch, or why it cannot be one. */
    read(): SketchRead {
      const state = active().state;
      return furnitureTraits(state).sketch ? designToSketch(studioCtx, underCarcassTop(studioCtx, state).design, offersFitting) : { ok: false, message: 'Only wardrobes and storage pieces can be redrawn as a sketch.' };
    },
    /** The selected piece redrawn from a sketch, as one undo step. Returns its problems; none means it was redrawn. */
    redraw(sketch: Sketch): readonly SketchProblem[] {
      const cabinet = active(), { problems } = check(sketch, cabinet.state);
      if (problems.length) return problems;
      checkpoint();
      return apply(cabinet, sketch).problems;
    },
  };
}
