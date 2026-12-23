import { expandedEndPanels } from './explicit-panel-fit';
import type { PanelPose } from './end-panels';
import { cornerReturnJoints } from './corner-widths';
import { clearCornerStrips, clearWalls, closeFacingPanels, mergeSharedBoards, settlePanelJoints } from './installation-steps';
import type { EditorDesign } from '../wardrobe/editor-design';

import type { StudioContext } from '../catalog/studio-context';
export type InstallationPose = PanelPose<EditorDesign>;

/** What a plan that cannot be made gives back: the pieces as they were, copied, no board joined with another. */
const notPlanned = <T extends InstallationPose>(input: readonly T[]) =>
  ({ boxes: structuredClone([...input]), removed: new Map<number | string, number | string>(), valid: false });

/** Plan before committing: preserve module dimensions and internal run spacings. The caller validates room
 * constraints atomically. This is an installation reconciliation, never a pointer-movement snap. */
export function planInstallationLayout<T extends InstallationPose>(studioCtx: StudioContext, input: readonly T[], obstacles: readonly PanelPose[] = [], repositionCabinets = false) {
  const boxes = expandedEndPanels(structuredClone([...input])), removed = mergeSharedBoards(studioCtx, boxes, repositionCabinets);
  // Ordinary edits and reopening never relocate furniture. Repositioning is an explicit planning operation.
  if (!repositionCabinets) return { boxes, removed, valid: true };
  if (boxes.some(p => cornerReturnJoints(studioCtx, p, boxes).some(j => j.stripWidth < .1))) return notPlanned(input);
  closeFacingPanels(studioCtx, boxes);
  // Making room for one part can close it at another: gone over until everything stands.
  for (let iteration = 0; iteration < boxes.length * 4 + 4; iteration++) {
    const joined = settlePanelJoints(studioCtx, boxes), strips = clearCornerStrips(studioCtx, boxes);
    const walls = strips === 'stuck' ? strips : clearWalls(studioCtx, boxes, obstacles);
    if (walls === 'stuck') return notPlanned(input);
    if (!joined && strips === 'still' && walls === 'still') return { boxes, removed, valid: true };
  }
  return notPlanned(input);
}
