import type { ProfileVertex, Vec } from '../../basics/domain/geometry/profile-polygon';
import { primaryView, surfaceProfile, withSurfaceProfile, setSurfaceDepth, type SurfaceProfile, type SurfaceRef, type SurfaceView } from '../domain/surface-profile';
import { setWallSize } from '../domain/studio-edit';
import { AUTO_ALIGN_CM, resolveAlignment } from '../../basics/domain/geometry/alignment';
import { outerEdgeHeight, setOuterEdgeHeight } from '../domain/ceiling-edge';
import { STUDIO_LIMITS, wallFace } from '../../design/domain/studio/studio';
import { neighbourPoints } from './studio-align';
import { applyShapeField, shapeFields, type ShapeField } from './surface-shape-fields';
import { builtInFields, sizedByRows } from './built-in-fields';
import { builtInKind } from '../domain/room-part-tools';
import type { ShapePick } from './surface-shape-drawing';
import type { SurfaceShapeEditorPorts } from './surface-shape-editor.ports';
import { adjoiningWallReferences } from './adjoining-wall-references';
import { measureNumber, unitSuffix } from '../../kit/presentation/editor-format.js';

/** Geometry and commands behind the shared Size drawing. The pointer, zoom and field UI have one owner. */
export interface ShapeEditorBackend {
  readonly restorePreview?: boolean;
  readonly autoFocusNarrow?: boolean;
  project?(profile: SurfaceProfile, points: readonly ProfileVertex[]): ProfileVertex[];
  problem?(): string | null;
  read(ref: SurfaceRef, view?: SurfaceView): SurfaceProfile | null;
  write(ref: SurfaceRef, points: readonly ProfileVertex[], view: SurfaceView | undefined, record?: boolean, quiet?: boolean): boolean;
  primary(ref: SurfaceRef): SurfaceView;
  neighbours(profile: SurfaceProfile): readonly Vec[];
  fields(profile: SurfaceProfile, points: readonly ProfileVertex[], pick: ShapePick): ShapeField[];
  field(key: string, value: number, profile: SurfaceProfile, pick: ShapePick): boolean | undefined;
  preview(): void;
  settle(): void;
  reset?(profile: SurfaceProfile): ProfileVertex[] | null;
  resetLabel?(profile: SurfaceProfile): string;
  /** The part is sized from the one view it opens in, by its own few sizes: no Front | Side switch, no Flip, no hint. */
  oneView?(profile: SurfaceProfile): boolean;
}

export function createSurfaceShapeBackend({ model, sceneCommands, redraws, callbacks }: Pick<SurfaceShapeEditorPorts, 'model' | 'sceneCommands' | 'redraws' | 'callbacks'>): ShapeEditorBackend {
  let problem: string | null = null;
  /** The built-in a ceiling shape is, when it is sized by its own rows in the view it opens in. */
  const builtIn = (s: SurfaceProfile) => {
    const room = model.scene.studio, c = s.ref.kind === 'ceiling' ? room?.ceilings?.find(x => x.id === s.ref.id) : undefined;
    return room && c && s.primary ? builtInKind(room, c) : undefined;
  };
  return {
    /** Why the room refused the last shape: a door it would cut through, a wardrobe in the way. */
    problem: () => problem,
    read: (ref, view) => {
      const room = model.scene.studio, s = room && surfaceProfile(room, ref, view);
      return room && s ? { ...s, adjoining: adjoiningWallReferences(room, s) } : null;
    },
    write(ref, points, view, record = true, quiet = false) {
      problem = null;
      if (sceneCommands.editStudio(r => withSurfaceProfile(r, ref, points, view), record, quiet)) return true;
      const room = model.scene.studio, next = room && withSurfaceProfile(room, ref, points, view);
      problem = next && sceneCommands.studioProblem ? sceneCommands.studioProblem(next) : null;
      return false;
    },
    primary: ref => model.scene.studio ? primaryView(model.scene.studio, ref) : 'front',
    neighbours: s => model.scene.studio ? neighbourPoints(model.scene.studio, s, model.scene.wardrobes.map(f =>
      ({ x: f.x, z: f.z, angle: f.angle, w: f.state.w, d: f.state.d, h: f.state.h }))) : [],
    fields(s, points, pick) {
      const c = s.ref.kind === 'ceiling' ? model.scene.studio?.ceilings?.find(x => x.id === s.ref.id) : undefined;
      const outer = c && c.run === 'along' && s.primary && !c.section && Math.min(...points.map(p => p.y)) >= STUDIO_LIMITS.minCeilingHeight ? outerEdgeHeight(c) : undefined;
      const kind = builtIn(s);
      const all = kind && !pick ? builtInFields(kind, shapeFields(s, points, pick), points) : shapeFields(s, points, pick, outer);
      // A wall stands on the floor. One that does not is a bulkhead or a drop over an opening, and says so.
      const fields = s.ref.kind !== 'wall' ? all : all.map(f => f.key !== 'floor' ? f
        : { ...f, fold: { title: 'Raised wall', note: 'Lifts the wall and leaves open space under it', open: f.value > .05 } });
      if (!pick && s.ref.kind === 'wall' && s.view === 'front') {
        // The wall's own length, inside the room, comes first: typing it moves the wall's free end, as dragging the
        // wall does. It stands in for the outline's Width, which looked like the wall's size but only cut the wall
        // short within its face; a wall is shaped narrower by its edges in the drawing.
        const room = model.scene.studio, wall = room?.walls.find(w => w.id === s.ref.id), face = room && wall && wallFace(room, wall);
        const whole = Math.abs(Math.min(...points.map(p => p.x)) - s.bounds.minX) < .05 && Math.abs(Math.max(...points.map(p => p.x)) - s.bounds.maxX) < .05;
        const length = face && sceneCommands.resizeWallLength ? [{ key: 'length', label: 'Length', value: face.length, hint: 'Inside the room' }] : [];
        const own = fields.filter(f => !(length.length && f.key === 'width') && !(whole && f.key === 'left'));
        return [...length, ...own, { key: 'thickness', label: 'Thickness', value: s.depth }];
      }
      return fields;
    },
    field(key, value, s, pick) {
      if (key === 'thickness') return sceneCommands.editStudio(r => setWallSize(r, s.ref.id, { thickness: value }));
      // A built-in's lowest point: its height taken from the top it hangs from.
      if (key === 'low') {
        const next = applyShapeField(s, s.points, null, 'height', Math.max(...s.points.map(p => p.y)) - value);
        return !!next && this.write(s.ref, next, s.view);
      }
      // A picked edge's Length is that edge's own (applyShapeField), not the wall's.
      if (key === 'length' && !pick && s.ref.kind === 'wall' && sceneCommands.resizeWallLength) {
        // Lines up with another wall's length within the shared tolerance, like every other room size.
        const room = model.scene.studio, targets = room?.walls.filter(w => w.id !== s.ref.id).map(w => ({ v: wallFace(room, w)?.length ?? NaN, label: '' })) ?? [];
        // Out of range, the field says so rather than quietly going back to the old length.
        if (!(value >= STUDIO_LIMITS.minWallLength && value <= STUDIO_LIMITS.maxWallLength)) {
          callbacks.report('A wall is ' + measureNumber(STUDIO_LIMITS.minWallLength) + unitSuffix() + ' to ' + measureNumber(STUDIO_LIMITS.maxWallLength) + unitSuffix() + ' long.');
          return false;
        }
        return sceneCommands.resizeWallLength(s.ref.id, resolveAlignment(value, targets, { tolerance: AUTO_ALIGN_CM })?.v ?? value);
      }
      if (key !== 'depth' && key !== 'outer') return undefined;
      return sceneCommands.editStudio(r => key === 'depth' ? setSurfaceDepth(r, s.ref, value) : setOuterEdgeHeight(r, s.ref.id, value));
    },
    preview() { if (sceneCommands.followCeilings(false)) redraws.tell(); else redraws.tell('room'); },
    settle() { sceneCommands.followCeilings(true); },
    reset: s => s.ref.kind === 'wall' ? [
      { x: s.bounds.minX, y: 0 }, { x: s.bounds.maxX, y: 0 }, { x: s.bounds.maxX, y: s.wall.height }, { x: s.bounds.minX, y: s.wall.height },
    ] : null,
    resetLabel: s => s.primary ? 'Full wall' : 'Plain side',
    oneView: s => { const kind = builtIn(s); return !!kind && sizedByRows(kind) && s.primary; },
  };
}
