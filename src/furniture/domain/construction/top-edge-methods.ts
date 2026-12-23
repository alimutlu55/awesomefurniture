import { defineMethodFamily, methodsWithMaking } from '../../../catalogue/domain/construction/method-registry';
import { hasOwnTop, savedTop } from '../wardrobe/top-values';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';

/**
 * The edge of a piece's top, where it can be seen: `square`, as a board comes from the saw and every kind's default, so
 * nothing is stamped and no saved piece changes; `rounded`, its upper and lower corners milled round; `slanted` (a Swiss
 * edge), its underside cut away towards the edge, so a thick board looks thin. It runs along the front edge and round the
 * ends that stand out past the sides.
 *
 * What an edge is comes from its `making` alone: which corners of the board's edge it cuts (wardrobe/top-edge.ts), never
 * from its key. Its numbers are parameters (make/top-parameters.ts). It is chosen in Legs & top with the rest of the top, not in
 * Make. Keys are permanent.
 */
export const TOP_EDGE = defineMethodFamily({
  key: 'top-edge', label: 'Top edge',
  appliesTo: traits => traits.shaped,
  builds: design => hasOwnTop(design),
  default: 'square',
});

/** One edge of the top as its method cuts it, in millimetres: the board's `thickness`, how far the edge stands `out` past
 * what is under it (0: flush with it), the piece's own `radius` and `visible` edge height. */
export interface TopEdgeCut { readonly thickness: number; readonly out: number; readonly radius: number; readonly visible: number }
/** How much an edge method takes off the board's edge, millimetres: at its `upper` corner and at its `lower` one, `in` from
 * the edge's face and `up` the edge; `round`, along a quarter circle, else straight. Null: the edge stays square. */
export interface EdgeCuts {
  readonly round: boolean;
  readonly upper?: { readonly in: number; readonly up: number } | undefined;
  readonly lower?: { readonly in: number; readonly up: number } | undefined;
}
export interface TopEdgeMaking {
  readonly cuts: (edge: TopEdgeCut) => EdgeCuts | null;
  /** The cuts in a workshop's words, for the part's note on a board this thick. */
  readonly says: (cuts: EdgeCuts, thickness: number) => string;
}

/** Refuses a top that is an ordinary board of the carcass, its front edge like every other. */
const ownTop = (design: EditorDesign) => (['topThicknessMm', 'topFrontReachMm', 'topSideReachMm'] as const).some(field => savedTop(design, field) !== undefined)
  ? undefined : 'Needs a top that stands out or has its own thickness';
/** Refuses a top that stands out nowhere. */
const standsOut = (design: EditorDesign) => (['topFrontReachMm', 'topSideReachMm'] as const).some(field => (savedTop(design, field) ?? 0) > 0)
  ? undefined : 'Needs a top that stands out past the fronts or the sides';

const TOP_EDGE_ENTRIES = methodsWithMaking<'top-edge', TopEdgeMaking>([
  { family: 'top-edge', key: 'square', label: 'Square edge', short: 'Square', model3d: 'carcass-boards', making: { cuts: () => null, says: () => '' } },
  { family: 'top-edge', key: 'rounded', label: 'Rounded edge', short: 'Rounded', model3d: 'carcass-boards', parameters: ['topEdgeRadius'],
    cannotBuild: ownTop,
    // The lower corner is round only where the edge stands clear of what is under it.
    making: { cuts: ({ thickness, out, radius }) => {
      const r = Math.min(radius, thickness / 2);
      return { round: true, upper: { in: r, up: r }, ...(out >= r ? { lower: { in: r, up: r } } : {}) };
    }, says: ({ upper, lower }) => `R${upper!.in} mm ${lower ? 'above and below' : 'above'}` } },
  { family: 'top-edge', key: 'slanted', label: 'Slanted edge', short: 'Slanted', model3d: 'carcass-boards', parameters: ['topSlantEdge'],
    needs: { carcass: ['top-over-sides'] },
    cannotBuild: standsOut,
    // From what is under it out to the edge, as far as the board stands out, leaving the visible edge at the top.
    making: { cuts: ({ thickness, out, visible }) => out > 0 && visible < thickness ? { round: false, lower: { in: out, up: thickness - visible } } : null,
      says: ({ lower }, thickness) => `cut back ${lower!.in} mm underneath, ${thickness - lower!.up} mm left to see` } },
]);

export const TOP_EDGE_METHODS = TOP_EDGE_ENTRIES.methods;
/** What the top edge method `key` cuts. */
export function topEdgeMaking(key: string): TopEdgeMaking {
  const making = Object.hasOwn(TOP_EDGE_ENTRIES.making, key) ? TOP_EDGE_ENTRIES.making[key] : undefined;
  if (!making) throw new Error(`Unknown top edge method ${key}`);
  return making;
}
