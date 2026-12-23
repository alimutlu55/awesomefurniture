import { layoutSketch, sketchBays } from '../../../furniture/domain/sketch/sketch-layout';
import { createCornerChanges } from '../../../furniture/application/commands/corner-commands';
import { createSketchCommands } from '../../application/commands/sketch-commands';
import type { TrackEvent } from '../../../usage/application/analytics-port';
import type { EditorCabinet } from '../../../editing/application/projects/editor-scene';
import { type StudioContext, requireStudioCtx } from '../../../catalogue/domain/studio-context';
import { plinthOf, wardrobePanelThickness } from '../../../furniture/domain/wardrobe/carcass';
import { presetChoice } from '../../../furniture/domain/piece-presets';
import { type Sketch } from '../../../design/domain/sketch/sketch';
import { emptyDrawing, type SketchDrawing } from '../../domain/sketch/sketch-panels';
import { drawingFromSketch } from '../../domain/sketch/sketch-recognize';
import { sketchToDesign } from '../../../furniture/domain/sketch/sketch-design';
import type { SketchProblem } from '../../../furniture/domain/sketch/sketch-rules';
import { createSketchSheet } from './sketch-sheet';
import { createIntroCard } from '../../../kit/presentation/components/intro-card';
import { SKETCH_INTRO } from './sketch-intro';
import type { SketchSheetPorts } from './sketch-sheet.ports';

/** A new sketch starts blank, as a sheet of paper, at a wardrobe's depth. */
const START_DEPTH = 60;

export interface SketchWiringPorts {
  readonly dom: SketchSheetPorts['dom'] & Pick<ReturnType<typeof import('../../../kit/presentation/editor-dom').createEditorDom>, '$'>;
  readonly lifetime: SketchSheetPorts['lifetime'];
  /** The selected piece. */
  active(): EditorCabinet;
  /** A new, empty piece of this outer size, of the storage preset when one is given, placed in view as Add furniture
   * places one (its undo step); null when there is no room. */
  addPiece(size: { w: number; h: number; d: number; preset?: string }): EditorCabinet | null;
  /** One undo step in the editor. */
  checkpoint(): void;
  /** The scene changed: rebuild it, the panels and the undo buttons, and frame the piece as a piece just added is framed. */
  refresh(): void;
  /** Closes the editor's own panels and menus before the sheet covers them. */
  closePanels(): void;
  toast(message: string): void;
  track: TrackEvent;
  /** The business's catalog: a new piece a sketch makes is stamped with it (B78). */
  studioCtx: StudioContext;
  /** What the business offers, and the size its storage pieces start at: the sheet's ready-made sketches and fittings. */
  offer: SketchSheetPorts['offer'];
  startOf: SketchSheetPorts['startOf'];
}

/**
 * Sketch in the editor: "Draw your own" in Add furniture opens a blank frame for a new piece, and the Sketch tool on a
 * selected wardrobe or storage piece opens it redrawn, ready to change. Built, the sketch is the piece, in one undo step.
 */
export function createSketchWiring({ dom, lifetime, active, addPiece, checkpoint, refresh, closePanels, toast, track, studioCtx, offer, startOf }: SketchWiringPorts) {
  requireStudioCtx(studioCtx, 'createSketchWiring');
  const { cornerOffer } = createCornerChanges({ studioCtx });
  const commands = createSketchCommands({ active, checkpoint, studioCtx });
  let mode: 'new' | 'redraw' = 'new', opened = 0, draft: SketchDrawing | null = null, built = false;
  const sheet = createSketchSheet({ studioCtx,
    dom, lifetime, offer, startOf,
    // A redraw keeps the piece's own boards: it is built on the piece, whatever template is dropped.
    boardsOf: preset => {
      const base = mode === 'redraw' ? active().state : commands.newPiece(preset);
      return { boardThickness: wardrobePanelThickness(studioCtx, base), plinthHeight: plinthOf(base) };
    },
    check: sketch => commands.check(sketch, mode === 'redraw' ? active().state : undefined),
    cornerOffer: design => cornerOffer(design),
    finish,
    // A new piece left unbuilt is kept as a draft: Draw your own opens on it again. The first time Sketch opens, it is
    // presented (its intro card); closed, the card goes too.
    shown: open => {
      if (open) { closePanels(); intro.offer(); } else { intro.close(); if (mode === 'new' && !built && sheet.drawing.panels.length) draft = sheet.drawing; }
    },
  });
  const intro = createIntroCard({
    dom, lifetime, host: sheet.root.querySelector<HTMLElement>('.sk-stage')!, opener: sheet.root, intro: SKETCH_INTRO,
    storage: () => { try { return globalThis.localStorage ?? null; } catch { return null; } },
    reducedMotion: () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  });

  function finish(sketch: Sketch): readonly SketchProblem[] {
    let problems: readonly SketchProblem[];
    if (mode === 'redraw') problems = commands.redraw(sketch);
    else {
      problems = commands.check(sketch).problems;
      if (!problems.length) {
        // A storage template's piece is made from its preset (B75); a redraw keeps the piece's own.
        const piece = addPiece({ w: sketch.w, h: sketch.h, d: sketch.d, ...presetChoice(studioCtx, sketch.preset) });
        if (!piece) return [{ path: 'frame', message: 'It does not fit in the room at that size. Make it smaller or move the furniture.' }];
        problems = commands.apply(piece, sketch).problems;
        draft = null;
        built = true;
      }
    }
    if (problems.length) return problems;
    refresh();
    const base = mode === 'redraw' ? active().state : commands.newPiece(sketch.preset);
    const stock = wardrobePanelThickness(studioCtx, base);
    const leaves = sketchToDesign(studioCtx, sketch, offer.offersFitting, base, studioCtx.offered('materials').map(entry => entry.item)).leaves.length;
    track('sketch_built', { mode, bays: sketchBays(sketch, stock).length, spaces: layoutSketch(sketch, stock, stock, plinthOf(base)).cells.length, leaves, duration_ms: Math.round(performance.now() - opened) });
    return [];
  }

  function openNew() {
    mode = 'new';
    built = false;
    opened = performance.now();
    const base = commands.newPiece();
    sheet.open(draft ?? emptyDrawing(START_DEPTH, wardrobePanelThickness(studioCtx, base), plinthOf(base)), 'Build in 3D');
    track('sketch_opened', { mode });
  }
  function openRedraw() {
    const read = commands.read();
    if ('message' in read) { toast(read.message); return; }
    mode = 'redraw';
    opened = performance.now();
    const state = active().state;
    sheet.open(drawingFromSketch(read.sketch, { x: 0 }, wardrobePanelThickness(studioCtx, state), plinthOf(state)), 'Update piece');
    track('sketch_opened', { mode });
  }
  // "Draw your own" lives in sheets drawn by other presenters (Add furniture): one delegated listener finds it.
  lifetime.listen(dom.$('#app'), 'click', (e: Event) => {
    if ((e.target as HTMLElement).closest('[data-sketch-new]')) openNew();
  });
  return { openNew, openRedraw, get active() { return sheet.active; }, close: () => sheet.close() };
}
