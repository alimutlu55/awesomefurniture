import { unitAxes } from '../../basics/domain/geometry/turned';
import { worktopThickness } from '../../catalogue/domain/materials/configured-materials';
import { FRAME_MIN } from './framed-extent';
import { standsInRuns } from '../../design/domain/furniture/furniture-traits';
import { kitchenAlong } from '../../furniture/domain/kitchen/kitchen-runs';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

interface FurnitureFramingPorts {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
  readonly model: Pick<import('../../editing/application/projects/editor-model.js').EditorModel, 'scene' | 'activeCabinet'>;
  readonly camera: Readonly<Pick<ReturnType<typeof import('./camera-controller.js').createCameraController>, 'frameWardrobe' | 'frameBox'>>;
}

/** The view a design opens on when it opens to be edited, shown at once. The selected furniture: a wardrobe on its own, a kitchen cabinet with the kitchen along its wall, seen from
 * a little to the side and above, so a unit added to a run is seen where it joins the others. */
export function createFurnitureFraming({ studioCtx, model, camera }: FurnitureFramingPorts) {
  requireStudioCtx(studioCtx, 'createFurnitureFraming');
  return {
    frame() {
      const unit = model.activeCabinet();
      if (!model.scene.wardrobes.length || !standsInRuns(unit.state)) { camera.frameWardrobe({ instant: true }); return; }
      const xs: number[] = [], zs: number[] = [];
      let h = 0;
      for (const c of kitchenAlong(model.scene.wardrobes, unit)) {
        const { u, v } = unitAxes(c.angle);
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
          xs.push(c.x + u.x * a * c.state.w / 2 + v.x * b * c.state.d / 2);
          zs.push(c.z + u.z * a * c.state.w / 2 + v.z * b * c.state.d / 2);
        }
        h = Math.max(h, (c.y || 0) + c.state.h + worktopThickness(studioCtx, c.state));
      }
      const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
      // At least the smallest view of any furniture, so one cabinet is seen in the room rather than filling the screen.
      const w = Math.max(x1 - x0, FRAME_MIN.w), d = Math.max(z1 - z0, FRAME_MIN.w);
      // Aimed at the middle of the kitchen's height, so base units sit mid-screen with their handles above the toolbar.
      camera.frameBox({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w, d, h: Math.max(h, FRAME_MIN.h), y: h / 2 }, unit.angle * Math.PI / 180 + .18, .22, 1.15, false, true);
    },
  };
}
