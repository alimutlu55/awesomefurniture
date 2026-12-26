import { unitAxes } from '../../../basics/domain/geometry/turned';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { furnitureModule } from '../../../furniture/domain/furniture';
import { createCabinetGeometry } from '../../domain/geometry/cabinet-geometry.js';
import type { CabinetPreset } from '../../../furniture/domain/kitchen/kitchen-unit-types';
import { startingKitchenPreset } from '../../../furniture/domain/kitchen/kitchen-collections';
import { installationKind, isWorktopFixture, kitchenUnit } from '../../../design/domain/kitchen/kitchen-units';
import { runOf, type Pose } from '../../../furniture/domain/kitchen/kitchen-runs';
import { leastBoard, turnOn, unitUnder, worktopsOf } from '../../domain/kitchen/on-worktop';
import { newPlaces, placedAt, placeFor, putAt, WIDTH_STEP } from '../../domain/kitchen/worktop-places';
import { worktopOverhangOf } from '../../../furniture/domain/kitchen/worktop-values';
import { pieceOf, roomOf } from '../../domain/pieces/pieces';
import { studioObstacles } from '../../domain/pieces/room-things';
import type { EditorCabinet, EditorScene } from '../../../editing/application/projects/editor-scene';
import type { RoomUnder } from '../projects/room-under';

/**
 * A sink or hob put on a worktop (layout/domain/kitchen/on-worktop.ts says where one stands, worktop-places.ts where a new one is
 * best): a new one or a copy, and one an old project left off its worktop. It goes where the cabinet under it has room for
 * it (`roomUnder`). Where no worktop has room for it, a plain base cabinet comes with it, in the same undo step, and what is said
 * names it. It never stands in the air.
 */
interface WorktopCommandOptions {
  readonly studioCtx: StudioContext;
  readonly checkpoint: () => void;
  readonly report: (message: string) => void;
  /** Puts new pieces into the design as one undo step, the last one selected. */
  readonly add: (...cabinets: EditorCabinet[]) => EditorCabinet;
  /** A new unit from a preset, as Add makes it, not yet in the design. */
  readonly fresh: (preset: CabinetPreset, id: number) => EditorCabinet;
  readonly placeNear: (anchor: EditorCabinet, cabinet: EditorCabinet) => EditorCabinet | null;
  readonly placeAlone: (cabinet: EditorCabinet) => EditorCabinet | null;
  /** Not given: worktop all round is all a place is asked for, and a new one keeps its width. */
  readonly roomUnder: RoomUnder | undefined;
  /** The kitchen cabinets the business offers. */
  readonly presets: () => readonly CabinetPreset[];
}


export function createWorktopCommands(getScene: () => EditorScene, { studioCtx, checkpoint, report, add, fresh, placeNear, placeAlone, roomUnder, presets }: WorktopCommandOptions) {
  /** Whether a piece clears the room and every other piece, `except` those named. */
  const clear = (piece: EditorCabinet, except: readonly number[] = [], units: readonly EditorCabinet[] = getScene().wardrobes) =>
    !createCabinetGeometry(studioCtx, () => units.filter(unit => !except.includes(unit.id)), () => studioObstacles(studioCtx, getScene().studio)).cabinetCollides(piece);
  const noun = (fixture: EditorCabinet) => kitchenUnit(fixture.state.unit).name.toLowerCase();

  /** The run a piece is in: beside a sink or hob, the run of the cabinet under it. */
  function runUnder(tops: ReturnType<typeof worktopsOf>, units: readonly EditorCabinet[], near: EditorCabinet | null) {
    const beside = near && isWorktopFixture(near.state) ? unitUnder(tops, units, near) : near;
    return new Set(beside ? runOf(studioCtx, units, beside).map(unit => unit.id) : []);
  }

  /** The best place for a new one: on the worktops of the run it is added to, else on the nearest other one with room.
   * `anyWidth`: it is made narrower over a cabinet that does not hold it. */
  function bestPlace(fixture: EditorCabinet, units: EditorCabinet[], near: EditorCabinet | null, anyWidth = false): EditorCabinet | null {
    const room = roomUnder?.({ ...getScene(), wardrobes: units });
    const tops = worktopsOf(studioCtx, units), run = runUnder(tops, units, near);
    const mine = tops.filter(top => top.units.some(id => run.has(id)));
    const away = (top: Pose) => near ? Math.hypot(top.x - near.x, top.z - near.z) : 0;
    const rest = tops.filter(top => !mine.includes(top)).sort((a, b) => away(a) - away(b)).map(top => [top]);
    for (const tier of mine.length ? [mine, ...rest] : rest) {
      const place = newPlaces(studioCtx, tier, fixture, units, { near: near ?? undefined, anyWidth: anyWidth && !!room })
        .find(at => { const put = placedAt(fixture, at); return clear(put, [], units) && (room?.(put) ?? true); });
      if (place) return placedAt(fixture, place);
    }
    return null;
  }

  /** A plain cabinet to go under it, wide and deep enough for it with board all round; why there can be none. In a run
   * (`beside`) it carries on that run's height, depth, plinth, worktop and finishes, so they share one worktop. */
  function cabinetFor(fixture: EditorCabinet, id: number, beside: EditorCabinet | null): EditorCabinet | string {
    const plain = presets().filter(preset => { const unit = kitchenUnit(preset.unit); return unit.worktop && !unit.installation && !preset.parts.length; });
    const start = startingKitchenPreset(studioCtx), preset = plain.find(one => one.key === start) ?? plain[0];
    if (!preset) return `There is no worktop with room for the ${noun(fixture)}, and no base cabinet is offered here to put under it.`;
    const cabinet = fresh(preset, id), state = cabinet.state, land = 2 * leastBoard();
    if (beside) {
      const { h, d, fin, materials, plinthHeight, plinthSetback, frontThickness, worktopThickness, construction } = beside.state;
      const own = Object.entries({ plinthHeight, plinthSetback, frontThickness, worktopThickness }).filter(([, value]) => value !== undefined);
      Object.assign(state, structuredClone({ h, d, fin, materials }), Object.fromEntries(own));
      if (construction?.worktopOverhangMm !== undefined) state.construction = { ...(state.construction ?? { joints: construction.joints, back: construction.back }), worktopOverhangMm: construction.worktopOverhangMm };
    }
    const { w, d } = furnitureModule(state).sizes(studioCtx, state);
    const width = Math.max(state.w, Math.ceil((fixture.state.w + land) / WIDTH_STEP) * WIDTH_STEP), depth = Math.max(state.d, fixture.state.d + land - worktopOverhangOf(state));
    if (width > w[1]! + .01 || depth > d[1]! + .01) return `No base cabinet is large enough to hold the ${noun(fixture)}.`;
    Object.assign(state, { w: width, d: depth });
    return cabinet;
  }

  /** A new cabinet with the sink or hob on it: at the end of a run (the one it is added to first), else on its own where
   * the room has a place for it. */
  function withCabinet(fixture: EditorCabinet, near: EditorCabinet | null, first?: (cabinet: EditorCabinet) => Pose[]): readonly [EditorCabinet, EditorCabinet] | string {
    const { wardrobes: units, studio, nextWardrobeId } = getScene(), others = units.filter(unit => unit.id !== fixture.id), id = Math.max(nextWardrobeId, fixture.id + 1);
    const on = (cabinet: EditorCabinet | null): readonly [EditorCabinet, EditorCabinet] | null => {
      const put = cabinet && clear(cabinet, [fixture.id]) && bestPlace(fixture, [...others, cabinet], cabinet);
      return put ? [cabinet, put] : null;
    };
    const tops = worktopsOf(studioCtx, others), alone = cabinetFor(fixture, id, null);
    if (typeof alone === 'string') return alone;
    for (const pose of first?.(alone) ?? []) { const stands = on({ ...alone, ...pose }); if (stands) return stands; }
    const ends = tops.flatMap(top => others.filter(unit => top.units[0] === unit.id && !installationKind(unit.state)));
    const away = (unit: EditorCabinet) => near ? Math.hypot(unit.x - near.x, unit.z - near.z) : 0;
    const run = runUnder(tops, others, near);
    for (const unit of ends.sort((a, b) => Number(run.has(b.id)) - Number(run.has(a.id)) || away(a) - away(b))) {
      const cabinet = cabinetFor(fixture, id, unit), stands = typeof cabinet === 'string' ? null : on(placeNear(unit, cabinet));
      if (stands) return stands;
    }
    const middle = on(placeAlone(structuredClone(alone)));
    if (middle) return middle;
    const wall = pieceOf(studioCtx, alone).place(roomOf(studioCtx, studio, others));
    const stood = wall && Math.abs(wall.size.width - alone.state.w) < .01 && Math.abs(wall.size.depth - alone.state.d) < .01 ? on({ ...alone, x: wall.x, y: wall.y ?? 0, z: wall.z, angle: wall.angle }) : null;
    return stood ?? `There is no worktop with room for the ${noun(fixture)}, and no room for a base cabinet to put under it.`;
  }
  const brought = (fixture: EditorCabinet, cabinet: EditorCabinet, hadWorktop: boolean) =>
    `${hadWorktop ? `No worktop here has room for the ${noun(fixture)}` : `The ${noun(fixture)} needs a worktop`}: a ${cabinet.state.w} cm base cabinet was added under it.`;

  return {
    /** Adds a new sink or hob, or a copy of one: on a worktop, else with the cabinet it needs; null, and why, where neither
     * can be. `anyWidth`: nobody said how wide it is, so it may be as wide as the cabinet it goes over holds. */
    addOnWorktop(fixture: EditorCabinet, near: EditorCabinet | null, anyWidth = false): EditorCabinet | null {
      const units = getScene().wardrobes, placed = bestPlace(fixture, units, near, anyWidth), hadWorktop = worktopsOf(studioCtx, units).length > 0;
      if (placed) return add(placed);
      const both = withCabinet(fixture, near);
      if (typeof both === 'string') { report(both); return null; }
      const added = add(...both);
      report(brought(added, both[0], hadWorktop));
      return added;
    },
    /** One that stands off its worktop, or where the cabinet under it has no room for it, put where it can be (Design check's fix). */
    moveOntoWorktop(id: number): boolean {
      const scene = getScene(), units = scene.wardrobes, fixture = units.find(unit => unit.id === id);
      if (!fixture) return false;
      const tops = worktopsOf(studioCtx, units), place = placeFor(studioCtx, tops, fixture, units, { turn: turnOn(tops, fixture) }, roomUnder?.(scene));
      if (!place) { report(`No worktop has room for the ${noun(fixture)}.`); return false; }
      checkpoint();
      putAt(fixture, place);
      return true;
    },
    /** One with no worktop to go to, given a cabinet of its own: right under it where one stands clear, else as a new one
     * is (Design check's fix). */
    putCabinetUnder(id: number): boolean {
      const scene = getScene(), fixture = scene.wardrobes.find(unit => unit.id === id);
      if (!fixture) return false;
      const under = ({ state }: EditorCabinet) => {
        const { v } = unitAxes(fixture.angle), overhang = worktopOverhangOf(state);
        // Its worktop's middle under the sink's, else its back in line with the sink's (it stood against a wall).
        return [-overhang / 2, (state.d - fixture.state.d) / 2].map(t => ({ x: fixture.x + v.x * t, y: 0, z: fixture.z + v.z * t, angle: fixture.angle }));
      };
      const both = withCabinet(fixture, null, under);
      if (typeof both === 'string') { report(both); return false; }
      const [cabinet, { x, y, z, angle }] = both, at = scene.wardrobes.indexOf(fixture);
      add(cabinet);
      Object.assign(fixture, { x, y, z, angle });
      // The cabinet comes before what stands on it, as in a kitchen built in order.
      scene.wardrobes.splice(at, 0, scene.wardrobes.pop()!);
      scene.activeWardrobe = id;
      return true;
    },
  };
}
