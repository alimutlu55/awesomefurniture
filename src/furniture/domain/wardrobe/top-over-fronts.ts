import { cabinetBoards } from '../boards/cabinet-boards';
import { isFrontBoard, piecefronts } from '../drawings/fronts';
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import { doorFit } from './door-fit';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { frontGeometry } from './front-geometries';
import { FRONT_TYPES } from './front-types';
import { handleExtent, handleOnEdge, resolveLeafHandle } from '../../../catalogue/domain/wardrobe/handles';
import { frontMadeStyle } from './made-fronts';
import { topThickness } from './top-values';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** The room fingers need under a top to take hold of a grip along a front's upper edge. To confirm with a workshop. */
const FINGER_ROOM_MM = 25;

/**
 * Why a top cannot stand out over the piece's fronts as they are, else undefined. A front under a top that stands out over
 * it opens as it did, except:
 * - one that lifts up turns up past the top;
 * - one held by its upper edge needs room for fingers there. A grip cut into the front's face brings its own, as high as it
 *   is cut (a J-pull under a worktop); a lip that stands out from the face is taken from below; a pull let into the edge,
 *   flush with it, is reached from above only, and the top would close it;
 * - an upright handle longer than its low door reaches past it, into the top.
 * Asked where the top is set (top-change.ts) and of every edit (build/application/projects/misfit.ts), so a front that would be
 * covered is not chosen afterwards. A clause that follows a colon.
 */
export function topOverFrontsProblem(studioCtx: StudioContext, design: EditorDesign): string | undefined {
  const fit = doorFit(studioCtx, design);
  if (!fit.underTop) return undefined;
  const line = design.h - topThickness(studioCtx, design) - fit.ends, materials = resolveMaterials(design), { fronts } = piecefronts(studioCtx, design);
  for (const b of cabinetBoards(studioCtx, design)) {
    if (b.stock !== 'front' && b.stock !== 'door' || b.y1 < line - .05) continue;
    const front = fronts.find(f => isFrontBoard(f, b)), type = FRONT_TYPES[front?.type ?? 'drawer'];
    if (type.motion === 'tilt-top') return 'a front that lifts up would turn into the top standing out over it';
    const style = frontMadeStyle(studioCtx, design, b), geometry = frontGeometry(style.geometry);
    if (geometry?.grips) {
      if ((geometry.topGripMm?.(style.numbers) ?? FINGER_ROOM_MM) < FINGER_ROOM_MM) return 'the top standing out over the fronts would leave no room for fingers in the grip along their upper edge';
      continue;
    }
    const handle = resolveLeafHandle(studioCtx, materials, b.handle);
    if (type.handle === 'edge' && !handle.none && handleOnEdge(handle.kind) && !handle.kind.projectionMm) return 'the top standing out over the fronts would cover the pulls in their upper edge';
    if (type.handle === 'door' && !handle.none && handleExtent(handle, b.y1 - b.y0).along > b.y1 - b.y0 + .05) return 'a handle longer than its door would run into the top standing out over it';
  }
  return undefined;
}
