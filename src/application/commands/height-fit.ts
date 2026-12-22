import type { EditorScene, EditorState } from '../projects/editor-scene';
import { drawingInputOf } from '../engine/scene-input';
import { heightSteps as stepsFor, heightUnder, piecesAbove, raisedAbove, stepOfPiece, type HeightStep } from '../../domain/catalog/height-steps';
import { nearestStand } from '../../domain/catalog/suited-height';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import type { HeightFor } from '../../domain/ergonomics/working-heights';
import { furnitureModule } from '../../domain/furniture/furniture';
import { atHeight } from '../../domain/furniture/height-share';
import { createCabinetGeometry } from '../../domain/geometry/cabinet-geometry.js';
import { rememberEndPanels } from '../../domain/kitchen/end-panels';
import { ceilingClearance } from '../../domain/studio/studio-clearance';
import { studioObstacles } from '../../domain/studio/studio-obstacles';
import { isRegularShape, resolveShape } from '../../domain/wardrobe/shape/wardrobe-shape';
import { createSceneCommands } from './scene-commands';

/**
 * What stands in the project already, made as high as suits the person: which pieces, and how high, is the domain's
 * (catalog/height-steps.ts); this makes them so with the editor's own size command. Worked out on a copy of the scene, so
 * nothing is half done; the editor puts the copy in as one undo step.
 */
export type { HeightStep } from '../../domain/catalog/height-steps';
export type HeightFit = { readonly ok: true; readonly scene: EditorScene } | {
  readonly ok: false; /** The piece that cannot, and the heights it can be made for as it is filled (cm), where that is what stops it. */
  readonly piece: string; readonly range?: readonly [number, number] | undefined;
};

/** Why a height was not taken, in the words of a message; `length` writes one (the editor's in the unit chosen). */
export function heightRefusal(fit: Extract<HeightFit, { ok: false }>, what: HeightFor, length = (cm: number) => `${cm} cm`): string {
  const [least, most] = fit.range?.map(length) ?? [];
  return (!fit.range ? `${fit.piece} cannot be that high where it stands.`
    : what === 'worktop' ? `${fit.piece} needs the worktop at ${least} to ${most}.` : `${fit.piece} can be ${least} to ${most} high with what is in it.`) + ' Nothing was changed.';
}

const tenth = (cm: number) => Math.round(cm * 10) / 10;
const holds = (state: EditorState) => state.secs.map(items => items.map(item => item.k).join()).join('|') + state.dividers.length;

/** Takes a fitted scene into the one being worked on, each piece and its design staying the object it is: a spec's steps go
 * on with them. */
export function keepFitted(scene: EditorScene, fitted: EditorScene): void {
  for (const { state, ...pose } of fitted.wardrobes) {
    const piece = scene.wardrobes.find(p => p.id === pose.id)!, held = piece.state as unknown as Record<string, unknown>;
    for (const key of Object.keys(held)) if (!(key in state)) delete held[key];
    Object.assign(held, state);
    Object.assign(piece, pose);
  }
}

export function createHeightFit({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createHeightFit');
  /** What stands at another height than suits the person who uses it, each with the nearest height it can be made at. None
   * where nothing says who that is. */
  const heightSteps = (scene: EditorScene): HeightStep[] => stepsFor(studioCtx, drawingInputOf(scene));
  /** The kitchen, the desk or the bench piece `id` belongs to, brought to `to`. */
  const heightStep = (scene: EditorScene, id: number, to: number): HeightStep | null => stepOfPiece(studioCtx, drawingInputOf(scene), id, to);

  /** The scene with that done, or the piece it cannot be done to: nothing is changed then. */
  function fitHeight(source: EditorScene, step: HeightStep): HeightFit {
    const scene = structuredClone(source), all = scene.wardrobes, commands = createSceneCommands(() => scene, { studioCtx });
    const units = all.filter(piece => step.pieces.includes(piece.id)), input = drawingInputOf(scene);
    const raised = raisedAbove(studioCtx, input, piecesAbove(input, step), step.to - step.from), above = all.filter(piece => raised.has(piece.id));
    const chosen = scene.activeWardrobe, moved = new Set([...units, ...above]);
    for (const unit of units) {
      const h = heightUnder(studioCtx, unit.state, step.to), before = structuredClone(unit.state);
      // Loose boards are the person's own and stay where they are, as under a shaped top: the size command says if they can.
      const plain = !before.dividers.length && isRegularShape(before.shape), shared = plain ? atHeight(studioCtx, before, h) : null;
      if (plain && !shared) {
        const [least, most] = furnitureModule(before).sizes(studioCtx, before).h, top = (height: number) => tenth(nearestStand(studioCtx, before, height) + step.to - h);
        return { ok: false, piece: unit.name, range: [top(least!), top(most!)] };
      }
      // The size command holds it to the business's limits and the ceiling, with what moves with it out of the way.
      scene.wardrobes = [...all.filter(piece => !moved.has(piece)), unit];
      scene.activeWardrobe = unit.id;
      // Going down, what is in it goes first: the size command would take out what does not fit under the new top as it is.
      if (shared && h < unit.state.h) unit.state.secs = structuredClone(shared.secs);
      if (Math.abs(unit.state.h - h) >= .05) commands.setCabinetSize('h', h, false, unit);
      scene.wardrobes = all;
      if (Math.abs(unit.state.h - h) >= .05 || holds(unit.state) !== holds(before)) return { ok: false, piece: unit.name };
      if (shared) unit.state.secs = shared.secs;
    }
    scene.activeWardrobe = chosen;
    for (const piece of above) piece.y = raised.get(piece.id)!;
    const { cabinetCollides } = createCabinetGeometry(studioCtx, () => scene.wardrobes, () => studioObstacles(scene.studio));
    const blocked = [...moved].find(piece => cabinetCollides(piece)
      || ceilingClearance(scene.studio, { ...piece, w: piece.state.w, d: piece.state.d })(resolveShape(studioCtx, piece.state)));
    if (blocked) return { ok: false, piece: blocked.name };
    rememberEndPanels(studioCtx, scene.wardrobes);
    return { ok: true, scene };
  }
  return { heightSteps, heightStep, fitHeight };
}
