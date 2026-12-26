import { unitAxes } from '../../../basics/domain/geometry/turned';
import type { EditorCabinet, EditorScene } from '../../../editing/application/projects/editor-scene';
import { sceneKey } from '../../../editing/application/projects/scene-key';
import { createCabinetGeometry } from '../../domain/geometry/cabinet-geometry.js';
import { createWardrobeGeometry } from '../../../furniture/domain/geometry/wardrobe-geometry';
import { furnitureModule } from '../../../furniture/domain/furniture';
import { standsInRuns } from '../../../design/domain/furniture/furniture-traits';
import { installationKind, isFixture, kitchenUnit } from '../../../design/domain/kitchen/kitchen-units';
import { MAX_ARRAY_COPIES, kitchenAlong, runOf } from '../../../furniture/domain/kitchen/kitchen-runs';
import { fitRun, type RunFitPiece } from '../../domain/kitchen/run-fit';
import { rememberEndPanels } from '../../domain/kitchen/end-panels';
import { sidePanelClearance } from '../../domain/kitchen/panel-clearance';
import { studioObstacles } from '../../domain/pieces/room-things';
import { comesInSets } from '../../../furniture/domain/wardrobe/fitting-sets';
import { hasTrait } from '../../../design/domain/wardrobe/fittings';
import { createSceneCommands } from './scene-commands';
import { createAlignTargets } from './align-commands';
import { createOpeningRoom } from './opening-room';
import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';

/**
 * Fit to wall: the kitchen the selected unit stands in, made as long as the wall has room for. The run is one item:
 * the cabinets share the length among themselves (run-fit.ts) and nothing is asked of the person. Worked out on a copy
 * of the scene, so a fit that cannot be built never shows; the editor puts the copy in as one undo step.
 */

const onFloor = (piece: EditorCabinet) => Math.abs(piece.y || 0) < .5;
const along = (piece: { x: number; z: number }, angle: number) => { const { u } = unitAxes(angle); return piece.x * u.x + piece.z * u.z; };

/** A kitchen made as long as its wall has room for, under the studio's items. */
export function createRunFit({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createRunFit');
  const { measureAround } = createAlignTargets({ studioCtx }), { beforeOpening, roomBeforeOpening } = createOpeningRoom({ studioCtx });

  /** The floor row the selected unit belongs to, left to right: its own run, or under a wall cabinet the nearest one. */
  function rowOf(scene: EditorScene, piece: EditorCabinet): EditorCabinet[] {
    const kitchen = kitchenAlong(scene.wardrobes, piece) as EditorCabinet[];
    const floor = kitchen.filter(unit => onFloor(unit) && !isFixture(unit.state));
    const at = along(piece, piece.angle);
    const nearest = [...floor].sort((a, b) => Math.abs(along(a, piece.angle) - at) - Math.abs(along(b, piece.angle) - at))[0];
    return nearest ? runOf(studioCtx, scene.wardrobes, nearest) as EditorCabinet[] : [];
  }

  /** The free room between an end of the row and the wall there, or the door or window before it, in whole millimetres
   * rounded down: never into the wall. `above`: what hangs over that end and has to stop with it. 0 where the row touches
   * the wall, or ends at an opening, other furniture or open floor. */
  function wallGap(scene: EditorScene, end: EditorCabinet, side: 'left' | 'right', above: readonly EditorCabinet[] = []): number {
    const gap = measureAround(scene, end, [side]).gaps.find(g => g.side === side && g.target === 'wall');
    if (!gap) return 0;
    const exact = Math.hypot(gap.to.x - gap.from.x, gap.to.z - gap.from.z);
    return [end, ...above].reduce((room, unit) => roomBeforeOpening(scene, unit, side, room), Math.floor(exact * 10 + 1e-6) / 10);
  }

  /** The room a kitchen leaves to the walls at the ends of its floor row, for the selected unit's kitchen; null where the
   * selected piece is not a kitchen unit or its row reaches the walls. Read only: this is what offers Fit to wall. */
  function runGap(scene: EditorScene): RunGap | null {
    const piece = scene.wardrobes.find(w => w.id === scene.activeWardrobe);
    if (!piece || !standsInRuns(piece.state)) return null;
    const row = rowOf(scene, piece);
    if (!row.length) return null;
    const left = wallGap(scene, row[0]!, 'left'), right = wallGap(scene, row[row.length - 1]!, 'right');
    return left + right < .1 ? null : { left, right, pieces: kitchenAlong(scene.wardrobes, piece).length };
  }
  /** The room the selected unit's kitchen leaves to its walls where Fit to wall would fit it, with a key of the kitchen as
   * it stands; null where it reaches the walls or cannot be fitted. Whether it can is worked out once for a kitchen until
   * the scene changes, so this can be asked on every redraw: nothing is offered that would be refused. */
  function fittableGap(scene: EditorScene): (RunGap & { readonly key: string }) | null {
    const gap = runGap(scene);
    if (!gap) return null;
    // What stands where: a suggestion put away stays away until a piece moves or changes its width.
    const key = [gap.left, gap.right, ...scene.wardrobes.map(piece => [piece.id, piece.state.w, Math.round(piece.x * 10), Math.round(piece.z * 10), piece.angle].join('/'))].join(':');
    // Whichever of its units is chosen, it is one kitchen: it goes by the first of its row.
    const chosen = scene.wardrobes.find(w => w.id === scene.activeWardrobe)!, now = sceneKey({ ...scene, activeWardrobe: rowOf(scene, chosen)[0]!.id });
    let known = fittable.get(scene);
    if (known?.key !== now) fittable.set(scene, known = { key: now, can: fitRunToWall(scene).ok });
    return known.can ? { ...gap, key } : null;
  }

  /** How long the kitchen of the scene's active unit is along its wall, and, where it stops short of a wall, the room that
   * wall has for it. Null: the active piece is not a kitchen unit. */
  function runLength(scene: EditorScene): { readonly length: number; readonly wall?: number } | null {
    const piece = scene.wardrobes.find(w => w.id === scene.activeWardrobe);
    if (!piece || !standsInRuns(piece.state)) return null;
    const row = rowOf(scene, piece);
    if (!row.length) return null;
    const first = row[0]!, last = row[row.length - 1]!;
    // The panels that close the run's ends are part of its length.
    const length = Math.round((side(last, 1) - side(first, -1) + sidePanelClearance(studioCtx, first, undefined, -1) + sidePanelClearance(studioCtx, last, undefined, 1)) * 10) / 10;
    const free = wallGap(scene, first, 'left') + wallGap(scene, last, 'right');
    return free < .1 ? { length } : { length, wall: Math.round((length + free) * 10) / 10 };
  }

  /** The kitchen along the selected unit's wall, read for a fit: its floor row, what stands over it, and which keep their width. */
  function kitchenOf(scene: EditorScene, piece: EditorCabinet) {
    const row = rowOf(scene, piece), kitchen = kitchenAlong(scene.wardrobes, piece) as EditorCabinet[];
    const start = side(row[0]!, -1), end = side(row[row.length - 1]!, 1);
    // What stands over the row follows it; a wall cabinet beyond its ends is another kitchen's.
    const over = kitchen.filter(unit => !row.includes(unit) && side(unit, 1) > start + .5 && side(unit, -1) < end - .5);
    // A cabinet with a sink or a hob over it keeps its width, as the cut-out in the worktop does.
    const fixtures = over.filter(unit => ['sink', 'hob'].includes(kitchenUnit(unit.state.unit).fixture ?? ''));
    const underFixture = (unit: EditorCabinet) => fixtures.some(f => side(f, 1) > side(unit, -1) + .5 && side(f, -1) < side(unit, 1) - .5);
    const fixed = (unit: EditorCabinet) => madeToWidth(unit) || isFixture(unit.state) && fixtures.includes(unit) || !!installationKind(unit.state)
      || (row.includes(unit) && underFixture(unit));
    // The wall row reaches an end where a wall cabinet's side stands over the row's.
    const above = (sign: -1 | 1) => over.filter(unit => !isFixture(unit.state) && Math.abs(side(unit, sign) - (sign < 0 ? start : end)) < 1);
    return { row, over, fixed, above, start, end };
  }

  /**
   * Whole cabinets first: while an end of the row has room for one more of the cabinet nearest it that may change width,
   * one is added there, as the run's + adds it; a wall cabinet goes over it where the wall row reaches that end too.
   * Returns the wall cabinets added, each with the floor cabinet it stands over, and how many pieces were added.
   */
  function addCabinets(scene: EditorScene, commands: ReturnType<typeof createSceneCommands>, piece: EditorCabinet, together: boolean) {
    const pairs: [EditorCabinet, EditorCabinet][] = [];
    let added = 0;
    for (const sign of [-1, 1] as const) {
      for (let n = 0; n < MAX_ARRAY_COPIES; n++) {
        const { row, fixed, above: over } = kitchenOf(scene, piece), wall = over(sign), way = sign < 0 ? 'left' : 'right';
        const last = sign < 0 ? row[0]! : row[row.length - 1]!, room = wallGap(scene, last, way, together ? wall : []);
        const nearest = (list: readonly EditorCabinet[]) => [...list].filter(unit => !fixed(unit) && !isFixture(unit.state))
          .sort((a, b) => Math.abs(side(a, sign) - side(last, sign)) - Math.abs(side(b, sign) - side(last, sign)))[0];
        const from = nearest(row.filter(unit => unit.state.h <= last.state.h + .5 || unit === last));
        if (!from || from.state.w > room + .05) break;
        const copy = (source: EditorCabinet) => {
          // The run's end panel goes with its end: taken off the cabinet that was last, put on the one that now is.
          const run = runOf(studioCtx, scene.wardrobes, source) as EditorCabinet[], old = sign < 0 ? run[0]! : run[run.length - 1]!;
          const key = sign < 0 ? 'leftPanelThickness' : 'rightPanelThickness', closed = old.state.endPanelSides?.includes(sign) ?? false, thick = old.state[key];
          if (closed) old.state.endPanelSides = old.state.endPanelSides!.filter(s => s !== sign);
          delete old.state[key];
          scene.activeWardrobe = source.id;
          const made = commands.arrayKitchenUnit(1, sign, false) ? scene.wardrobes[scene.wardrobes.length - 1]! : null, end = made ?? old;
          if (closed) end.state.endPanelSides = [...(end.state.endPanelSides ?? []), sign];
          if (thick !== undefined) end.state[key] = thick;
          if (made && old.state.endPanelThickness !== undefined) made.state.endPanelThickness = old.state.endPanelThickness;
          return made;
        };
        // One goes over it where the wall row reaches this end and no window is there.
        const above = nearest(wall.filter(unit => roomBeforeOpening(scene, unit, way, from.state.w) > from.state.w - .05));
        const floor = copy(from);
        if (!floor) break;
        added++;
        const upper = above ? copy(above) : null;
        if (upper) { added++; pairs.push([upper, floor]); }
      }
    }
    scene.activeWardrobe = piece.id;
    return { pairs, added };
  }

  /** The scene with the selected unit's kitchen fitted to its wall, or why it cannot be. */
  function fitRunToWall(source: EditorScene): FittedRun {
    if (!runGap(source)) return { ok: false, message: 'This kitchen already reaches the wall.' };
    // The floor row runs on under a window; where the wall cabinets cannot stop before it, the whole kitchen does.
    const fit = fitTo(source, false), stopped = fit.ok || !source.studio?.openings.length ? fit : fitTo(source, true);
    return stopped.ok ? stopped : fit;
  }
  function fitTo(source: EditorScene, together: boolean): FittedRun {
    const scene = structuredClone(source);
    const piece = scene.wardrobes.find(w => w.id === scene.activeWardrobe)!;
    const commands = createSceneCommands(() => scene, { studioCtx });
    const { pairs, added } = addCabinets(scene, commands, piece, together);
    const { row, above } = kitchenOf(scene, piece), over = (sign: -1 | 1) => together ? above(sign) : [];
    return share(scene, commands, piece, pairs, added, wallGap(scene, row[0]!, 'left', over(-1)), wallGap(scene, row[row.length - 1]!, 'right', over(1)));
  }

  /**
   * The scene with the selected unit's kitchen made `length` cm long (its end panels counted, as its name line counts
   * them): its cabinets share the change, none is added or taken out. It grows towards the wall it has room to, its right
   * end first, and gives back at its right end; a length past its wall is refused with the room there is.
   */
  function fitRunToLength(source: EditorScene, length: number): FittedRun {
    const now = runLength(source);
    if (!now) return { ok: false, message: 'Select a kitchen cabinet first.' };
    const change = Math.round((length - now.length) * 10) / 10;
    if (Math.abs(change) < .05) return { ok: false, message: 'The kitchen is already that long.' };
    const scene = structuredClone(source), piece = scene.wardrobes.find(w => w.id === scene.activeWardrobe)!;
    const { row } = kitchenOf(scene, piece);
    const roomLeft = wallGap(scene, row[0]!, 'left'), roomRight = wallGap(scene, row[row.length - 1]!, 'right');
    if (change > roomLeft + roomRight + .05) return { ok: false, message: 'The wall has room for ' + (now.wall ?? now.length) + ' cm.' };
    const right = change < 0 ? change : Math.min(change, roomRight);
    return share(scene, createSceneCommands(() => scene, { studioCtx }), piece, [], 0, Math.round((change - right) * 10) / 10, right);
  }

  /** The kitchen's floor row made `left` and `right` cm longer at its ends, its cabinets sharing the change (fitRun). */
  function share(scene: EditorScene, commands: ReturnType<typeof createSceneCommands>, piece: EditorCabinet, pairs: readonly [EditorCabinet, EditorCabinet][],
    added: number, left: number, right: number): FittedRun {
    const angle = piece.angle, { row, over, fixed } = kitchenOf(scene, piece);
    // What stands before a door or a window already is the person's; a sink under a window is meant so.
    const free = [...row, ...over].filter(unit => !isFixture(unit.state) && !beforeOpening(scene, unit));
    const described = [...row, ...over].map((unit): RunFitPiece => {
      const { w } = furnitureModule(unit.state).sizes(studioCtx, unit.state), least = createWardrobeGeometry(studioCtx, () => unit.state).minTotal();
      // A wall cabinet added over an added cabinet is made as wide as it.
      const under = pairs.find(pair => pair[0] === unit)?.[1] ?? unit;
      return { id: unit.id, from: side(under, -1), to: side(under, 1), range: [Math.max(w[0]!, least), Math.max(w[1]!, w[0]!, least)], fixed: fixed(unit), row: row.includes(unit) };
    });
    const fitted = fitRun(described, left, right);
    // The run's own limits, with the end panels its length is told with.
    const panels = sidePanelClearance(studioCtx, row[0]!, undefined, -1) + sidePanelClearance(studioCtx, row[row.length - 1]!, undefined, 1), tenth = (v: number) => Math.round((v + panels) * 10) / 10;
    if (fitted.ok === false) return { ok: false, message: 'These cabinets can make a kitchen from ' + tenth(fitted.least) + ' to ' + tenth(fitted.most) + ' cm long.' };
    // Each unit is sized with the rest of its kitchen out of the way: half way through, old and new places overlap.
    const all = scene.wardrobes, others = all.filter(unit => !row.includes(unit) && !over.includes(unit)), { u } = unitAxes(angle);
    for (const target of fitted.pieces) {
      const unit = all.find(w => w.id === target.id)!, width = Math.round((target.to - target.from) * 10) / 10;
      const shift = (target.from + target.to) / 2 - along(unit, angle), pose = { x: unit.x + u.x * shift, z: unit.z + u.z * shift };
      Object.assign(unit, pose);
      if (Math.abs(width - unit.state.w) < .04) continue;
      scene.wardrobes = [...others, unit];
      scene.activeWardrobe = unit.id;
      const sized = commands.setCabinetSize('w', width, false, unit) && Math.abs(unit.state.w - width) < .04;
      scene.wardrobes = all;
      if (!sized) return { ok: false, message: unit.name + ' cannot be ' + width + ' cm wide.' };
      Object.assign(unit, pose);
    }
    scene.activeWardrobe = piece.id;
    const collision = createCabinetGeometry(studioCtx, () => scene.wardrobes, () => studioObstacles(studioCtx, scene.studio));
    const blocked = [...row, ...over].find(unit => collision.cabinetCollides(unit));
    if (blocked) return { ok: false, message: 'There is no room for ' + blocked.name + ' once the kitchen is fitted.' };
    const across = free.find(unit => beforeOpening(scene, unit));
    if (across) return { ok: false, message: across.name + ' would stand in front of a door or a window once the kitchen is fitted.' };
    rememberEndPanels(studioCtx, scene.wardrobes);
    return { ok: true, scene, resized: fitted.resized, added };
  }
  return { runGap, fittableGap, runLength, fitRunToWall, fitRunToLength };
}

export interface RunGap { readonly left: number; readonly right: number; /** Every unit of the kitchen along this wall. */ readonly pieces: number }

const fittable = new WeakMap<EditorScene, { key: string; can: boolean }>();

export type FittedRun =
  | { readonly ok: true; readonly scene: EditorScene; /** Cabinets that took another width. */ readonly resized: number; /** Cabinets added. */ readonly added: number }
  | { readonly ok: false; readonly message: string };

/** What a cabinet holds is made for its width: an appliance, or a set made in fixed widths (waste bins). */
const madeToWidth = (piece: EditorCabinet) => piece.state.secs.some(items => items.some(item => hasTrait(item.k, 'appliance') || comesInSets(item.k)));
const side = (unit: EditorCabinet, sign: -1 | 1) => along(unit, unit.angle) + sign * unit.state.w / 2;
