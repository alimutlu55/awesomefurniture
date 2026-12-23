import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import type { EdgeSection } from '../../furniture/domain/wardrobe/top-edge';
import { topReach } from '../../furniture/domain/wardrobe/top-reach';
import { hasOwnTop, topThickness } from '../../furniture/domain/wardrobe/top-values';
import { cabinetBoards, type MountedBoard } from '../../furniture/domain/boards/cabinet-boards';

import type { StudioContext } from '../../catalogue/domain/studio-context';
/** How the drawings show a piece's top that stands out past its fronts or its sides (wardrobe/top-reach.ts): the board as
 * it is cut, its shaped edge at its ends and in the section. Centimetres, from the piece's left face, bottom and back. */
type Point = { readonly x: number; readonly y: number };

/** The piece's top where it stands out, else null: a top that ends flush is drawn in the piece's own outline. */
export function standingTop(studioCtx: StudioContext, design: EditorDesign): MountedBoard | null {
  const reach = topReach(studioCtx, design);
  return reach.front === undefined && !reach.side ? null : cabinetBoards(studioCtx, design).find(b => b.role === 'top') ?? null;
}

const upright = (y: number, height: number, section?: EdgeSection) => section?.map(p => ({ in: p.in, y: y + p.up })) ?? [{ in: 0, y }, { in: 0, y: y + height }];
/** A top seen from the front, from its lower left corner round: each end as its edge is cut. */
export function topFace(b: MountedBoard): Point[] {
  const end = (edge?: EdgeSection) => upright(b.y0, b.y1 - b.y0, edge);
  return [...end(b.profile?.right).map(p => ({ x: b.x1 - p.in, y: p.y })), ...end(b.profile?.left).reverse().map(p => ({ x: b.x0 + p.in, y: p.y }))];
}
/** A top cut from back to front: its back square, its front edge as it is cut. */
export function topSection(b: MountedBoard): Point[] {
  return [{ x: b.z0, y: b.y0 }, ...upright(b.y0, b.y1 - b.y0, b.profile?.front).map(p => ({ x: b.z1 - p.in, y: p.y })), { x: b.z0, y: b.y1 }];
}

/** Where a piece ends across, from its left face: its carcass, and its top's ends where they stand out past it. */
export function acrossTop(studioCtx: StudioContext, design: EditorDesign): number[] {
  const { side } = topReach(studioCtx, design);
  return side ? [-side, 0, design.w, design.w + side] : [0, design.w];
}

/** A piece's top in the words of a shop sheet, where it is not simply its carcass's: its thickness, reach and edge, mm. */
export function topNote(studioCtx: StudioContext, design: EditorDesign): string {
  const top = hasOwnTop(design) && design.construction ? cabinetBoards(studioCtx, design).find(b => b.role === 'top') : undefined, reach = topReach(studioCtx, design);
  if (!top || reach.front === undefined && !reach.side && !top.profile && design.construction?.topThicknessMm === undefined) return '';
  const mm = (cm: number) => Math.round(cm * 10);
  return [`top ${mm(topThickness(studioCtx, design))} mm thick`,
    ...(reach.front === undefined ? [] : [reach.front ? `${mm(reach.front)} past the fronts` : 'level with the fronts']),
    ...(reach.side ? [`${mm(reach.side)} past each side`] : []), ...(top.profile ? [top.profile.label.toLowerCase()] : [])].join(', ');
}

