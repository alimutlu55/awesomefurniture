import { builtMethodKeys } from '../construction/piece-methods';
import { METHODS } from '../construction/methods';
import { TOP_EDGE, topEdgeMaking } from '../construction/top-edge-methods';
import { hasStockBackedRole } from '../../../catalogue/domain/make/board-values';
import { topEdgeRadiusMm, topSlantEdgeMm } from './top-edge-values';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { edgeSection, type BoardProfile, type ProfileEdge } from '../wardrobe/top-edge';
import { topReach } from '../wardrobe/top-reach';
import { hasOwnTop, savedTop, topThicknessMm } from '../wardrobe/top-values';
import type { MountedBoard } from './cabinet-boards';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
const NEAR = .01;

/** Whether a front board stands over a part of the piece's top edge, so the edge is not seen. */
const covers = (front: MountedBoard, top: MountedBoard) => (front.stock === 'front' || front.stock === 'door') && front.z1 > top.z1 + NEAR
  && front.y1 > top.y0 + NEAR && front.x1 > top.x0 + NEAR && front.x0 < top.x1 - NEAR;

/** The shaped edges and their cuts, as the part's note says them: each cut once, with the edges it runs along. */
function edgesNote(label: string, edges: readonly { readonly edge: ProfileEdge; readonly says: string }[]): string {
  const name = (of: readonly ProfileEdge[]) => [...(of.includes('front') ? ['front'] : []), ...(of.includes('left') && of.includes('right') ? ['both ends'] : of.filter(e => e !== 'front').map(e => e + ' end'))].join(' and ');
  return label + ', ' + [...new Set(edges.map(e => e.says))].map(says => name(edges.filter(e => e.says === says).map(e => e.edge)) + ': ' + says).join('; ');
}

/**
 * The piece's boards with its own top (wardrobe/top-values.ts) made as it is set: cut from the stock its thickness is sold
 * in, standing out past the outermost front and past the sides, its edge shaped. Everything else stays where it is, and a
 * piece whose top is its carcass's gives back the boards it was given. Set out last, once the fronts it stands out past
 * are cut. `stockOf`: the material of the carcass's family sold in a thickness.
 */
export function withOwnTop(studioCtx: StudioContext, design: EditorDesign, boards: readonly MountedBoard[], stockOf: (mm: number) => string | undefined): readonly MountedBoard[] {
  const own = savedTop(design, 'topThicknessMm'), reach = topReach(studioCtx, design), key = hasOwnTop(design) && design.construction ? builtMethodKeys(design)[TOP_EDGE.key] : undefined;
  const thickness = topThicknessMm(studioCtx, design), { cuts, says } = topEdgeMaking(key ?? TOP_EDGE.default as string);
  if (own === undefined && reach.front === undefined && !reach.side && !key) return boards;
  const face = Math.max(design.d, ...boards.filter(b => b.stock === 'front' || b.stock === 'door').map(b => b.z1));
  const decorId = own !== undefined && hasStockBackedRole(design, 'carcass') ? stockOf(own) : undefined;
  return boards.map(b => {
    if (b.role !== 'top') return b;
    const left = b.x0 < NEAR, right = b.x1 > design.w - NEAR, x0 = left ? b.x0 - reach.side : b.x0, x1 = right ? b.x1 + reach.side : b.x1;
    const z1 = reach.front === undefined ? b.z1 : face + reach.front;
    const out = (cm: number) => ({ thickness, out: Math.round(cm * 10), radius: topEdgeRadiusMm(studioCtx, design), visible: topSlantEdgeMm(studioCtx, design) });
    const seen: readonly (readonly [ProfileEdge, boolean, number])[] = [['front', reach.front !== undefined || !boards.some(f => covers(f, b)), reach.front ?? 0],
      ['left', left && reach.side > 0, reach.side], ['right', right && reach.side > 0, reach.side]];
    const edges = seen.flatMap(([edge, shows, past]) => { const cut = shows ? cuts(out(past)) : null; return cut ? [{ edge, cut, says: says(cut, thickness) }] : []; });
    const profile: BoardProfile | undefined = key && edges.length ? { key, label: METHODS.method(TOP_EDGE.key, key).label, note: edgesNote(METHODS.method(TOP_EDGE.key, key).label, edges),
      retaped: edges.filter(e => !e.cut.round).map(e => e.edge), ...Object.fromEntries(edges.map(e => [e.edge, edgeSection(e.cut, thickness)])) } : undefined;
    if (z1 === b.z1 && x0 === b.x0 && x1 === b.x1 && !decorId && !profile) return b;
    return { ...b, x0, x1, z1, cut: { ...b.cut, length: x1 - x0, width: z1 - b.z0 }, ...(decorId ? { decorId } : {}), ...(profile ? { profile, note: profile.note } : {}) };
  });
}
