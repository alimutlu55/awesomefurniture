import type { CatalogPort } from '../../domain/catalog/catalog-port';
import type { EditorCabinet, EditorScene } from '../projects/editor-scene';
import { createCabinetGeometry } from '../../domain/geometry/cabinet-geometry.js';
import { createWardrobeGeometry } from '../../domain/geometry/wardrobe-geometry';
import { furnitureModule, standsInRuns } from '../../domain/furniture/furniture';
import { installationKind, isFixture, kitchenUnit } from '../../domain/kitchen/kitchen-units';
import { MAX_ARRAY_COPIES, kitchenAlong, runOf, unitAxes } from '../../domain/kitchen/kitchen-runs';
import { fitRun, type RunFitPiece } from '../../domain/kitchen/run-fit';
import { rememberEndPanels } from '../../domain/kitchen/end-panels';
import { studioObstacles } from '../../domain/studio/studio-obstacles';
import { hasTrait } from '../../domain/wardrobe/fittings';
import { createSceneCommands } from './scene-commands';
import { measureAround } from './align-commands';

/**
 * Fit to wall: the kitchen the selected unit stands in, made as long as the wall has room for. The run is one item:
 * the cabinets share the length among themselves (run-fit.ts) and nothing is asked of the person. Worked out on a copy
 * of the scene, so a fit that cannot be built never shows; the editor puts the copy in as one undo step.
 */

const onFloor = (piece: EditorCabinet) => Math.abs(piece.y || 0) < .5;
const along = (piece: { x: number; z: number }, angle: number) => { const { u } = unitAxes(angle); return piece.x * u.x + piece.z * u.z; };

/** The floor row the selected unit belongs to, left to right: its own run, or under a wall cabinet the nearest one. */
function rowOf(scene: EditorScene, piece: EditorCabinet): EditorCabinet[] {
  const kitchen = kitchenAlong(scene.wardrobes, piece) as EditorCabinet[];
  const floor = kitchen.filter(unit => onFloor(unit) && !isFixture(unit.state));
  const at = along(piece, piece.angle);
  const nearest = [...floor].sort((a, b) => Math.abs(along(a, piece.angle) - at) - Math.abs(along(b, piece.angle) - at))[0];
  return nearest ? runOf(scene.wardrobes, nearest) as EditorCabinet[] : [];
}

/** The free room between an end of the row and the wall there, in whole millimetres rounded down: never into the wall.
 * 0 where the row touches the wall, or ends at other furniture or open floor. */
function wallGap(scene: EditorScene, end: EditorCabinet, side: 'left' | 'right'): number {
  const gap = measureAround(scene, end, [side]).gaps.find(g => g.side === side && g.target === 'wall');
  if (!gap) return 0;
  const exact = Math.hypot(gap.to.x - gap.from.x, gap.to.z - gap.from.z);
  return Math.floor(exact * 10 + 1e-6) / 10;
}

export interface RunGap { readonly left: number; readonly right: number; /** Every unit of the kitchen along this wall. */ readonly pieces: number }

/** The room a kitchen leaves to the walls at the ends of its floor row, for the selected unit's kitchen; null where the
 * selected piece is not a kitchen unit or its row reaches the walls. Read only: this is what offers Fit to wall. */
export function runGap(scene: EditorScene): RunGap | null {
  const piece = scene.wardrobes.find(w => w.id === scene.activeWardrobe);
  if (!piece || !standsInRuns(piece.state)) return null;
  const row = rowOf(scene, piece);
  if (!row.length) return null;
  const left = wallGap(scene, row[0]!, 'left'), right = wallGap(scene, row[row.length - 1]!, 'right');
  return left + right < .1 ? null : { left, right, pieces: kitchenAlong(scene.wardrobes, piece).length };
}

export type FittedRun =
  | { readonly ok: true; readonly scene: EditorScene; /** Cabinets that took another width. */ readonly resized: number; /** Cabinets added. */ readonly added: number }
  | { readonly ok: false; readonly message: string };

const holdsAppliance = (piece: EditorCabinet) => piece.state.secs.some(items => items.some(item => hasTrait(item.k, 'appliance')));
const side = (unit: EditorCabinet, sign: -1 | 1) => along(unit, unit.angle) + sign * unit.state.w / 2;

/** The kitchen along the selected unit's wall, read for a fit: its floor row, what stands over it, and which keep their width. */
function kitchenOf(scene: EditorScene, piece: EditorCabinet) {
  const row = rowOf(scene, piece), kitchen = kitchenAlong(scene.wardrobes, piece) as EditorCabinet[];
  const start = side(row[0]!, -1), end = side(row[row.length - 1]!, 1);
  // What stands over the row follows it; a wall cabinet beyond its ends is another kitchen's.
  const over = kitchen.filter(unit => !row.includes(unit) && side(unit, 1) > start + .5 && side(unit, -1) < end - .5);
  // A cabinet with a sink or a hob over it keeps its width, as the cut-out in the worktop does.
  const fixtures = over.filter(unit => ['sink', 'hob'].includes(kitchenUnit(unit.state.unit).fixture ?? ''));
  const underFixture = (unit: EditorCabinet) => fixtures.some(f => side(f, 1) > side(unit, -1) + .5 && side(f, -1) < side(unit, 1) - .5);
  const fixed = (unit: EditorCabinet) => holdsAppliance(unit) || isFixture(unit.state) && fixtures.includes(unit) || !!installationKind(unit.state)
    || (row.includes(unit) && underFixture(unit));
  return { row, over, fixed, start, end };
}

/**
 * Whole cabinets first: while an end of the row has room for one more of the cabinet nearest it that may change width,
 * one is added there, as the run's + adds it; a wall cabinet goes over it where the wall row reaches that end too.
 * Returns the wall cabinets added, each with the floor cabinet it stands over, and how many pieces were added.
 */
function addCabinets(scene: EditorScene, commands: ReturnType<typeof createSceneCommands>, piece: EditorCabinet) {
  const pairs: [EditorCabinet, EditorCabinet][] = [];
  let added = 0;
  for (const sign of [-1, 1] as const) {
    for (let n = 0; n < MAX_ARRAY_COPIES; n++) {
      const { row, over, fixed, start, end } = kitchenOf(scene, piece);
      const last = sign < 0 ? row[0]! : row[row.length - 1]!, room = wallGap(scene, last, sign < 0 ? 'left' : 'right');
      const nearest = (list: readonly EditorCabinet[]) => [...list].filter(unit => !fixed(unit) && !isFixture(unit.state))
        .sort((a, b) => Math.abs(side(a, sign) - side(last, sign)) - Math.abs(side(b, sign) - side(last, sign)))[0];
      const from = nearest(row.filter(unit => unit.state.h <= last.state.h + .5 || unit === last));
      if (!from || from.state.w > room + .05) break;
      const copy = (source: EditorCabinet) => {
        // The run's end panel goes with its end: taken off the cabinet that was last, put on the one that now is.
        const run = runOf(scene.wardrobes, source) as EditorCabinet[], old = sign < 0 ? run[0]! : run[run.length - 1]!;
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
      // The wall row reaches this end where a wall cabinet's side stands over the row's.
      const wall = over.filter(unit => !isFixture(unit.state) && Math.abs(side(unit, sign) - (sign < 0 ? start : end)) < 1), above = nearest(wall);
      const floor = copy(from);
      if (!floor) break;
      added++;
      const upper = above && wall.length ? copy(above) : null;
      if (upper) { added++; pairs.push([upper, floor]); }
    }
  }
  scene.activeWardrobe = piece.id;
  return { pairs, added };
}

/** The scene with the selected unit's kitchen fitted to its wall, or why it cannot be. */
export function fitRunToWall(source: EditorScene, catalog: CatalogPort): FittedRun {
  const gap = runGap(source);
  if (!gap) return { ok: false, message: 'This kitchen already reaches the wall.' };
  const scene = structuredClone(source);
  const piece = scene.wardrobes.find(w => w.id === scene.activeWardrobe)!, angle = piece.angle;
  const commands = createSceneCommands(() => scene, { catalog });
  const { pairs, added } = addCabinets(scene, commands, piece);
  const { row, over, fixed } = kitchenOf(scene, piece);
  const left = wallGap(scene, row[0]!, 'left'), right = wallGap(scene, row[row.length - 1]!, 'right');
  const described = [...row, ...over].map((unit): RunFitPiece => {
    const { w } = furnitureModule(unit.state).sizes(unit.state), least = createWardrobeGeometry(() => unit.state).minTotal();
    // A wall cabinet added over an added cabinet is made as wide as it.
    const under = pairs.find(pair => pair[0] === unit)?.[1] ?? unit;
    return { id: unit.id, from: side(under, -1), to: side(under, 1), range: [Math.max(w[0]!, least), Math.max(w[1]!, w[0]!, least)], fixed: fixed(unit), row: row.includes(unit) };
  });
  const fitted = fitRun(described, left, right);
  if (!fitted.ok) return { ok: false, message: 'These cabinets cannot share that length: at their widest the kitchen is ' + Math.round(fitted.most * 10) / 10 + ' cm long.' };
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
  const collision = createCabinetGeometry(() => scene.wardrobes, () => studioObstacles(scene.studio));
  const blocked = [...row, ...over].find(unit => collision.cabinetCollides(unit));
  if (blocked) return { ok: false, message: 'There is no room for ' + blocked.name + ' once the kitchen is fitted.' };
  rememberEndPanels(scene.wardrobes);
  return { ok: true, scene, resized: fitted.resized, added };
}
