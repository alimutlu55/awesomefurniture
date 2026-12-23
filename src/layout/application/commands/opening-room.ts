import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../../catalogue/domain/studio-context';
import { createCabinetGeometry } from '../../domain/geometry/cabinet-geometry';
import { openingAccess } from '../../../room/domain/studio-obstacles';
import type { EditorCabinet, EditorScene } from '../../../editing/application/projects/editor-scene';

/**
 * The room kept in front of the room's doors and windows, for what makes a piece or a row longer by itself (Fill the gap,
 * Fit to wall): it stops where a new piece would be refused. A wall cabinet is stopped by a window, a base cabinet under
 * its sill is not.
 */
export function createOpeningRoom({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createOpeningRoom');
  const keptIn = (scene: EditorScene) => scene.studio ? openingAccess(scene.studio) : [];

  /** Whether a piece stands in front of a door or a window. */
  const beforeOpening = (scene: EditorScene, cabinet: EditorCabinet): boolean => {
    const kept = keptIn(scene);
    return !!kept.length && createCabinetGeometry(studioCtx, () => [], () => kept).cabinetCollides(cabinet);
  };
  /** How much of `distance` a piece may grow to a side: only what it grows by is held, not where it stands already. */
  const roomBeforeOpening = (scene: EditorScene, cabinet: EditorCabinet, side: 'left' | 'right', distance: number): number => {
    const kept = keptIn(scene);
    if (!kept.length || distance <= 0) return distance;
    const turn = cabinet.angle * Math.PI / 180, sign = side === 'left' ? -1 : 1, { cabinetCollides } = createCabinetGeometry(studioCtx, () => [], () => kept);
    const meets = (by: number) => {
      const off = sign * (cabinet.state.w + by) / 2;
      return cabinetCollides({ ...cabinet, x: cabinet.x + Math.cos(turn) * off, z: cabinet.z - Math.sin(turn) * off, state: { ...cabinet.state, w: by } });
    };
    if (!meets(distance)) return distance;
    let [clear, stopped] = [0, distance];
    while (stopped - clear > .01) { const by = (clear + stopped) / 2; if (meets(by)) stopped = by; else clear = by; }
    return Math.floor(clear * 10 + .11) / 10;
  };
  return { beforeOpening, roomBeforeOpening };
}
