import type { EditorCabinet } from '../../editing/application/projects/editor-scene';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import type { Point2D } from '../../room/domain/studio-plan';
import { wardrobePanelThickness } from '../../furniture/domain/wardrobe/carcass';
import { partitionPositions } from '../../furniture/domain/wardrobe/shape/wardrobe-shape';

/** Draws each piece's footprint from above, with its partitions and its front; those with a problem are marked. */
export function createFurniturePlan(studioCtx: StudioContext) {
  requireStudioCtx(studioCtx, 'createFurniturePlan');
  const footprint = ({ id, x, z, angle, state }: EditorCabinet, active: boolean, faulty: boolean) => {
    const turn = angle * Math.PI / 180, cos = Math.cos(turn), sin = Math.sin(turn), w = state.w / 2, d = state.d / 2;
    /** A point of the piece in the room: `along` its width and `out` to its front, both from its middle. */
    const at = (along: number, out: number): Point2D => ({ x: x + along * cos + out * sin, z: z - along * sin + out * cos });
    const line = (a: Point2D, b: Point2D, what: string) =>
      `<line x1="${a.x}" y1="${a.z}" x2="${b.x}" y2="${b.z}" class="${what}" vector-effect="non-scaling-stroke"/>`;
    const middle = wardrobePanelThickness(studioCtx, state) / 2 - w;
    return `<g class="sp2d-furniture-item${active ? ' active' : ''}${faulty ? ' faulty' : ''}" data-cabinet-id="${id}">
      <polygon points="${[at(-w, -d), at(w, -d), at(w, d), at(-w, d)].map(p => `${p.x},${p.z}`).join(' ')}" class="sp2d-furn-body" vector-effect="non-scaling-stroke"/>
      ${line(at(-w, d), at(w, d), 'sp2d-furn-front')}
      ${partitionPositions(studioCtx, state).map(left => line(at(left + middle, -d), at(left + middle, d), 'sp2d-furn-bay')).join('')}
    </g>`;
  };
  return (wardrobes: readonly EditorCabinet[], activeId: number | null, faulty: readonly number[] = []): string =>
    wardrobes.map(piece => footprint(piece, piece.id === activeId, faulty.includes(piece.id))).join('');
}
