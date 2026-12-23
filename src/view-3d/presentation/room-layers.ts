import type * as THREE from 'three';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import { createStudioRenderer } from './studio-renderer';
import { createKitchenRunRenderer } from './kitchen-run-renderer';

export interface RoomLayersPorts {
  readonly studioCtx: StudioContext;
  /** The editor's scene, when it draws in 3D; with none there is nothing to draw the room in. */
  readonly scene: THREE.Scene | undefined;
  readonly resources: Parameters<typeof createKitchenRunRenderer>[2];
  readonly lifetime: { cleanup(dispose: () => void): void };
  readonly renderState: { sharedGroups: THREE.Object3D[]; readonly wardrobeGroups: readonly THREE.Object3D[] };
}

/**
 * What the room itself puts in the scene beside the pieces: its walls, doors, windows, fixtures and furnishings, and the
 * kitchen runs, the worktop, plinth, sinks and hobs that neighbouring kitchen units share. Both are taken down with the
 * editor.
 */
export function createRoomLayers({ studioCtx, scene, resources, lifetime, renderState }: RoomLayersPorts) {
  requireStudioCtx(studioCtx, 'createRoomLayers');
  if (!scene) return { studio: null, kitchenRuns: null };
  const studio = createStudioRenderer(studioCtx, scene);
  lifetime.cleanup(() => studio.dispose());
  const kitchenRuns = createKitchenRunRenderer(studioCtx, scene, resources, () => renderState.wardrobeGroups);
  lifetime.cleanup(() => kitchenRuns.dispose());
  renderState.sharedGroups = [kitchenRuns.group];
  return { studio, kitchenRuns };
}
