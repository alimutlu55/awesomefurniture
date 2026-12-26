import type { EditorCabinet, EditorScene } from '../../../editing/application/projects/editor-scene';
import { createCabinetGeometry } from '../../../layout/domain/geometry/cabinet-geometry.js';
import { studioObstacles } from '../../../layout/domain/pieces/room-things';
import { createMisfit } from '../../../build/application/projects/misfit';
import { createSceneCommands } from '../../../layout/application/commands/scene-commands';
import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';

/**
 * What is done to several picked pieces together (the toolbar's Select): lined up, or copied. Worked out on a
 * copy of the scene, so nothing half done ever shows; the editor puts the copy in as one undo step.
 */
export type SeveralResult = { readonly ok: true; readonly scene: EditorScene; readonly changed: number } | { readonly ok: false; readonly message: string };

const front = (piece: EditorCabinet) => { const a = piece.angle * Math.PI / 180; return { x: Math.sin(a), z: Math.cos(a) }; };

/** Several pieces lined up or copied at once, under the studio's items. */
export function createSeveralCommands({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createSeveralCommands');
  const { roomUnder } = createMisfit({ studioCtx });

  /** Line up: the fronts of the picked pieces in one line, each slid along its own depth to the front that stands
   * furthest out, so none is pushed back into the wall behind it. A piece turned another way than the first one picked, or
   * one that would run into something there, stays where it is. */
  function lineUpPieces(source: EditorScene, ids: readonly number[]): SeveralResult {
    const scene = structuredClone(source), picked = ids.map(id => scene.wardrobes.find(w => w.id === id)).filter((p): p is EditorCabinet => !!p);
    const anchor = picked[0];
    if (!anchor || picked.length < 2) return { ok: false, message: 'Select two or more pieces to line up.' };
    const collision = createCabinetGeometry(studioCtx, () => scene.wardrobes, () => studioObstacles(studioCtx, scene.studio));
    const f = front(anchor), frontAt = (piece: EditorCabinet) => piece.x * f.x + piece.z * f.z + piece.state.d / 2;
    const facing = (piece: EditorCabinet) => Math.abs(((piece.angle - anchor.angle) % 360 + 540) % 360 - 180) <= .5;
    const line = Math.max(...picked.filter(facing).map(frontAt));
    let changed = 0, turned = 0;
    for (const piece of picked) {
      if (!facing(piece)) { turned++; continue; }
      const move = line - frontAt(piece);
      if (Math.abs(move) < .05) continue;
      const pose = { x: Math.round((piece.x + f.x * move) * 10) / 10, z: Math.round((piece.z + f.z * move) * 10) / 10 };
      if (collision.cabinetCollides({ ...piece, ...pose })) continue;
      Object.assign(piece, pose);
      changed++;
    }
    if (!changed) return { ok: false, message: turned === picked.length - 1 ? 'These pieces face different ways.' : 'They are already in line, or there is no room to move them.' };
    return { ok: true, scene, changed };
  }

  /** A copy of each picked piece, placed as Duplicate places one. */
  function duplicatePieces(source: EditorScene, ids: readonly number[]): SeveralResult {
    const scene = structuredClone(source), commands = createSceneCommands(() => scene, { studioCtx, roomUnder }), active = scene.activeWardrobe;
    let changed = 0;
    for (const id of ids) {
      if (!scene.wardrobes.some(w => w.id === id)) continue;
      scene.activeWardrobe = id;
      if (commands.addCabinet(true)) changed++;
    }
    scene.activeWardrobe = active;
    return changed ? { ok: true, scene, changed } : { ok: false, message: 'There is no room for a copy.' };
  }
  return { lineUpPieces, duplicatePieces };
}
