/**
 * One construction setting of a kitchen unit changed, step by step: what the unit becomes, whether its fridge and its corners
 * allow it, which units take a shared panel over, and the change made. Everything up to that last step is worked out on copies.
 * Whether it all still stands in the room is kitchen-construction-fit.ts; the order of the steps, what is said and what is
 * recorded is the command's (kitchen-construction.ts).
 */
import { unitAxes } from '../../../basics/domain/geometry/turned';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import type { EditorCabinet, EditorScene } from '../../../editing/application/projects/editor-scene';
import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';
import type { LimitRefusal } from '../../../catalogue/domain/parameter-limits-port';
import { parameter } from '../../../furniture/domain/construction/parameters';
import { createWardrobeGeometry } from '../../../furniture/domain/geometry/wardrobe-geometry.js';
import { cornerCabinetWidths, cornerLeastAt, cornerReturnJoints, cornerStrips } from '../../../furniture/domain/kitchen/corner-widths';
import { automaticEndPanels, rememberEndPanels } from '../../domain/kitchen/end-panels';
import { fullHeightFridgeHousing, kitchenFrontRect } from '../../../furniture/domain/kitchen/kitchen-fronts';
import type { KitchenConstructionKey } from '../../../furniture/domain/construction/kitchen-parameters';
import { isWorktopFixture } from '../../../design/domain/kitchen/kitchen-units';
import { sidePanelThickness } from '../../../furniture/domain/kitchen/panel-values';
import { sharedEndPanels } from '../../domain/kitchen/shared-panels';
import { grilleSwitchedOn } from '../../../furniture/domain/kitchen/ventilation';
import { hasStockBackedRole } from '../../../catalogue/domain/make/board-values';
import { worktopThickness } from '../../../catalogue/domain/materials/configured-materials';
import { interiorFloorOf, plinthOf, wardrobePanelThickness } from '../../../furniture/domain/wardrobe/carcass';

/** A change worked out and not yet made. */
export interface ConstructionChange {
  readonly key: KitchenConstructionKey;
  /** The value asked for, to a tenth of a centimetre. */
  readonly requested: number;
  readonly scene: EditorScene;
  /** The unit as it stands in the scene, and a copy of it with the setting changed. */
  readonly cabinet: EditorCabinet; readonly next: EditorCabinet;
  /** A copy of every piece of the scene; the unit's has the very state of `next`. */
  readonly planned: EditorCabinet[];
}
/** Why a setting is not changed; undefined where nothing is said of it. */
interface NotChanged { readonly refused: string | undefined }
/** A side of a unit that shares its panel with the changed unit. */
interface PanelPartner { readonly id: number; readonly side: -1 | 1 }

type PanelKey = Extract<KitchenConstructionKey, 'leftPanelThickness' | 'rightPanelThickness' | 'endPanelThickness'>;
/** Whether a setting is the thickness of an end panel. */
export const isPanelKey = (key: KitchenConstructionKey): key is PanelKey =>
  key === 'leftPanelThickness' || key === 'rightPanelThickness' || key === 'endPanelThickness';
/** The sides of the unit a panel setting is for: the older one is for both. */
export const sidesOf = (key: KitchenConstructionKey): readonly (-1 | 1)[] => key === 'leftPanelThickness' ? [-1] : key === 'rightPanelThickness' ? [1] : [-1, 1];
const panelKey = (side: -1 | 1) => side < 0 ? 'leftPanelThickness' : 'rightPanelThickness';

/** A refusal of the setting's limits, in words: a plinth is held by the heights its unit is made in too. */
const refusalSaid = (key: KitchenConstructionKey, { reason, limitedBy, message }: LimitRefusal) => reason === 'cannot-be-built' && key === 'plinthHeight' && !limitedBy
  ? message.replace(/\.$/, ' while the unit stays a height it is made in.') : message;
/** Whether the unit has that plinth or corner allowance already. */
const hasAlready = (state: EditorDesign, key: KitchenConstructionKey, requested: number) => key === 'plinthHeight' && Math.abs(requested - plinthOf(state)) < 1e-8
  || key === 'cornerStrip' && requested === state.cornerStrip;

/** Whether a unit's side takes a shared panel's new thickness over: a panel it has there in any way does; one taken off goes
 * only where nothing but the older list of sides names it. */
function followsPanel(state: EditorDesign, side: -1 | 1, requested: number) {
  const thick = state[panelKey(side)] !== undefined || state.endPanelThickness !== undefined, listed = state.endPanelSides?.includes(side);
  return requested > 0 ? thick || listed : !thick && listed;
}
/** The unit's side of a shared panel made `requested` thick; 0 takes it off. The older setting for both sides goes with it. */
function takePanel(state: EditorDesign, side: -1 | 1, requested: number) {
  state[panelKey(side)] = requested;
  if (requested === 0 && state.endPanelSides) state.endPanelSides = state.endPanelSides.filter(s => s !== side);
  if (state.endPanelThickness !== undefined) state.endPanelThickness = requested;
}

/** The steps of a construction change, under the studio's items. */
export function createConstructionChange({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createConstructionChange');
  const topOf = (state: EditorDesign) => state.h + worktopThickness(studioCtx, state);

  /** The thickness of an end panel set on the unit. For one side, the other side says its own from now on and the older setting
   * for both goes; the older setting is said by each side too. */
  function setSidePanels(state: EditorDesign, key: PanelKey, requested: number) {
    if (key === 'endPanelThickness') {
      state.endPanelThickness = requested;
      state.leftPanelThickness = requested;
      state.rightPanelThickness = requested;
      if (requested === 0) delete state.endPanelSides;
      return;
    }
    state.leftPanelThickness = sidePanelThickness(studioCtx, state, -1);
    state.rightPanelThickness = sidePanelThickness(studioCtx, state, 1);
    delete state.endPanelThickness;
    state[key] = requested;
    const side = key === 'leftPanelThickness' ? -1 : 1;
    if (state.endPanelSides) state.endPanelSides = state.endPanelSides.filter(s => s !== side);
  }

  /** The setting put on `state` as its parameter puts it, or why its stock does not allow it. */
  function assignSetting(state: EditorDesign, key: KitchenConstructionKey, requested: number): NotChanged | undefined {
    const assign = parameter(key).assign;
    if (!assign) {
      if (isPanelKey(key)) setSidePanels(state, key, requested); else state[key] = requested;
      return undefined;
    }
    // Stock-backed fronts keep their stock: the thickness picks the front material of the same board in it.
    let refused: string | undefined;
    const context = key === 'frontThickness' && hasStockBackedRole(state, 'front')
      ? { materials: studioCtx.offered('materials').map(entry => entry.item), onReject: (_: unknown, message: string) => { refused = message; } }
      : undefined;
    const updated = assign(state, requested, studioCtx, context);
    if (!updated) return { refused: refused || undefined };
    Object.assign(state, updated);
    return undefined;
  }

  /** Whether the unit has a fridge, and its front is taller than the lower door is asked to be. */
  function fridgeSplitFits(state: EditorDesign, requested: number) {
    const rules = createWardrobeGeometry(studioCtx, () => state), stock = wardrobePanelThickness(studioCtx, state);
    let found = false, valid = true;
    for (let i = 0; i < state.n; i++) rules.computeLayout(i).forEach((pos, j) => {
      const item = state.secs[i]![j]!; if (item.k !== 'fridge') return; found = true;
      const front = kitchenFrontRect(state.unit, 0, pos.y0, pos.w, item.h, { bottom: interiorFloorOf(studioCtx, state), top: state.h - stock },
        undefined, fullHeightFridgeHousing(studioCtx, state), stock);
      if (requested >= front.y1 - front.y0) valid = false;
    });
    return found && valid;
  }

  /** The unit with the setting changed, among copies of the pieces it stands with; or why it is not. */
  function changedConstruction(key: KitchenConstructionKey, requested: number, scene: EditorScene, cabinet: EditorCabinet): ConstructionChange | NotChanged {
    const next = structuredClone(cabinet), { state } = next;
    // The piece first (today's messages), then the business's range or list (B69).
    const refusal = studioCtx.limits.refusal(studioCtx, key, state, requested);
    if (refusal) return { refused: refusalSaid(key, refusal) };
    if (hasAlready(state, key, requested)) return { refused: undefined };
    const notAssigned = assignSetting(state, key, requested);
    if (notAssigned) return notAssigned;
    // Switching a grille on: the other size takes the unit's saved grille size, fitted to the unit.
    const grille = grilleSwitchedOn(cabinet.state, key, requested);
    if (grille !== undefined) state[key === 'ventilationWidth' ? 'ventilationHeight' : 'ventilationWidth'] = grille;
    if (state.endPanelSides && !state.endPanelSides.length) delete state.endPanelSides;
    if (key === 'fridgeSplit' && requested > 0 && !fridgeSplitFits(state, requested)) return { refused: undefined };
    const planned = structuredClone(scene).wardrobes;
    planned.find(p => p.id === next.id)!.state = state;
    return { key, requested, scene, cabinet, next, planned };
  }

  /** Whether a return covers the unit's front with no exposed front beside it, or stands where the strip is not as wide as it
   * has to be. */
  function stripHasNoPlace(unit: EditorCabinet, others: readonly EditorCabinet[]) {
    const widths = cornerCabinetWidths(studioCtx, unit, others);
    return widths.some(s => s.covered) && (!widths.some(s => !s.covered && !s.strip) || cornerStrips(studioCtx, unit, others).some(s => Math.abs(s.width - s.needed) > .05));
  }
  /** Why the corners of the unit do not allow the change; undefined where they do. */
  function cornerRefusal({ key, requested, scene, next, planned }: ConstructionChange): string | undefined {
    // Never narrower than the fronts and handles that meet there need (corner-widths.ts cornerLeast): said as that.
    const least = key === 'cornerStrip' ? cornerLeastAt(studioCtx, next, scene.wardrobes) : 0;
    if (requested < least - 1e-6) return 'This corner needs at least ' + Math.round(least * 10) + ' mm for its fronts and handles to pass each other.';
    if (key === 'cornerStrip' && stripHasNoPlace(next, scene.wardrobes)) return 'The corner strip needs a perpendicular return and an exposed front beside it.';
    if (key !== 'cornerStrip' && key !== 'frontThickness') return undefined;
    const exhausted = planned.some(p => cornerReturnJoints(studioCtx, p, planned).some(j => j.stripWidth < .1));
    return exhausted ? 'The corner allowance must leave a usable return strip after the adjoining front thickness.' : undefined;
  }

  /** The planned units whose panel is the same board as the changed one, before the change or after it, made as thick: which
   * they are, and on which side. */
  function syncSharedPanels({ key, requested, scene, next, planned }: ConstructionChange): readonly PanelPartner[] {
    const partners: PanelPartner[] = [], edited: readonly number[] = sidesOf(key);
    const boards = [...sharedEndPanels(automaticEndPanels(studioCtx, scene.wardrobes)), ...sharedEndPanels(automaticEndPanels(studioCtx, planned))];
    for (const { owners } of boards) {
      if (!owners.some(o => o.id === next.id && edited.includes(o.side))) continue;
      for (const owner of owners) {
        const partner = owner.id === next.id ? undefined : planned.find(p => p.id === owner.id), side = owner.side < 0 ? -1 : 1;
        if (!partner || partners.some(s => s.id === partner.id && s.side === side) || !followsPanel(partner.state, side, requested)) continue;
        takePanel(partner.state, side, requested);
        partners.push({ id: partner.id, side });
      }
    }
    return partners;
  }

  /** The sinks and hobs that stand on the unit's worktop, and how far they rise with it. */
  function fixturesOnTop({ scene, cabinet, next }: ConstructionChange) {
    const oldTop = topOf(cabinet.state), { w, d } = next.state, { u, v } = unitAxes(cabinet.angle);
    const fixtures = scene.wardrobes.filter(p => isWorktopFixture(p.state))
      .filter(p => Math.abs((p.y ?? 0) - (cabinet.y ?? 0) - oldTop) < .01
        && Math.abs((p.x - cabinet.x) * u.x + (p.z - cabinet.z) * u.z) <= w / 2
        && Math.abs((p.x - cabinet.x) * v.x + (p.z - cabinet.z) * v.z) <= d / 2);
    return { fixtures, lift: topOf(next.state) - oldTop };
  }
  /** The change made in the scene: the unit, the units its panel is shared with, and what stands on its worktop. */
  function commitConstruction({ requested, scene, cabinet, next }: ConstructionChange, partners: readonly PanelPartner[], { fixtures, lift }: ReturnType<typeof fixturesOnTop>) {
    cabinet.state = next.state;
    for (const { id, side } of partners) {
      const partner = scene.wardrobes.find(p => p.id === id);
      if (partner) takePanel(partner.state, side, requested);
    }
    rememberEndPanels(studioCtx, scene.wardrobes);
    for (const fixture of fixtures) fixture.y = (fixture.y ?? 0) + lift;
  }
  return { changedConstruction, cornerRefusal, syncSharedPanels, fixturesOnTop, commitConstruction };
}
