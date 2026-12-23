import type { EditorState } from '../../editing/application/projects/editor-scene';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import { furnitureTraits } from '../../design/domain/furniture/furniture-traits';
import { createWardrobeGeometry } from '../../furniture/domain/geometry/wardrobe-geometry.js';
import { WardrobePlanner } from '../../furniture/domain/planner/wardrobe-planner.js';
import { POSSESSION_KEYS } from '../../design/domain/wardrobe/possessions';
import { fitting, hasTrait } from '../../design/domain/wardrobe/fittings';

/**
 * How many of each thing a wardrobe has room for as it is fitted out, counted as Auto design counts, and the fittings it
 * leaves out of the count, each with why: so a rail is put right once, not tried at one height after another. Nothing for
 * a piece that is not planned so.
 */
export interface RoomFor {
  readonly roomFor?: Readonly<Record<string, number>>;
  readonly notCounted?: readonly { readonly bay: number; readonly fitting: number; readonly why: string }[];
}
/** What a wardrobe can be asked to hold, and the boxes over reach. */
const TOLD = new Set<string>([...POSSESSION_KEYS, 'seasonalBoxes']);
const r1 = (v: number) => Math.round(v * 10) / 10;

export function createRoomCounter({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createRoomCounter');
  const countRoom = (state: EditorState): RoomFor => {
    if (!furnitureTraits(state).autoDesign) return {};
    const geometry = createWardrobeGeometry(studioCtx, () => state), config = geometry.plannerConfig(), sections = geometry.currentLayout();
    const counted = Object.entries(WardrobePlanner.analyze(sections, config).capacities).map(([key, n]) => [key, Math.floor(Number(n))] as const).filter(([key, n]) => n > 0 && TOLD.has(key));
    const floor = geometry.interiorFloor(), reach = Number(config.reach), drop = Number(config.longDrop);
    const notCounted = state.secs.slice(0, state.n).flatMap((bay, i) => geometry.computeLayout(i).flatMap((q, j) => {
      const item = bay[j]!, at = WardrobePlanner.accessInfo(item, floor + q.relY0, config), leave = (why: string) => [{ bay: i + 1, fitting: j + 1, why }];
      if (at.type === 'occasional') return [];
      if (!at.withinReach) {
        return leave(at.railHeight != null ? `its rail is ${r1(at.railHeight)} cm up, over the ${reach} cm a hand reaches`
          : hasTrait(item.k, 'drawerBox') ? `its top is ${r1(at.height)} cm up, over the ${at.limit} cm a drawer is looked into from` : `its top is ${r1(at.height)} cm up, over the ${reach} cm a hand reaches`);
      }
      const least = WardrobePlanner.longMin(drop);
      return fitting(item.k)?.purpose === 'long' && q.h < least - .03 ? leave(`it is ${r1(q.h)} cm high: clothes ${drop} cm long need ${r1(least)} cm`) : [];
    }));
    return { ...(counted.length ? { roomFor: Object.fromEntries(counted) } : {}), ...(notCounted.length ? { notCounted } : {}) };
  };
  return { countRoom };
}
