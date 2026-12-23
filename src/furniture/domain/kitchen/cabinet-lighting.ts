import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { CABINET_LED_ENTRY } from '../../../catalogue/domain/hardware/hardware-registry';
import { wardrobePanelThickness } from '../wardrobe/carcass';
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import { ceilingPieces, ceilingPolyline, resolveShape } from '../wardrobe/shape/wardrobe-shape';
import { kitchenUnit, installationKind } from '../../../design/domain/kitchen/kitchen-units';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
const LED_DROP_CM = (CABINET_LED_ENTRY.rules.clearanceMm.topDrop ?? 4) / 10;
const LED_SETBACK_CM = (CABINET_LED_ENTRY.rules.clearanceMm.frontSetback ?? 60) / 10;

/** Actual model LED centre lines, local x from the left face and y from the unit underside. No cable route is inferred. */
export function cabinetLighting(studioCtx: StudioContext, d: EditorDesign) {
  const stock = wardrobePanelThickness(studioCtx, d);
  if (!resolveMaterials(d).integratedLed || installationKind(d) || d.w <= 2 * stock) return [];
  const upper = d.product === 'kitchen' && kitchenUnit(d.unit).elevation > 0;
  const points = upper ? [{ x: stock, y: -LED_DROP_CM }, { x: d.w - stock, y: -LED_DROP_CM }]
    : ceilingPolyline(ceilingPieces(resolveShape(studioCtx, d), stock), stock, d.w - stock).map(p => ({ x: p.x, y: p.y - stock - LED_DROP_CM }));
  return points.slice(1).map((b, i) => ({ a: points[i]!, b, z: d.d - LED_SETBACK_CM,
    length: Math.hypot(b.x - points[i]!.x, b.y - points[i]!.y) }));
}
