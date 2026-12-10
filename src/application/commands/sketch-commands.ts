import { stampNewPiece } from '../../domain/catalog/stamp';
import type { CatalogPort } from '../../domain/catalog/catalog-port';
import type { OffersFitting } from '../../domain/wardrobe/fitting-offer';
import { createInitialDesign } from '../../domain/wardrobe/default-design';
import type { EditorCabinet } from '../projects/editor-scene';
import { createEditorState } from '../projects/editor-state';
import { sketchToDesign } from '../../domain/sketch/sketch-design';
import { designToSketch, type SketchRead } from '../../domain/sketch/sketch-read';
import { sketchProblems, type SketchProblem } from '../../domain/sketch/sketch-rules';
import { furnitureModule } from '../../domain/furniture/furniture';
import type { BoardDecorSKU } from '../../domain/materials/decor-types';
import type { Sketch } from '../../domain/sketch/sketch';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';

/** A new piece a sketch makes is built on: a new piece of its storage preset as Add furniture makes one (B75), else the
 * plain stamped wardrobe. */
export function newSketchPiece(catalog: CatalogPort, preset?: string): EditorDesign {
  if (preset !== undefined) return createEditorState(catalog, preset);
  return stampNewPiece(createInitialDesign(), catalog.stamp).design;
}

export interface SketchCheck { readonly design: EditorDesign; readonly problems: readonly SketchProblem[] }

/**
 * Sketches in the editor: a piece read as a sketch to redraw it, a sketch checked as it is drawn, and a sketch put into
 * a piece as one undo step. The piece keeps its name, place, materials, front style and what it holds; its size, boards,
 * fittings and doors become the sketch's.
 */
export function createSketchCommands({ active, checkpoint, catalog, materials, offersFitting }: {
  active(): EditorCabinet;
  checkpoint(): void;
  /** The business's catalog: a new piece a sketch makes is stamped with it (B78). */
  catalog: CatalogPort;
  /** The materials the business offers: a glazed door takes its decor from them (B78). */
  materials: readonly BoardDecorSKU[];
  /** What the business offers (B23): a sketch builds and reads its spaces with the fittings it offers. */
  offersFitting: OffersFitting;
}) {
  /** The design a sketch makes, from the piece it redraws (or a fresh one of the sketch's preset), and every problem to
   * put right first. */
  function check(sketch: Sketch, base?: EditorDesign): SketchCheck {
    const { design, leaves } = sketchToDesign(sketch, offersFitting, base ?? newSketchPiece(catalog, sketch.preset), materials);
    return { design, problems: sketchProblems(sketch, design, offersFitting, leaves) };
  }
  /** The sketch into a piece, as it stands: no undo step of its own (a new piece's is the one adding it). */
  function apply(cabinet: EditorCabinet, sketch: Sketch): SketchCheck {
    const result = check(sketch, cabinet.state);
    if (result.problems.length) return result;
    Object.assign(cabinet.state, result.design, { sel: 0, item: -1, divider: -1, space: null });
    // Drawn by hand: Auto design proposes again only when asked.
    cabinet.state.profile = { ...cabinet.state.profile, engaged: false };
    return result;
  }
  return {
    check,
    apply,
    /** The selected piece as a sketch, or why it cannot be one. */
    read(): SketchRead {
      const state = active().state;
      return furnitureModule(state).sketch ? designToSketch(state, offersFitting) : { ok: false, message: 'Only wardrobes and storage pieces can be redrawn as a sketch.' };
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
