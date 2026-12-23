/**
 * A new or copied piece, step by step: the size it is asked for, its design before a place is looked for, how high it goes, and
 * its bays and inside once it has its place. Where it goes is place-created-cabinet.ts; the order of the steps, what is said and
 * what is recorded is the command's (`addCabinet` in cabinet-piece-commands.ts).
 */
import type { ShapeTemplateId } from '../../../design/domain/wardrobe/shape/outline';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import type { EditorCabinet } from '../../../editing/application/projects/editor-scene';
import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';
import { piecePreset } from '../../../furniture/domain/piece-presets';
import { hangsOnWall } from '../../../design/domain/furniture/piece-stand';
import { kneeSpaceWeights } from '../../../furniture/domain/preset-builder';
import { createWardrobeGeometry } from '../../../furniture/domain/geometry/wardrobe-geometry';
import { sectionsUnder } from '../../domain/studio/studio-fit';
import { plinthOf, wardrobePanelThickness } from '../../../furniture/domain/wardrobe/carcass';
import { createFromTemplate } from '../../../furniture/domain/wardrobe/shape/shape-templates';
import { isRegularShape, maxHeight } from '../../../furniture/domain/wardrobe/shape/wardrobe-shape';
import { createDrawerRefits } from '../../../furniture/application/commands/drawer-refits';
import type { CreationSize } from './place-created-cabinet';

/** What a piece is placed by. A copy goes beside its `original`. A storage piece's stamped size is exact, as an asked size is:
 * never shrunk to the room. An axis asked for wins (a sketch of a storage template is drawn at its own size, B75); the stamped
 * size fills the rest. */
export function creationAsked(state: EditorDesign, size: CreationSize, original?: EditorCabinet): CreationSize {
  if (original) return { ...size, beside: { x: original.x, y: original.y || 0, z: original.z, angle: original.angle } };
  return state.piecePreset ? { ...size, w: size.w ?? state.w, h: size.h ?? state.h, d: size.d ?? state.d } : size;
}

/** How high a new piece goes, to its underside: one that hangs as asked, else as the business hangs one; any other on the floor. */
export const startingHeight = (state: EditorDesign, size: CreationSize, hangingHeight?: (design: EditorDesign) => number | undefined) =>
  hangsOnWall(state) ? size.bottom ?? hangingHeight?.(state) ?? 0 : 0;

/** The steps of a new piece, under the studio's items. */
export function createCreatedCabinets({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createCreatedCabinets');
  const { refitDrawers } = createDrawerRefits({ studioCtx });

  /** The size asked for (a design spec) and the starting shape set on a new design, before its place is worked out. */
  function startDesign(state: EditorDesign, asked: CreationSize, template: ShapeTemplateId | undefined) {
    for (const k of ['w', 'h', 'd'] as const) if (asked[k] !== undefined) state[k] = asked[k]!;
    if (!template || template === 'regular') return;
    const start = createFromTemplate(template, { studioCtx, w: state.w, h: state.h, maxN: 6, thickness: wardrobePanelThickness(studioCtx, state), plinth: plinthOf(state) });
    Object.assign(state, { shape: start.shape, n: start.n, wt: start.wt, h: maxHeight(start.shape) });
    delete state.openFloors;
  }

  /** Why nothing was added, of the copy's original or of the kind of piece asked for. */
  function noPlaceMessage(original: EditorCabinet | undefined, size: CreationSize, wall: string | undefined) {
    const label = original ? original.name : piecePreset(studioCtx, size.preset)?.name ?? 'Wardrobe';
    return label + (wall || (size.placementWall && !size.fallbackToRoom) ? ' does not fit on the selected wall.' : ' does not fit in the available room space.');
  }

  /** A new piece's bays for the width its place gave it, and on a wall it fills, for its shape there. */
  function settleBays(state: EditorDesign, built: EditorDesign, wall: string | undefined) {
    if (state.w !== built.w) state.wt = kneeSpaceWeights(studioCtx, state);
    if (!wall || !state.shape) return;
    const geometry = createWardrobeGeometry(studioCtx, () => state);
    Object.assign(state, sectionsUnder(state.shape, state.w, geometry.maxN(), wardrobePanelThickness(studioCtx, state)));
    delete state.openFloors;
  }
  /** What is in it fitted (`fit`) to where it stands. A storage piece asked for at another height than its preset's: its drawers
   * share the difference as their fronts do. */
  function fitInside(state: EditorDesign, built: EditorDesign, copy: boolean, fit: () => void) {
    if (!copy && state.h !== built.h && isRegularShape(state.shape)) refitDrawers(built, state, fit, true); else fit();
  }
  return { startDesign, noPlaceMessage, settleBays, fitInside };
}
