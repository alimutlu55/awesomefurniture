import { constructionOf } from '../../../catalogue/domain/make/saved-construction';
import { isKitchen } from '../../../design/domain/furniture/furniture-traits';
import { type Construction, isDefaultConstruction, validShelfThickness } from '../../../design/domain/make/make-construction';
import type { ParameterLimits } from '../../../catalogue/domain/parameter-limits-port';
import { CARCASS_THICKNESS, DRAWER_THICKNESS, SHELF_THICKNESS } from '../../../furniture/domain/boards/board-parameters';
import { resolveBoardStock } from '../../../furniture/domain/make/stock-match';
import { hasStockBackedRole } from '../../../catalogue/domain/make/board-values';
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { thickerProblem, thickerShelves } from '../../../furniture/domain/strength/thicker-shelves';
import type { BoardDecorSKU } from '../../../catalogue/domain/materials/decor-types';
import { supportsNailedBack } from '../../../furniture/domain/wardrobe/carcass';
import type { EditorScene, EditorState } from '../../../editing/application/projects/editor-scene';
import { keepDoorsEqual } from '../../../furniture/domain/wardrobe/equal-doors';
import { fitPanelThickness, type ThicknessTarget } from '../../../furniture/domain/make/panel-thickness';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { METHODS } from '../../../furniture/domain/construction/methods';
import { backMaking } from '../../../catalogue/domain/construction/back-methods';
import { createMethodChoices } from '../../../furniture/application/commands/method-commands';

interface MakeCommandOptions {
  checkpoint(): void;
  /** What the business allows each board thickness to be on the piece (B69): a value it refuses is reported and not set. */
  limits: ParameterLimits;
  report(message: string): void;
  /** The materials the business offers, which a board's stock is chosen among (B78). */
  materials: readonly BoardDecorSKU[];
  /** The methods the business offers in each family: a joint or a back it does not offer is refused. */
  methods: Pick<StudioContext, 'offeredMethods' | 'stamp'>;
}

/** Save a piece's construction in one undo step. Defaults need no saved override. */
export function createMakeCommands(studioCtx: StudioContext, getScene: () => EditorScene, { checkpoint, limits, report, materials, methods }: MakeCommandOptions) {
  const { chooseMethod } = createMethodChoices({ studioCtx });
  const save = (state: EditorState, candidate: EditorDesign | null) => {
    if (!candidate) return false;
    checkpoint();
    Object.assign(state, candidate);
    const next = constructionOf(candidate);
    if (isDefaultConstruction(next)) delete state.construction;
    else state.construction = next;
    return true;
  };
  /** Whether the business's limit (or the piece) refuses `mm` for `key` on `design`; says why when it does. */
  const refused = (key: 'carcassThickness' | 'shelfThickness' | 'drawerThickness', design: EditorDesign, mm: number) => {
    const refusal = limits.refusal(studioCtx, key, design, mm);
    if (refusal) report(refusal.message);
    return !!refusal;
  };
  return {
    setPanelThickness(id: number, target: ThicknessTarget, mm: number): boolean {
      const cabinet = getScene().wardrobes.find(c => c.id === id);
      if (!cabinet || !validShelfThickness(mm)) return false;
      const state = cabinet.state;
      // A kitchen unit's shelves share one thickness: set on the piece, as its other boards are.
      if (isKitchen(state)) {
        if (target.kind === 'wardrobe' || target.kind === 'divider' && state.dividers[target.index]?.orientation !== 'horizontal') {
          report('A kitchen cabinet\'s sides and partitions are as thick as its kitchen\'s: only its shelves take a thickness of their own');
          return false;
        }
        if (refused('shelfThickness', state, mm)) return false;
        const context = hasStockBackedRole(state, 'carcass') || hasStockBackedRole(state, 'shelf')
          ? { materials, onReject: (_reason: string, message: string) => report(message) } : undefined;
        const candidate = SHELF_THICKNESS.assign!(state, mm, studioCtx, context);
        return candidate !== null && JSON.stringify(candidate) !== JSON.stringify(state) && save(state, fitPanelThickness(studioCtx, state, candidate));
      }
      if (target.kind === 'wardrobe') {
        if (refused('carcassThickness', state, mm)) return false;
        const context = hasStockBackedRole(state, 'carcass') ? { materials } : undefined;
        const candidate = CARCASS_THICKNESS.assign!(state, mm, studioCtx, context);
        return candidate !== null && JSON.stringify(candidate) !== JSON.stringify(state) && save(state, candidate);
      }
      if (refused('shelfThickness', state, mm)) return false;
      let resolvedDecorId: string | undefined;
      if (hasStockBackedRole(state, 'carcass') || hasStockBackedRole(state, 'shelf')) {
        const stock = resolveBoardStock(materials, resolveMaterials(state).carcassDecorId, mm, 'carcass');
        if (stock.ok === false) return false;
        resolvedDecorId = stock.value.id;
      }
      const candidate = structuredClone(state);
      const part = target.kind === 'item' ? candidate.secs[target.bay]?.[target.index] : candidate.dividers[target.index];
      if (!part || (part.thicknessMm === mm && part.decorId === resolvedDecorId)) return false;
      part.thicknessMm = mm;
      if (resolvedDecorId) part.decorId = resolvedDecorId;
      else delete part.decorId;
      return save(state, fitPanelThickness(studioCtx, state, candidate));
    },
    /** The shelves of bay `bay` cut from the thinnest board that holds what stands on them, one undo step: Design check's
     * "Thicker shelves" (engine/physics/thicker-shelves.ts). */
    thickerShelves(id: number, bay: number): boolean {
      const cabinet = getScene().wardrobes.find(c => c.id === id);
      if (!cabinet) return false;
      const problem = thickerProblem(studioCtx, cabinet.state, bay);
      if (problem) { report(problem); return false; }
      return save(cabinet.state, thickerShelves(studioCtx, cabinet.state, bay));
    },
    /** The piece built with `method` in `family` (a family a person chooses: the carcass, the joints, the back), one undo
     * step; refused with the reason where the business does not offer it or it cannot build the piece. */
    setMethod(id: number, family: string, method: string): boolean {
      const cabinet = getScene().wardrobes.find(c => c.id === id);
      if (!cabinet) return false;
      const change = chooseMethod(cabinet.state, family, method);
      if ('refusal' in change) { report(change.refusal); return false; }
      return change.design !== cabinet.state && save(cabinet.state, change.design);
    },
    setConstruction(id: number, change: Partial<Construction>): boolean {
      const cabinet = getScene().wardrobes.find(c => c.id === id);
      if (!cabinet || change.shelfThicknessMm !== undefined && !validShelfThickness(change.shelfThicknessMm)) return false;
      if (change.back !== undefined && backMaking(change.back).nailed && !supportsNailedBack(studioCtx, cabinet.state)) return false;
      // A method saved in a construction field of its own (the joints, the back) is one the business offers.
      for (const family of METHODS.families) {
        const key = family.savedAs ? change[family.savedAs] : undefined;
        if (key === undefined || methods.offeredMethods(family.key).some(method => method.key === key)) continue;
        report(`${METHODS.isMethod(family.key, key) ? METHODS.method(family.key, key).label : key} is not offered here`);
        return false;
      }
      const now = constructionOf(cabinet.state), next = constructionOf({ construction: { ...now, ...change } });
      const resize = next.shelfThicknessMm !== now.shelfThicknessMm;
      const drawerChange = next.drawerThicknessMm !== now.drawerThicknessMm;
      if (!resize && !drawerChange && next.joints === now.joints && next.back === now.back) return false;
      const state = cabinet.state, proposed = { ...state, construction: next };
      if (!resize && !drawerChange) return save(state, proposed);
      if (change.shelfThicknessMm !== undefined && next.panelThicknessMm === now.panelThicknessMm
        && next.drawerThicknessMm === now.drawerThicknessMm && next.joints === now.joints && next.back === now.back) {
        if (refused('shelfThickness', state, change.shelfThicknessMm)) return false;
        const context = hasStockBackedRole(state, 'carcass') || hasStockBackedRole(state, 'shelf')
          ? { materials } : undefined;
        return save(state, SHELF_THICKNESS.assign!(state, change.shelfThicknessMm, studioCtx, context));
      }
      if (change.drawerThicknessMm !== undefined && !resize && next.panelThicknessMm === now.panelThicknessMm
        && next.joints === now.joints && next.back === now.back) {
        if (refused('drawerThickness', state, change.drawerThicknessMm)) return false;
        const context = hasStockBackedRole(state, 'drawer') ? { materials } : undefined;
        return save(state, DRAWER_THICKNESS.assign!(state, change.drawerThicknessMm, studioCtx, context));
      }
      // A compound construction edit refits all changes together, including removal of an override.
      if (change.shelfThicknessMm !== undefined && refused('shelfThickness', proposed, change.shelfThicknessMm)) return false;
      const fitted = fitPanelThickness(studioCtx, state, proposed);
      return save(state, fitted && { ...fitted, ...keepDoorsEqual(studioCtx, state, fitted) });
    },
  };
}
