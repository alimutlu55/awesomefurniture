/**
 * Whether a kitchen unit still stands where it does with a construction setting changed: clear of the other pieces and the
 * room, under the ceiling, and with room for its fittings. Asked of a change worked out on copies (kitchen-construction-change.ts).
 */
import type { EditorCabinet, EditorScene } from '../../../editing/application/projects/editor-scene';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';
import { boxesOverlap } from '../../../basics/domain/geometry/box-collision';
import { createCabinetGeometry } from '../../domain/geometry/cabinet-geometry.js';
import { createWardrobeGeometry } from '../../../furniture/domain/geometry/wardrobe-geometry.js';
import { automaticInstallationParts } from '../../domain/kitchen/automatic-installation';
import { installationCollisionSolids } from '../../domain/kitchen/installation-collision';
import { kitchenSpans } from '../../../furniture/domain/kitchen/kitchen-runs';
import { kitchenUnit } from '../../../design/domain/kitchen/kitchen-units';
import { sidePanelThickness } from '../../../furniture/domain/kitchen/panel-values';
import { worktopThickness } from '../../../catalogue/domain/materials/configured-materials';
import { ceilingClearance } from '../../domain/studio/studio-clearance';
import { studioObstacles } from '../../domain/pieces/room-things';
import { resolveShape } from '../../../furniture/domain/wardrobe/shape/wardrobe-shape';
import { isPanelKey, sidesOf, type ConstructionChange } from './kitchen-construction-change';

/** An end panel or corner strip worked out from the units it stands between. */
type InstallationPart = ReturnType<typeof automaticInstallationParts<EditorDesign>>[number];

/** Whether a piece takes room beside a unit: a sink or a hob is let in over one. */
const takesRoom = ({ state }: EditorCabinet) => { const kind = kitchenUnit(state.unit).fixture; return kind !== 'sink' && kind !== 'hob'; };

/** Whether a construction change fits, under the studio's items. */
export function createConstructionFit({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createConstructionFit');

  /** Whether the changed unit stands in something. What it stood in already as deep (a corner saved narrower than its handles
   * need) is not this change's doing. */
  function collidesAnew({ scene, cabinet, next, planned }: ConstructionChange) {
    const solidsOf = (pieces: readonly EditorCabinet[]) => createCabinetGeometry(studioCtx, () => pieces.filter(takesRoom), () => studioObstacles(studioCtx, scene.studio));
    const hits = solidsOf(planned).cabinetHits(next);
    if (!hits.length) return false;
    const before = solidsOf(scene.wardrobes).cabinetHits(cabinet);
    return hits.some(hit => !before.some(was => was.depth > hit.depth - 1e-5 && was.ids.some(id => hit.ids.includes(id))));
  }

  /** Whether one panel stands in something none of the units it belongs to stands in themselves. */
  function panelRunsInto(panel: InstallationPart, parts: readonly InstallationPart[], planned: readonly EditorCabinet[], studio: EditorScene['studio']) {
    const ownerIds = new Set<number | string>([panel.ownerId, ...('owners' in panel ? panel.owners.map(o => o.id) : [])]);
    const owners = planned.filter(p => ownerIds.has(p.id)), nonOwners = planned.filter(p => !ownerIds.has(p.id) && takesRoom(p));
    const others = [...installationCollisionSolids(studioCtx, nonOwners, planned),
      ...parts.filter(p => p !== panel && !ownerIds.has(p.ownerId)), ...studioObstacles(studioCtx, studio)];
    return others.some(other => boxesOverlap(panel, other) && !owners.some(owner => boxesOverlap(owner, other)));
  }
  /** Whether a panel made thicker, or added, runs into something. Thinner, it cannot. */
  function panelsCollide({ key, requested, scene, cabinet, next, planned }: ConstructionChange) {
    const sides = sidesOf(key), edited: readonly number[] = sides;
    if (requested <= Math.max(...sides.map(side => sidePanelThickness(studioCtx, cabinet.state, side)))) return false;
    const parts = automaticInstallationParts(studioCtx, planned);
    const changed = parts.filter(p => p.ownerId === next.id && edited.includes(p.side)
      || ('owners' in p && p.owners.some(o => o.id === next.id && edited.includes(o.side))));
    return changed.some(panel => panelRunsInto(panel, parts, planned, scene.studio));
  }

  /** Whether the unit with its worktop is taller than it was, and the ceiling over it lower than that. */
  function tooTallNow({ scene, cabinet, next, planned }: ConstructionChange) {
    const { state } = next, top = resolveShape(studioCtx, state);
    const extra = kitchenSpans(studioCtx, planned).find(s => s.kind === 'worktop' && s.units.includes(next.id))?.height ?? 0;
    return state.h + extra > cabinet.state.h + worktopThickness(studioCtx, cabinet.state)
      && ceilingClearance(scene.studio, { ...next, w: state.w, d: state.d }, 0)({ ...top,
        top: top.top.map(p => ({ ...p, y: p.y + extra })), ...(top.back ? { back: top.back.map(y => y + extra) } : {}) });
  }
  /** Whether something inside the unit has no room any more. */
  function fittingsOverflow(state: EditorDesign) {
    const rules = createWardrobeGeometry(studioCtx, () => state);
    return Array.from({ length: state.n }, (_, i) => i).some(i => !rules.sectionLayoutValid(i) || rules.overflow(i) > .001);
  }

  /** Whether the change fits the room, the pieces beside the unit and what is in it. */
  function constructionFits(change: ConstructionChange) {
    if (isPanelKey(change.key) ? panelsCollide(change) : collidesAnew(change)) return false;
    const checksHeight = change.key === 'plinthHeight' || change.key === 'worktopThickness';
    return !checksHeight || !tooTallNow(change) && !fittingsOverflow(change.next.state);
  }
  return { constructionFits };
}
