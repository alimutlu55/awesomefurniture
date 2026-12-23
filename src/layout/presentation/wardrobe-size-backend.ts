import type { WardrobeShape } from '../../design/domain/wardrobe/shape/outline';
import type { EditorModel } from '../../editing/application/projects/editor-model';
import type { createSceneCommands } from '../application/commands/scene-commands';
import { resolveShape } from '../../furniture/domain/wardrobe/shape/wardrobe-shape';
import { constrainWardrobeDrawing } from '../../furniture/domain/wardrobe/shape/size-drawing-constraints';
import { withRear } from '../../furniture/domain/wardrobe/shape/depth-shape';
import { hangsOnWall } from '../../design/domain/furniture/piece-stand';
import { wardrobeDrawingProfile, wardrobeDrawingRoof } from '../domain/size-drawing-profile';
import type { ShapeEditorBackend } from '../../room/presentation/shape-editor-backend';
import { shapeFields } from '../../room/presentation/surface-shape-fields';
import { createWardrobeGeometry } from '../../furniture/domain/geometry/wardrobe-geometry';
import type { DesignHistory } from '../../editing/application/history/design-edits';
import type { Redraws } from '../../editing/application/redraws';
import { pieceOf } from '../domain/pieces/pieces';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

export interface WardrobeSizeBackendPorts {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
  model: Pick<EditorModel, 'activeCabinet' | 'scene' | 'snapshot' | 'restore'>;
  sceneCommands: Pick<ReturnType<typeof createSceneCommands>, 'setShape' | 'shapeEditProblem' | 'growFrontShape' | 'setCabinetSize' | 'previewTranslation'>;
  history: Pick<DesignHistory, 'begin'>;
  redraws: Pick<Redraws, 'tell'>;
  blocked?(width: number, bay?: number): void;
  report(message: string): void;
}

/** Adapts the existing wardrobe model and validated commands to the same drawing used by studio surfaces. */
export function createWardrobeSizeBackend({ studioCtx, model, sceneCommands, history, redraws, report, blocked }: WardrobeSizeBackendPorts): ShapeEditorBackend {
  requireStudioCtx(studioCtx, 'createWardrobeSizeBackend');
  let problem: string | null = null;
  /** `record`: as one undo step of its own, not as part of a drag. */
  const atomic = (record: boolean, change: () => boolean) => {
    const before = model.snapshot(), edit = record ? history.begin() : null;
    if (!change()) { model.restore(before); return false; }
    edit?.keep();
    return true;
  };
  const backend: ShapeEditorBackend = {
    restorePreview: true,
    autoFocusNarrow: false,
    project: (profile, points) => constrainWardrobeDrawing(profile.points, points),
    problem: () => problem,
    read: (ref, view) => model.scene.wardrobes.length && ref.id === 'wardrobe:' + model.activeCabinet().id
      ? wardrobeDrawingProfile(studioCtx, model.activeCabinet(), view) : null,
    primary: () => 'front',
    neighbours: () => model.scene.wardrobes.filter(c => c.id !== model.activeCabinet().id).map(c => ({ x: 0, y: (c.y || 0) + c.state.h })),
    fields(s, points, pick) {
      // How far it is from the floor is a size only of a piece that is off it: hung on the wall, or raised.
      const hung = hangsOnWall(model.activeCabinet().state);
      const fields = shapeFields(s, points, pick).filter(f => pick || (f.key !== 'left' && (hung || f.key !== 'floor' || f.value > .05)))
        .map(f => !pick && f.key === 'width' ? { ...f, label: s.view === 'front' ? 'Width' : 'Depth' } : f);
      if (!pick) {
        if (s.view === 'front') fields.splice(2, 0, { key: 'depth', label: 'Depth', value: model.activeCabinet().state.d });
      }
      return fields;
    },
    field(key, value, profile) {
      if (key === 'depth' || (key === 'width' && resolveShape(studioCtx, model.activeCabinet().state).top.length === 2)) {
        const axis = key === 'width' && profile.view === 'front' ? 'w' : 'd';
        const piece = model.activeCabinet(), range = pieceOf(studioCtx, piece).limits()[axis === 'w' ? 'width' : 'depth'];
        const least = axis === 'w' ? createWardrobeGeometry(studioCtx, () => piece.state).minTotal() : 0;
        // A size typed is that size or none. One the piece is not made in is not tried at the nearest it could be: what that
        // would have cost ("2 modules no longer fit") would be said of a change that was never kept.
        if (range && !(value >= Math.max(range[0], least) - .001 && value <= range[1] + .001)) {
          if (axis === 'w') blocked?.(value); else report('Keep the depth within the wardrobe size limits.');
          return false;
        }
        let bay: number | undefined;
        const ok = atomic(true, () => {
          const c = model.activeCabinet();
          if (Math.abs(c.state[axis] - value) < .001) return true;
          return sceneCommands.setCabinetSize(axis, value, false, c, i => { bay = i; }) && Math.abs(c.state[axis] - value) < .001;
        });
        if (!ok && axis === 'w') blocked?.(value, bay);
        return ok;
      }
      return undefined;
    },
    write(ref, points, view = 'front', record = true, quiet = false) {
      problem = null;
      if (ref.id !== 'wardrobe:' + model.activeCabinet().id) return false;
      const roof = wardrobeDrawingRoof(points);
      if (!roof || (view === 'side' && roof.top.length !== 2)) {
        problem = 'Keep the wardrobe base level and its sides upright. Edit the top edge to add corners or steps.';
        if (!quiet) report(problem);
        return false;
      }
      return atomic(record, () => {
        const c = model.activeCabinet(), original = resolveShape(studioCtx, c.state), angle = c.angle * Math.PI / 180;
        const base = c.y || 0;
        if (Math.abs(base - roof.floor) > .001) {
          sceneCommands.previewTranslation(c.id, { x: c.x, y: roof.floor, z: c.z });
          if (Math.abs((c.y || 0) - roof.floor) > .001) { problem = 'That floor height does not fit here.'; return false; }
        }
        let shape: WardrobeShape;
        if (view === 'side') {
          if (Math.abs(roof.width - c.state.d) > .001 && !sceneCommands.setCabinetSize('d', roof.width, false)) {
            problem = 'That depth does not fit in the available space.'; return false;
          }
          if (Math.abs(c.state.d - roof.width) > .001) { problem = 'Keep the depth within the wardrobe size limits.'; return false; }
          const front = Math.max(...original.top.map(p => p.y)), rear = Math.max(...(original.back ?? original.top.map(p => p.y)));
          shape = { template: 'custom', top: original.top.map(p => ({ ...p, y: p.y + roof.top[1]!.y - front })),
            back: original.top.map((p, i) => (original.back?.[i] ?? p.y) + roof.top[0]!.y - rear) };
        } else {
          const scaled = { ...original, top: original.top.map(p => ({ ...p, x: p.x * roof.width / c.state.w })) };
          shape = { ...withRear(scaled, roof.top), template: 'custom' };
          const offset = roof.left + (roof.width - c.state.w) / 2;
          const frame = { w: roof.width, x: c.x + offset * Math.cos(angle), z: c.z - offset * Math.sin(angle) };
          shape = sceneCommands.growFrontShape(shape, scaled, frame);
          if (JSON.stringify(shape) === JSON.stringify(c.state.shape) && Math.abs(offset) < .001 && roof.width === c.state.w) return true;
          problem = sceneCommands.shapeEditProblem(shape, frame);
          return !problem && sceneCommands.setShape(shape, false, !quiet, frame);
        }
        if (JSON.stringify(shape) === JSON.stringify(c.state.shape)) return true;
        problem = sceneCommands.shapeEditProblem(shape);
        return !problem && sceneCommands.setShape(shape, false, !quiet);
      });
    },
    preview: () => { redraws.tell(); },
    settle() {},
  };
  return backend;
}
