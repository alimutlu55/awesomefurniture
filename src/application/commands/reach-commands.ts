import type { EditorScene } from '../projects/editor-scene';
import { clampPersonHeight, workingHeight } from '../../domain/ergonomics/working-heights';
import { applyMaxReach, clampReach } from '../../domain/wardrobe/max-reach';

interface Ports { checkpoint(): void; report(message: string): void }

/** The person the project is for: how tall they are, and how high they reach, each one figure for every piece in it. */
export function createReachCommands(getScene: () => EditorScene, { checkpoint }: Ports) {
  const reachAll = (scene: EditorScene, reach: number | undefined) => {
    if (reach === undefined) delete scene.maxReach; else scene.maxReach = reach;
    for (const cabinet of scene.wardrobes) applyMaxReach(cabinet.state, scene.maxReach);
  };
  return {
    /** The project's max reach: one height for every wardrobe and cabinet in it. Setting it is one undo step; clearing it
     * (null) puts every design back to the usual height and hides the reach line and its figures. `recordHistory` false is
     * for live previews (a figure being dragged), whose caller owns the one undo step. */
    setMaxReach(value: number | null, recordHistory = true): boolean {
      const scene = getScene(), next = value === null ? undefined : Number.isFinite(value) ? clampReach(value) : scene.maxReach;
      if (next === scene.maxReach) return false;
      if (recordHistory) checkpoint();
      reachAll(scene, next);
      return true;
    },
    /** How tall the person is, one undo step: new pieces start at heights that suit them (catalog/suited-height.ts), and
     * the max reach is set to the one that follows. Pieces already there stay as they are. Cleared (null), the reach it
     * gave goes with it; one typed over it since stays. */
    setPersonHeight(value: number | null): boolean {
      const scene = getScene(), before = scene.personHeight;
      const next = value === null ? undefined : Number.isFinite(value) ? clampPersonHeight(value) : before;
      if (next === before) return false;
      checkpoint();
      if (next !== undefined) {
        scene.personHeight = next;
        reachAll(scene, workingHeight('reach', next));
      } else {
        delete scene.personHeight;
        if (scene.maxReach === workingHeight('reach', before!)) reachAll(scene, undefined);
      }
      return true;
    },
  };
}
