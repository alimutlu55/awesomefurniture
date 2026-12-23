import type { PlacedPiece } from '../../furniture/domain/placed-piece';
import { leafHinge } from '../../furniture/domain/drawings/leaf-swing';
import type { EditorCabinet, EditorScene } from '../../editing/application/projects/editor-scene';
import { drawingInputOf } from '../../layout/application/scene-input';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import { piecefronts } from '../../furniture/domain/drawings/fronts';
import { placePieces } from '../../layout/domain/room-pieces';
import type { SideRoom } from '../../furniture/domain/wardrobe/hinge-rules';

/**
 * What stands beside each piece as its doors are drawn with it (room-pieces.ts `sides`), and what that does to them. A
 * piece is drawn again when its own design changes; how its doors hang and how far they open depends on the room too,
 * so a piece moved to a wall, or a wall moved to it, is drawn again where that changes a door, and only there.
 */
export function createRoomBeside({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createRoomBeside');
  let placed = new Map<number, PlacedPiece>();
  const known = new Map<number, { readonly from: string; readonly doors: string }>();
  /** Every door's hinge and how far it opens, worked out once for a design and what stands beside it. */
  function doorsOf({ id, state }: EditorCabinet): string {
    const piece = placed.get(id);
    if (!piece) return '';
    const from = JSON.stringify([piece.sides, state]), was = known.get(id);
    if (was?.from === from) return was.doors;
    const doors = piecefronts(studioCtx, piece.design).fronts.flatMap(f => f.opens === 'side' ? [leafHinge(studioCtx, piece, f)] : []).map(h => h.key + h.angle).join();
    known.set(id, { from, doors });
    return doors;
  }
  return {
    /** Lays the room out again and says what it does to every piece's doors, by piece. It walks every piece, so it is asked
     * once each time the scene is drawn after a change. */
    read(scene: EditorScene): ReadonlyMap<number, string> {
      placed = new Map(placePieces(studioCtx, drawingInputOf(scene)).map(p => [p.id, p]));
      for (const id of known.keys()) if (!placed.has(id)) known.delete(id);
      return new Map(scene.wardrobes.map(w => [w.id, doorsOf(w)]));
    },
    sidesOf: (id: number): SideRoom | undefined => placed.get(id)?.sides,
  };
}
