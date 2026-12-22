import { pieceOf, roomOf } from '../../domain/pieces/pieces';
import { furnitureModule } from '../../domain/furniture/furniture';
import type { EditorCabinet, EditorScene } from '../projects/editor-scene';
import { createCabinetGeometry } from '../../domain/geometry/cabinet-geometry';
import { createWardrobeGeometry } from '../../domain/geometry/wardrobe-geometry';
import { studioPlacementObstacles, studioObstacles } from '../../domain/studio/studio-obstacles';
import type { Pose } from '../../domain/pieces/piece-model';
import { roomHeight } from '../../domain/studio/studio';
import { ceilingClearance } from '../../domain/studio/studio-clearance';
import { plinthOf, wardrobePanelThickness } from '../../domain/wardrobe/carcass';
import { resizeShape, resolveShape, shapeProblems } from '../../domain/wardrobe/shape/wardrobe-shape';
import { createCeilingCommands } from './ceiling-commands';
import { NOTHING_OFFERED } from '../../domain/catalog/offered-item';
import { NOTHING_ALLOWED } from '../../domain/catalog/parameter-limits-port';
import type { PieceUser } from '../../domain/ergonomics/piece-users';
import type { Purpose } from '../../domain/wardrobe/purposes';
import type { StudioContext } from '../../domain/catalog/studio-context';
import { requireStudioCtx } from '../../domain/catalog/studio-context';

/** `placementWall`: the wall a new piece goes against (the one in view); `placementAlong`: where on it to start looking, cm along it. */
export interface CreationSize { w?: number; h?: number; d?: number; from?: number; placementWall?: string; placementAlong?: number;
  /** Add furniture can look elsewhere when the wall in view is full. */
  fallbackToRoom?: boolean;
  /** The piece preset it is added from (piece-presets.ts). */
  preset?: string;
  /** Its preset's empty carcass, not the piece as the preset builds it (C5: every category offers one). */
  empty?: boolean;
  /** What its preset's shelves are for, where that is not their usual (cabinet-preset.ts `keeps`). */
  keeps?: Purpose;
  /** Who uses it, where that is not the person the home is for: it starts at heights that suit them. */
  usedBy?: PieceUser;
  /** How high a piece that hangs is hung, to its underside, cm; left out, where the business hangs one. It is placed at that height. */
  bottom?: number;
  /** A copy: where its original stands, to be put beside it. */
  beside?: Pose;
  /** Which face of the wall it goes against: its room side unless this says its back. */
  side?: 'front' | 'back' }
/** Where a new or copied piece goes, under the studio's items. */
export function createCabinetPlacement({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createCabinetPlacement');
  /** Prepare detached candidates. A failed search never changes the scene, its
   * selection, identity counters or undo history. Requested dimensions stay exact;
   * unrequested default width/depth can shrink to the available room. */
  function placeCreatedCabinet(scene: EditorScene, original: EditorCabinet, copy: boolean, wall?: string, size: CreationSize = {}): EditorCabinet | null {
    const sizes = furnitureModule(original.state).sizes(studioCtx, original.state);
    const [minW, maxW] = sizes.w, [minD, maxD] = sizes.d;
    if (!Number.isFinite(original.state.w) || original.state.w < minW || original.state.w > maxW) return null;
    if (!Number.isFinite(original.state.d) || original.state.d < minD || original.state.d > maxD) return null;
    const studio = scene.studio;
    const targetWall = wall ?? size.placementWall;
    const roomFallback = size.fallbackToRoom && !copy && !wall && size.from === undefined;
    const placementObstacles = studioPlacementObstacles(studio);
    const collision = createCabinetGeometry(studioCtx, () => scene.wardrobes, () => placementObstacles);
    const obstacles = studioObstacles(studio);
    const wallsOnly = createCabinetGeometry(studioCtx, () => [], () => obstacles);
    // follow(…, false) never refits, so no command here sets an item id or a setting.
    const ceilings = createCeilingCommands(studioCtx, () => scene, () => {}, { fittings: [], items: NOTHING_OFFERED, limits: NOTHING_ALLOWED });
    function prepare(pose: Pose, w: number, d: number): EditorCabinet | null {
      if (w < minW || w > maxW || d < minD || d > maxD) return null;
      const footprint = { ...original, x: pose.x, z: pose.z, angle: pose.angle, state: { ...original.state, w, d } };
      if (wallsOnly.cabinetCollides(footprint)) return null;
      // Even the shortest buildable cabinet cannot occupy an already filled
      // floor footprint. Prune it before sampling the room ceiling.
      if (collision.cabinetCollides({ ...footprint, state: { ...footprint.state, h: 40 } })) return null;
      const candidate = structuredClone(footprint), state = candidate.state;
      if (state.shape && w !== original.state.w) state.shape = resizeShape(state.shape, original.state.w, w, state.h, state.h);
      if (!studio) return collision.cabinetCollides(candidate) ? null : candidate;
      const cap = Math.min(sizes.h[1], roomHeight(studio) - (candidate.y || 0));
      if (cap < Math.min(40, sizes.h[0])) return null;
      if (state.h > cap) {
        if (copy || size.h !== undefined) return null;
        if (state.shape) state.shape = resizeShape(state.shape, w, w, state.h, cap);
        state.h = cap;
      }
      state.n = Math.max(1, Math.min(state.n, createWardrobeGeometry(studioCtx, () => state).maxN()));
      state.sel = Math.min(state.sel, state.n - 1);
      if ((!roomFallback || size.h === undefined) && ceilings.follow(candidate, false)) return null;
      const shape = resolveShape(studioCtx, state);
      if (shapeProblems(shape, w, wardrobePanelThickness(studioCtx, state), plinthOf(state)).length || ceilingClearance(studio, { ...candidate, w, d })(shape)) return null;
      return collision.cabinetCollides(candidate) ? null : candidate;
    }
    let accepted: EditorCabinet | null = null;
    const placement = pieceOf(studioCtx, original).place(roomOf(studioCtx, studio, scene.wardrobes), {
      wallId: targetWall, side: size.side, near: size.placementAlong, from: size.from, copy, beside: size.beside, fillWall: wall !== undefined, fallback: !!roomFallback,
      specifiedSize: { width: size.w, depth: size.d, height: size.h },
      accept: ({ x, z, angle, size: dimensions }) => {
        accepted = prepare({ x, z, angle }, dimensions.width, dimensions.depth);
        return accepted !== null;
      },
    });
    return placement ? accepted : null;
  }
  return { placeCreatedCabinet };
}
