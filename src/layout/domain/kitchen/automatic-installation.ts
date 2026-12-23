import { unitAxes } from '../../../basics/domain/geometry/turned';
import { expandedEndPanels } from './explicit-panel-fit';
import { sharedEndPanels } from './shared-panels';
import { automaticEndPanels, endPanelDesign, type PanelPose } from './end-panels';
import { cornerReturnJoints } from '../../../furniture/domain/kitchen/corner-widths';
import { besidePose } from '../../../furniture/domain/kitchen/kitchen-runs';
import { installationKind } from '../../../design/domain/kitchen/kitchen-units';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** The return strip is outside the module width. At a blind butt joint its cutting width is the gross
 * allocation less the overlapping front thickness. Explicit parts suppress derived duplicates. */
export function automaticInstallationParts<S extends PanelPose['state']>(studioCtx: StudioContext, boxes: readonly PanelPose<S>[]) {
  boxes = expandedEndPanels(boxes);
  const strips = boxes.flatMap(box => {
    const joints = cornerReturnJoints(studioCtx, box, boxes);
    return [...new Set(joints.map(j => j.side))].flatMap(side => {
      if (Number(box.id) < 0 || !Number.isFinite(Number(box.id))) return [];
      const { u, v } = unitAxes(box.angle);
      const existing = boxes.some(p => {
        if (!installationKind(p.state) || p.id === box.id) return false;
        const along = (p.x - box.x) * u.x + (p.z - box.z) * u.z;
        const sameAngle = Math.abs(Math.sin((p.angle - box.angle) * Math.PI / 180)) < 1e-7;
        return sameAngle && Math.abs((p.x - box.x) * v.x + (p.z - box.z) * v.z - (p.state.d - box.state.d) / 2) < 1e-7
          && Math.abs(along - side * (box.state.w + p.state.w) / 2) < 1e-7
          && Math.abs((p.y ?? 0) - (box.y ?? 0)) < 1e-7;
      });
      if (existing) return [];
      // The thickest overlapping front governs this side. Invalid stock is reported by the joint check;
      // never invent a negative or zero board to make an exhausted allowance look buildable.
      const width = Math.min(...joints.filter(j => j.side === side).map(j => j.stripWidth));
      if (width <= 0) return [];
      const state = { ...endPanelDesign(studioCtx, box.state, side, width), unit: 'filler' as const };
      return [{ id: -Number(box.id) * 4 - (side > 0 ? 3 : 2), ownerId: box.id, side, name: 'Corner installation strip',
        ...besidePose(box, width, state.d, side), state }];
    });
  });
  return [...sharedEndPanels(automaticEndPanels(studioCtx, boxes)), ...strips];
}
