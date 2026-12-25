import { type StudioContext, requireStudioCtx } from '../../catalogue/domain/studio-context';
import type { EditorCabinet, EditorScene } from '../../editing/application/projects/editor-scene';
import { sectionOf, WORKSHOP, type SectionId } from '../../layout/domain/pieces/left-bar-sections';
import { createRunFit } from '../../layout/application/commands/run-fit';
import { furnitureContexts } from '../../layout/domain/pieces/contextual-actions.js';
import { standsInRuns } from '../../design/domain/furniture/furniture-traits';
import { sectionWidths } from '../../furniture/domain/wardrobe/shape/wardrobe-shape';
import { doorOffers } from '../../doors/domain/door-offers';
import { lengthWithUnit } from '../../kit/presentation/length-unit-state';

/** One thing to do next: the tool that does it, and what a phone offers it with over its bar (toolbar-suggestion.ts). */
export interface NextStep {
  /** What it is counted as. */
  readonly step: string;
  readonly tool: string;
  /** `key` is what a close is remembered by: the same offer for the same state of the same thing stays closed. */
  readonly offer?: { readonly key: string; readonly action: string; readonly text: string };
}

export interface NextStepsPorts {
  readonly model: { readonly scene: EditorScene };
  readonly studioCtx: StudioContext;
}

const DRAWINGS: NextStep = { step: 'drawings', tool: WORKSHOP };
/** What follows with no piece chosen. A part of the room or of a piece has nothing in particular to follow. */
const STEPS: Readonly<Record<string, readonly NextStep[]>> = { none: [{ step: 'add-furniture', tool: 'add' }], all: [DRAWINGS], run: [DRAWINGS] };
/** The section of the left bar that a step is taken in: its own tool's, or for one without a section the one that offers it. */
const OFFERED_IN: Readonly<Record<string, SectionId>> = { 'fit-run': 'size' };
export const stepSection = ({ tool }: NextStep): SectionId | undefined => sectionOf(tool)?.id ?? OFFERED_IN[tool];

/**
 * The next thing to do with what is selected, most useful first: its section is marked in the left bar, and a phone offers
 * it over its bar where the step says how. Both take the first whose tool the selection has and can use now, so nothing is
 * offered that would be refused: a kitchen that stops short of its wall is fitted to it; a piece with nothing inside gets
 * its fittings, an open one its doors, and one that is whole is shown as it is built.
 */
export function createNextSteps({ model, studioCtx }: NextStepsPorts) {
  requireStudioCtx(studioCtx, 'createNextSteps');
  const { fittableGap } = createRunFit({ studioCtx });
  const isPiece = (selection: string) => (furnitureContexts as readonly string[]).includes(selection);
  /** A kitchen that stops short of the wall beside it. */
  function toTheWall(): NextStep[] {
    const gap = fittableGap(model.scene);
    return gap ? [{ step: 'fit-to-wall', tool: 'fit-run', offer: { key: 'fit:' + gap.key, action: 'Fit to wall', text: lengthWithUnit(gap.left + gap.right) + ' free between the kitchen and the wall.' } }] : [];
  }
  /** Nothing closes the piece yet, and doors can hang on it. */
  const takesDoors = ({ state }: EditorCabinet) => state.doors === 'none' && doorOffers(studioCtx, state, sectionWidths(studioCtx, state)).offers.length > 0;
  function ofPiece(piece: EditorCabinet): NextStep[] {
    // A fixed shelf is a board of the piece, not one of its items.
    if (piece.state.secs.every(items => !items.length) && !piece.state.dividers.some(board => board.orientation === 'horizontal')) {
      return [{ step: 'auto-design', tool: 'auto', offer: { key: 'auto:' + piece.id, action: 'Auto design', text: 'Empty inside. Plan it from what you own.' } },
        { step: 'add-fittings', tool: 'add-item' }];
    }
    const closed = piece.state.doors && piece.state.doors !== 'none';
    return [...(takesDoors(piece) ? [{ step: 'add-doors', tool: 'handles' }] : []),
      { step: 'make', tool: 'make', offer: { key: 'make:' + piece.id, action: 'Make', text: closed ? 'Filled and closed. See how it is built.' : 'Filled. See how it is built.' } }];
  }
  return function nextSteps(selection: string): readonly NextStep[] {
    const { wardrobes, activeWardrobe } = model.scene, piece = wardrobes.find(w => w.id === activeWardrobe), chosen = isPiece(selection);
    const wall = piece && (chosen || selection === 'run') && standsInRuns(piece.state) ? toTheWall() : [];
    // A room starts with its shape.
    if (selection === 'studio' && !model.scene.studio) return [{ step: 'room-shape', tool: 'room-size' }];
    return [...wall, ...(chosen ? piece ? ofPiece(piece) : [] : STEPS[selection] ?? [])];
  };
}
