import { worktopThickness } from '../../domain/materials/configured-materials';
import { unitAxes, kitchenSpans } from '../../domain/kitchen/kitchen-runs';
import type { EditorScene } from '../projects/editor-scene';
import { createCabinetGeometry } from '../../domain/geometry/cabinet-geometry.js';
import { createWardrobeGeometry } from '../../domain/geometry/wardrobe-geometry.js';
import { studioObstacles } from '../../domain/studio/studio-obstacles';
import { ceilingClearance } from '../../domain/studio/studio-clearance';
import { resolveShape } from '../../domain/wardrobe/shape/wardrobe-shape';
import { interiorFloorOf, plinthOf, wardrobePanelThickness } from '../../domain/wardrobe/carcass';
import { cornerCabinetWidths, cornerLeastAt, cornerReturnJoints, cornerStrips } from '../../domain/kitchen/corner-widths';
import { fullHeightFridgeHousing, kitchenFrontRect } from '../../domain/kitchen/kitchen-fronts';
import { automaticInstallationParts } from '../../domain/kitchen/automatic-installation';
import { installationCollisionSolids } from '../../domain/kitchen/installation-collision';
import { automaticEndPanels, rememberEndPanels } from '../../domain/kitchen/end-panels';
import { sidePanelThickness } from '../../domain/kitchen/panel-values';
import { sharedEndPanels } from '../../domain/kitchen/shared-panels';
import { grilleSwitchedOn } from '../../domain/kitchen/ventilation';
import { isWorktopFixture, kitchenUnit } from '../../domain/kitchen/kitchen-units';
import { parameter } from '../../domain/construction/parameters';
import type { KitchenConstructionKey } from '../../domain/kitchen/kitchen-parameters';
import { hasStockBackedRole } from '../../domain/make/board-values';
import type { StudioContext } from '../../domain/catalog/studio-context';

export function createKitchenConstructionCommands(studioCtx: StudioContext, getScene: () => EditorScene, checkpoint: () => void,
  report: (message: string) => void) {
  return {
    setKitchenConstruction(key: KitchenConstructionKey, value: number, recordHistory = true) {
      const notify = (message: string) => { if (recordHistory) report(message); };
      const scene = getScene(), cabinet = scene.wardrobes.find(p => p.id === scene.activeWardrobe);
      if (!cabinet || cabinet.state.product !== 'kitchen' || !Number.isFinite(value)) return false;
      const next = structuredClone(cabinet), requested = Math.round(value * 10) / 10;
      // The piece first (today's messages), then the business's range or list (B69).
      const refusal = studioCtx.limits.refusal(studioCtx.items, key, next.state, requested);
      if (refusal) {
        notify(refusal.reason === 'cannot-be-built' && key === 'plinthHeight' && !refusal.limitedBy
          ? refusal.message.replace(/\.$/, ' while the unit stays a height it is made in.') : refusal.message);
        return false;
      }
      if (key === 'plinthHeight' && Math.abs(requested - plinthOf(next.state)) < 1e-8) return false;
      if (key === 'cornerStrip' && requested === next.state.cornerStrip) return false;
      const assign = parameter(key).assign;
      if (assign) {
        // Stock-backed fronts keep their stock: the thickness picks the front material of the same board in it.
        let refused: string | undefined;
        const context = key === 'frontThickness' && hasStockBackedRole(next.state, 'front')
          ? { materials: studioCtx.offered('materials').map(entry => entry.item), onReject: (_: unknown, message: string) => { refused = message; } }
          : undefined;
        const updated = assign(studioCtx.items, next.state, requested, context);
        if (!updated) { if (refused) notify(refused); return false; }
        Object.assign(next.state, updated);
      }
      const state = next.state;
      const oldTop = cabinet.state.h + worktopThickness(studioCtx.items, cabinet.state);
      const isSideKey = key === 'leftPanelThickness' || key === 'rightPanelThickness' || key === 'endPanelThickness';
      const oldSide = key === 'leftPanelThickness' ? sidePanelThickness(studioCtx.items, cabinet.state, -1)
        : key === 'rightPanelThickness' ? sidePanelThickness(studioCtx.items, cabinet.state, 1)
          : key === 'endPanelThickness' ? Math.max(sidePanelThickness(studioCtx.items, cabinet.state, -1), sidePanelThickness(studioCtx.items, cabinet.state, 1)) : 0;
      if (key === 'leftPanelThickness' || key === 'rightPanelThickness') {
        state.leftPanelThickness = sidePanelThickness(studioCtx.items, state, -1);
        state.rightPanelThickness = sidePanelThickness(studioCtx.items, state, 1);
        delete state.endPanelThickness;
      }
      // Switching a grille on: the other size takes the unit's saved grille size, fitted to the unit.
      const grille = grilleSwitchedOn(cabinet.state, key, requested);
      if (!assign) state[key] = requested;
      if (grille !== undefined) state[key === 'ventilationWidth' ? 'ventilationHeight' : 'ventilationWidth'] = grille;
      if (key === 'leftPanelThickness' && state.endPanelSides) state.endPanelSides = state.endPanelSides.filter(s => s !== -1);
      if (key === 'rightPanelThickness' && state.endPanelSides) state.endPanelSides = state.endPanelSides.filter(s => s !== 1);
      if (state.endPanelSides && !state.endPanelSides.length) delete state.endPanelSides;
      if (key === 'endPanelThickness') {
        state.leftPanelThickness = requested;
        state.rightPanelThickness = requested;
        if (requested === 0) delete state.endPanelSides;
      }
      const rules = createWardrobeGeometry(studioCtx.items, () => state), widths = cornerCabinetWidths(studioCtx.items, next, scene.wardrobes);
      if (key === 'fridgeSplit' && requested > 0) {
        let found = false, valid = true;
        for (let i = 0; i < state.n; i++) rules.computeLayout(i).forEach((pos, j) => {
          const item = state.secs[i]![j]!; if (item.k !== 'fridge') return; found = true;
          const stock = wardrobePanelThickness(studioCtx.items, state);
          const front = kitchenFrontRect(state.unit, 0, pos.y0, pos.w, item.h, { bottom: interiorFloorOf(studioCtx.items, state), top: state.h - stock },
            undefined, fullHeightFridgeHousing(studioCtx.items, state), stock);
          if (requested >= front.y1 - front.y0) valid = false;
        });
        if (!found || !valid) return false;
      }
      // Never narrower than the fronts and handles that meet there need (corner-widths.ts cornerLeast): said as that.
      const least = key === 'cornerStrip' ? cornerLeastAt(studioCtx.items, next, scene.wardrobes) : 0;
      if (requested < least - 1e-6) {
        notify('This corner needs at least ' + Math.round(least * 10) + ' mm for its fronts and handles to pass each other.'); return false;
      }
      if (key === 'cornerStrip' && widths.some(s => s.covered) && (!widths.some(s => !s.covered && !s.strip) || cornerStrips(studioCtx.items, next, scene.wardrobes).some(s => Math.abs(s.width - s.needed) > .05))) {
        notify('The corner strip needs a perpendicular return and an exposed front beside it.'); return false;
      }
      const planned = structuredClone(scene);
      planned.wardrobes.find(p => p.id === next.id)!.state = state;
      if (key === 'cornerStrip' || key === 'frontThickness') {
        const exhausted = planned.wardrobes.some(p => cornerReturnJoints(studioCtx.items, p, planned.wardrobes).some(j => j.stripWidth < .1));
        if (exhausted) { notify('The corner allowance must leave a usable return strip after the adjoining front thickness.'); return false; }
      }
      const syncedPartners: { id: number; side: -1 | 1; syncLegacy: boolean }[] = [];
      if (isSideKey) {
        const editedSides = key === 'leftPanelThickness' ? [-1] : key === 'rightPanelThickness' ? [1] : [-1, 1];
        const groups = [...sharedEndPanels(automaticEndPanels(studioCtx.items, scene.wardrobes)), ...sharedEndPanels(automaticEndPanels(studioCtx.items, planned.wardrobes))];
        for (const group of groups) {
          if (!group.owners.some(o => o.id === next.id && editedSides.includes(o.side))) continue;
          for (const owner of group.owners) if (owner.id !== next.id) {
            const partner = planned.wardrobes.find(p => p.id === owner.id);
            const pSide = owner.side < 0 ? -1 : 1, sideKey = pSide < 0 ? 'leftPanelThickness' : 'rightPanelThickness';
            const canSync = requested > 0
              ? (partner?.state[sideKey] !== undefined || partner?.state.endPanelThickness !== undefined || partner?.state.endPanelSides?.includes(pSide))
              : (partner?.state[sideKey] === undefined && partner?.state.endPanelThickness === undefined && partner?.state.endPanelSides?.includes(pSide));
            if (partner && !syncedPartners.some(s => s.id === partner.id && s.side === pSide) && canSync) {
              partner.state[sideKey] = requested;
              if (requested === 0 && partner.state.endPanelSides) partner.state.endPanelSides = partner.state.endPanelSides.filter(s => s !== pSide);
              if (partner.state.endPanelThickness !== undefined) partner.state.endPanelThickness = requested;
              syncedPartners.push({ id: partner.id, side: pSide, syncLegacy: partner.state.endPanelThickness !== undefined });
            }
          }
        }
      }
      const solidsOf = (boxes: EditorScene['wardrobes']) => createCabinetGeometry(studioCtx.items, () => boxes.filter(p => {
        const kind = kitchenUnit(p.state.unit).fixture; return kind !== 'sink' && kind !== 'hob';
      }), () => studioObstacles(scene.studio));
      const collision = solidsOf(planned.wardrobes);
      // What the unit stood in already as deep (a corner saved narrower than its handles need) is not this change's doing.
      const collides = () => {
        const hits = collision.cabinetHits(next);
        if (!hits.length) return false;
        const before = solidsOf(scene.wardrobes).cabinetHits(cabinet);
        return hits.some(hit => !before.some(was => was.depth > hit.depth - 1e-5 && was.ids.some(id => hit.ids.includes(id))));
      };
      const top = resolveShape(studioCtx.items, state), spans = kitchenSpans(studioCtx.items, planned.wardrobes);
      const extra = spans.find(s => s.kind === 'worktop' && s.units.includes(next.id))?.height ?? 0;
      const checksHeight = key === 'plinthHeight' || key === 'worktopThickness';
      const editedSides = key === 'leftPanelThickness' ? [-1] : key === 'rightPanelThickness' ? [1] : [-1, 1];
      const sideCollides = () => {
        if (requested <= oldSide) return false;
        const parts = automaticInstallationParts(studioCtx.items, planned.wardrobes);
        const activePanels = parts.filter(p => p.ownerId === next.id && editedSides.includes(p.side)
          || ('owners' in p && p.owners.some(o => o.id === next.id && editedSides.includes(o.side))));
        return activePanels.some(panel => {
          const ownerIds = new Set<number | string>([panel.ownerId, ...('owners' in panel ? panel.owners.map(o => o.id) : [])]);
          const ownerCabinets = planned.wardrobes.filter(p => ownerIds.has(p.id));
          const nonOwners = planned.wardrobes.filter(p => !ownerIds.has(p.id)
            && kitchenUnit(p.state.unit).fixture !== 'sink' && kitchenUnit(p.state.unit).fixture !== 'hob');
          const others = [...installationCollisionSolids(studioCtx.items, nonOwners, planned.wardrobes),
            ...parts.filter(p => p !== panel && !ownerIds.has(p.ownerId)), ...studioObstacles(scene.studio)];
          return others.some(other => collision.cabinetOverlaps(panel, other)
            && !ownerCabinets.some(owner => collision.cabinetOverlaps(owner, other)));
        });
      };
      if ((isSideKey ? sideCollides() : collides())
        || (checksHeight && state.h + extra > oldTop && ceilingClearance(scene.studio, { ...next, w: state.w, d: state.d }, 0)({ ...top,
          top: top.top.map(p => ({ ...p, y: p.y + extra })), ...(top.back ? { back: top.back.map(y => y + extra) } : {}) }))
        || (checksHeight && Array.from({ length: state.n }, (_, i) => i).some(i => !rules.sectionLayoutValid(i) || rules.overflow(i) > .001))) {
        notify('That construction change does not fit the room or the existing fittings.'); return false;
      }
      const lift = state.h + worktopThickness(studioCtx.items, state) - oldTop, { u, v } = unitAxes(cabinet.angle);
      const supported = scene.wardrobes.filter(p => isWorktopFixture(p.state))
        .filter(p => Math.abs((p.y ?? 0) - (cabinet.y ?? 0) - oldTop) < .01
          && Math.abs((p.x - cabinet.x) * u.x + (p.z - cabinet.z) * u.z) <= state.w / 2
          && Math.abs((p.x - cabinet.x) * v.x + (p.z - cabinet.z) * v.z) <= state.d / 2);
      if (recordHistory) checkpoint();
      cabinet.state = state;
      for (const { id, side, syncLegacy } of syncedPartners) {
        const partner = scene.wardrobes.find(p => p.id === id);
        if (partner) {
          partner.state[side < 0 ? 'leftPanelThickness' : 'rightPanelThickness'] = requested;
          if (requested === 0 && partner.state.endPanelSides) partner.state.endPanelSides = partner.state.endPanelSides.filter(s => s !== side);
          if (syncLegacy) partner.state.endPanelThickness = requested;
        }
      }
      rememberEndPanels(studioCtx.items, scene.wardrobes);
      for (const fixture of supported) fixture.y = (fixture.y ?? 0) + lift;
      return true;
    },
  };
}
