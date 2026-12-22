import type { EditorCabinet, EditorScene, EditorState } from '../projects/editor-scene';
import { hungAt, nearestStand, suitedStorageSize, suitedWorktop, worktopOn } from '../../domain/catalog/suited-height';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import type { HeightFor } from '../../domain/ergonomics/working-heights';
import { furnitureModule, standsInRuns } from '../../domain/furniture/furniture';
import { atHeight } from '../../domain/furniture/height-share';
import { piecePreset } from '../../domain/furniture/piece-presets';
import { createCabinetGeometry } from '../../domain/geometry/cabinet-geometry.js';
import { rememberEndPanels } from '../../domain/kitchen/end-panels';
import { isWorktopFixture, kitchenUnit } from '../../domain/kitchen/kitchen-units';
import { atPresetHeight } from '../../domain/kitchen/kitchen-design';
import { unitAxes } from '../../domain/kitchen/kitchen-runs';
import { worktopThickness } from '../../domain/materials/configured-materials';
import { planRooms, roomHolding } from '../../domain/studio/room-polygons';
import { roomHeight } from '../../domain/studio/studio';
import { ceilingClearance } from '../../domain/studio/studio-clearance';
import { studioObstacles } from '../../domain/studio/studio-obstacles';
import { isRegularShape, resolveShape } from '../../domain/wardrobe/shape/wardrobe-shape';
import { createSceneCommands } from './scene-commands';

/**
 * What stands in the project already, made as high as suits the person (ergonomics/working-heights.ts). A kitchen is one
 * thing: every cabinet under its worktop takes the new height, and the sink, the hob and what hangs over it move with it.
 * Worked out on a copy of the scene, so nothing is half done; the editor puts the copy in as one undo step.
 */
export interface HeightStep {
  readonly what: HeightFor;
  /** How high it is now, and the height that suits the person (cm over the floor; a kitchen's: the top of its worktop). */
  readonly from: number; readonly to: number;
  /** The pieces that take another height. */
  readonly pieces: readonly number[];
}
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
const onFloor = (piece: EditorCabinet) => Math.abs(piece.y || 0) < .5;
/** Whether the middle of `piece` is over `under`, seen from above. */
function over(piece: EditorCabinet, under: EditorCabinet): boolean {
  const { u, v } = unitAxes(under.angle), x = piece.x - under.x, z = piece.z - under.z;
  return Math.abs(x * u.x + z * u.z) < under.state.w / 2 && Math.abs(x * v.x + z * v.z) < under.state.d / 2;
}
const commonest = (values: readonly number[]) => [...values].sort((a, b) => values.filter(v => v === b).length - values.filter(v => v === a).length)[0]!;
const holds = (state: EditorState) => state.secs.map(items => items.map(item => item.k).join()).join('|') + state.dividers.length;

export function createHeightFit({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createHeightFit');
  /** The height a piece is known by: a unit under a worktop by the worktop's top, any other by its own. */
  const topOf = (state: EditorState) => standsInRuns(state) ? tenth(worktopOn(studioCtx, state)) : state.h;
  const heightUnder = (state: EditorState, top: number) => standsInRuns(state) ? tenth(top - worktopThickness(studioCtx, state)) : top;
  /** The kitchen pieces of each room of the plan, together; with no room, all of them. */
  function kitchens(scene: EditorScene): EditorCabinet[][] {
    const rooms = scene.studio ? planRooms(scene.studio) : [], byRoom = new Map<unknown, EditorCabinet[]>();
    for (const piece of scene.wardrobes.filter(({ state }) => standsInRuns(state))) {
      const room = roomHolding(rooms, piece);
      byRoom.set(room, [...byRoom.get(room) ?? [], piece]);
    }
    return [...byRoom.values()];
  }

  /** What stands at another height than suits the person: each kitchen, then the desks and the benches. None where the
   * project does not say how tall they are. */
  function heightSteps(scene: EditorScene): HeightStep[] {
    const { personHeight: person } = scene, steps: HeightStep[] = [];
    if (person === undefined) return steps;
    const worktop = suitedWorktop(studioCtx, person);
    for (const kitchen of kitchens(scene)) {
      const floor = kitchen.filter(piece => onFloor(piece) && kitchenUnit(piece.state.unit).heightFor);
      const usual = floor.filter(({ state }) => !atPresetHeight(state));
      if (!usual.length) continue;
      const from = commonest(usual.map(({ state }) => topOf(state)));
      if (Math.abs(from - worktop) < .05) continue;
      // Its worktop is the one most of its cabinets carry. A cabinet that could stand nearer to it was made higher or
      // lower for a reason (a bar) and stays.
      const pieces = floor.filter(({ state }) => Math.abs(nearestStand(studioCtx, state, heightUnder(state, from)) - state.h) < .05);
      steps.push({ what: 'worktop', from, to: worktop, pieces: pieces.map(piece => piece.id) });
    }
    for (const { id, state } of scene.wardrobes.filter(onFloor)) {
      const preset = piecePreset(studioCtx, state.piecePreset);
      if (!preset?.heightFor || preset.ownSize?.h !== undefined) continue;
      const to = suitedStorageSize(studioCtx, preset.id, person).h, same = steps.findIndex(step => step.what === preset.heightFor && step.to === to);
      if (Math.abs(state.h - to) < .05) continue;
      if (same < 0) steps.push({ what: preset.heightFor, from: state.h, to, pieces: [id] });
      else steps[same] = { ...steps[same]!, pieces: [...steps[same]!.pieces, id] };
    }
    return steps;
  }

  /** The scene with that done, or the piece it cannot be done to: nothing is changed then. */
  function fitHeight(source: EditorScene, step: HeightStep): HeightFit {
    const scene = structuredClone(source), all = scene.wardrobes, commands = createSceneCommands(() => scene, { studioCtx });
    const units = all.filter(piece => step.pieces.includes(piece.id));
    const kitchen = step.what === 'worktop' ? kitchens(scene).find(pieces => pieces.includes(units[0]!)) ?? [] : [];
    const still = kitchen.filter(piece => onFloor(piece) && !units.includes(piece));
    const above = kitchen.filter(piece => !onFloor(piece) && !still.some(unit => over(piece, unit)));
    const chosen = scene.activeWardrobe, moved = new Set([...units, ...above]);
    for (const unit of units) {
      const h = heightUnder(unit.state, step.to), before = structuredClone(unit.state);
      // Loose boards are the person's own and stay where they are, as under a shaped top: the size command says if they can.
      const plain = !before.dividers.length && isRegularShape(before.shape), shared = plain ? atHeight(studioCtx, before, h) : null;
      if (plain && !shared) {
        const [least, most] = furnitureModule(before).sizes(studioCtx, before).h, top = (height: number) => tenth(nearestStand(studioCtx, before, height) + step.to - h);
        return { ok: false, piece: unit.name, range: [top(least!), top(most!)] };
      }
      // The size command holds it to the business's limits and the ceiling, with what moves with it out of the way.
      scene.wardrobes = [...all.filter(piece => !moved.has(piece)), unit];
      scene.activeWardrobe = unit.id;
      if (Math.abs(unit.state.h - h) >= .05) commands.setCabinetSize('h', h, false, unit);
      scene.wardrobes = all;
      if (Math.abs(unit.state.h - h) >= .05 || holds(unit.state) !== holds(before)) return { ok: false, piece: unit.name };
      if (shared) unit.state.secs = shared.secs;
    }
    scene.activeWardrobe = chosen;
    if (kitchen.length) raise(scene, above, step.to - step.from);
    const { cabinetCollides } = createCabinetGeometry(studioCtx, () => scene.wardrobes, () => studioObstacles(scene.studio));
    const blocked = [...moved].find(piece => cabinetCollides(piece)
      || ceilingClearance(scene.studio, { ...piece, w: piece.state.w, d: piece.state.d })(resolveShape(studioCtx, piece.state)));
    if (blocked) return { ok: false, piece: blocked.name };
    rememberEndPanels(studioCtx, scene.wardrobes);
    return { ok: true, scene };
  }

  /** What stands on the worktop goes with it. What hangs over it goes as far, all by the same, held under the ceiling and
   * within the heights the business hangs them at. */
  function raise(scene: EditorScene, above: readonly EditorCabinet[], by: number): void {
    const hung = above.filter(({ state }) => !isWorktopFixture(state)), ceiling = scene.studio ? roomHeight(scene.studio) : Infinity;
    const free = hung.map(({ y, state }) => Math.min(hungAt(studioCtx, state, y + by), Math.max(y, ceiling - state.h)) - y);
    const shift = by > 0 ? Math.max(0, Math.min(by, ...free)) : Math.min(0, Math.max(by, ...free));
    for (const piece of above) piece.y = tenth(piece.y + (hung.includes(piece) ? shift : by));
  }
  return { heightSteps, fitHeight };
}
