import { createWardrobeGeometry } from '../../../furniture/domain/geometry/wardrobe-geometry.js';
import { fitting, hasTrait } from '../../../design/domain/wardrobe/fittings';
import { setIn } from '../../../furniture/domain/wardrobe/fitting-sets';
import { NATURES } from '../../../design/domain/wardrobe/part-natures';
import { installationKind, type WorktopFixture, worktopFixture } from '../../../design/domain/kitchen/kitchen-units';
import { furnitureModule } from '../../../furniture/domain/furniture';
import type { KitchenSpan, Pose } from '../../../furniture/domain/kitchen/kitchen-runs';
import { type WorktopPlace, type WorktopUnit, footprintOn, leastBoard, nearestPlace, placeOnTop, turnOn, unitUnder, worktopStand } from './on-worktop';
import { widestSinkOver } from './worktop-cutouts';
import { BESIDE_HOB } from './worktop-room';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

/**
 * Where a sink or hob goes on the worktops there are (on-worktop.ts says where one can). A new one: over the middle of a
 * cabinet, a sink over one with free room under the worktop for its bowl and its trap, a hob over none that holds a sink,
 * a dishwasher or a fridge; the two apart, with worktop beside the hob. Preferences only, in this order: where a kitchen
 * has nothing better it takes the least bad place. One that cannot stay where it is: the nearest place. Whether the cabinet
 * under a place can be built with it there is asked of `RoomAt` (build/domain/fit/room-under.ts). Centimetres.
 */

/** Worktop between a sink and a hob: room to prepare food. To confirm with a workshop. */
const BETWEEN = 60;
/** Whether a place `gap` from a sink is as good for a hob as asked, or as one `now` from it. */
export const clearOfSink = (gap: number, now = Infinity) => gap >= Math.min(BETWEEN, now) - .01;
/** What a sink's bowl and its trap take under the worktop. To confirm with a workshop. */
const BOWL_ROOM = 25;

/** What is made to a width that fits, a sink or the cabinet brought under one, is a whole number of these wide. */
export const WIDTH_STEP = 5;

/** What each wants of its place: `apart`, the other it stands away from; `beside`, worktop on each side of it; `unsuited`,
 * a cabinet with something under the worktop that it should not stand over; `widest`, how wide it can be over the middle of a
 * cabinet, for one that is sold in any width. */
const WANTS: Readonly<Record<WorktopFixture, { readonly apart: WorktopFixture; readonly beside: number; unsuited(studioCtx: StudioContext, state: WorktopUnit['state']): boolean;
  readonly widest?: (studioCtx: StudioContext, state: WorktopUnit['state']) => number }>> = {
  sink: { apart: 'hob', beside: 0, widest: widestSinkOver, unsuited(studioCtx, state) {
    const geometry = createWardrobeGeometry(studioCtx, () => ({ ...state, sel: 0, item: -1, divider: -1, space: null }));
    return state.secs.slice(0, state.n).some((items, bay) => geometry.computeLayout(bay).some((at, i) => {
      const it = items[i]!, def = fitting(it.k)!, set = setIn(studioCtx, state, it, at.x1 - at.x0, it.h)?.set;
      // Bins on a frame stand no higher than their set, whatever their front closes: a low set leaves the bowl its room.
      const top = set ? at.y0 + set.heightMm / 10 : at.y1;
      // A room between shelves is free; a drawer, an oven, a washing machine is not. A sink's own fitting is what goes there.
      return NATURES[def.nature].made && def.nature !== 'room' && !hasTrait(def.key, 'worktop') && top > state.h - BOWL_ROOM;
    }));
  } },
  // A pan set down on each side of it; water and cold under it, not an oven or a drawer: what
  // washes (a sink, a dishwasher, a washing machine) and what keeps food cool.
  hob: { apart: 'sink', beside: BESIDE_HOB, unsuited: (_studioCtx, state) =>
    state.secs.slice(0, state.n).flat().some(item => hasTrait(item.k, 'appliance') && fitting(item.k)?.purpose !== 'appliance') },
};

/** Whether a cabinet suits a hob over it: nothing under it that washes or keeps cold. */
export const suitsHob = (studioCtx: StudioContext, state: WorktopUnit['state']) => !WANTS.hob.unsuited(studioCtx, state);

/** A place for one, and how wide it is there. */
interface SizedPlace extends WorktopPlace { readonly w: number }
export type SizedPose = Pose & { readonly w: number };
/** Whether the cabinet under a sink or hob can be built with it where it stands. */
export type RoomAt = (fixture: WorktopUnit) => boolean;

/** A sink or hob as it is at a place. */
export const placedAt = <T extends WorktopUnit>(fixture: T, { x, y, z, angle, w }: SizedPose): T => ({ ...fixture, x, y, z, angle, state: { ...fixture.state, w } });
/** Puts a sink or hob of a design at a place. */
export function putAt(fixture: WorktopUnit, { x, y, z, angle, w }: SizedPose): void {
  Object.assign(fixture, { x, y, z, angle });
  Object.assign(fixture.state, { w });
}

/** The cabinets of a worktop that something can stand over, each with the middle of it along the worktop. */
const cabinetsUnder = (top: KitchenSpan, units: readonly WorktopUnit[]) => units.filter(unit => top.units.includes(unit.id) && !installationKind(unit.state))
  .map(unit => { const { s0, s1 } = footprintOn(top, unit); return { unit, middle: (s0 + s1) / 2 }; });

/** One as wide as it is, or as the cabinet it goes over the middle of holds it with board all round; as it is where it is
 * sold in one width, or would be narrower than one is made. */
function sizedOver<T extends WorktopUnit>(studioCtx: StudioContext, top: KitchenSpan, { unit, middle }: ReturnType<typeof cabinetsUnder>[number], fixture: T): T {
  const { widest } = WANTS[worktopFixture(fixture.state)!], asked = fixture.state.w, [least] = furnitureModule(fixture.state).sizes(studioCtx, fixture.state).w;
  const most = widest ? Math.min(widest(studioCtx, unit.state), 2 * (Math.min(middle, top.length - middle) - leastBoard())) : asked;
  const w = Math.floor((most + .01) / WIDTH_STEP) * WIDTH_STEP;
  return most >= asked || w < least! ? fixture : { ...fixture, state: { ...fixture.state, w } };
}

/** `near`: what it is added beside (the selected unit), which breaks a tie. `anyWidth`: over a cabinet that does not hold it
 * as wide as it is, it is made narrower; not given, it keeps its width. */
interface NewPlaceOptions { readonly near?: { readonly x: number; readonly z: number } | undefined; readonly anyWidth?: boolean }

/** Every place over a cabinet of these worktops where a new one can stand, the best first. */
export function newPlaces(studioCtx: StudioContext, tops: readonly KitchenSpan[], fixture: WorktopUnit, units: readonly WorktopUnit[], { near, anyWidth = false }: NewPlaceOptions = {}): SizedPlace[] {
  const wants = WANTS[worktopFixture(fixture.state)!], others = units.filter(unit => unit.id !== fixture.id);
  const rated = tops.flatMap(top => {
    const cabinets = cabinetsUnder(top, units), bad = cabinets.filter(({ unit }) => wants.unsuited(studioCtx, unit.state));
    const standing = others.filter(unit => { const box = footprintOn(top, unit); return worktopFixture(unit.state) === wants.apart && box.s1 > 0 && box.s0 < top.length && box.t1 > 0 && box.t0 < top.depth; })
      .map(unit => footprintOn(top, unit));
    return cabinets.flatMap(over => {
      const { middle } = over, sized = anyWidth ? sizedOver(studioCtx, top, over, fixture) : fixture, { w } = sized.state;
      const place = placeOnTop(top, sized, 0, middle, undefined, others);
      if (!place) return [];
      const at = footprintOn(top, { ...sized, ...place });
      const spoilt = bad.reduce((sum, one) => { const under = footprintOn(top, one.unit); return sum + Math.max(0, Math.min(at.s1, under.s1) - Math.max(at.s0, under.s0)); }, 0);
      const between = standing.reduce((sum, one) => sum + Math.max(0, BETWEEN - Math.max(one.s0 - at.s1, at.s0 - one.s1)), 0);
      const beside = Math.max(0, wants.beside - at.s0) + Math.max(0, wants.beside - (top.length - at.s1));
      const off = Math.abs((at.s0 + at.s1) / 2 - middle), away = near ? Math.hypot(place.x - near.x, place.z - near.z) : 0;
      return [{ place: { ...place, w }, rate: [spoilt, between + beside, fixture.state.w - w, off, away] }];
    });
  });
  /** Better in the first thing they differ in by more than a millimetre. */
  const first = (a: readonly number[], b: readonly number[]) => { const k = a.findIndex((v, i) => Math.abs(v - b[i]!) > .1); return k < 0 ? 0 : a[k]! - b[k]!; };
  return rated.sort((a, b) => first(a.rate, b.rate)).map(r => r.place);
}

/** Over the middle of the cabinet it stands over, facing as it does; null where it stands over none, or something is in the way. */
export function overItsCabinet(tops: readonly KitchenSpan[], fixture: WorktopUnit, units: readonly WorktopUnit[]): SizedPlace | null {
  const { top } = worktopStand(tops, fixture), under = unitUnder(tops, units, fixture), one = top && cabinetsUnder(top, units).find(({ unit }) => unit.id === under?.id);
  const place = top && one && placeOnTop(top, fixture, turnOn(tops, fixture), one.middle, undefined, units);
  return place ? { ...place, w: fixture.state.w } : null;
}

/** Where one goes that cannot stay where it is aimed: the nearest place on a worktop (`facing` as nearestPlace takes it),
 * whatever stands under it. With `room` asked, the first that has it of: that place; over the middle of the cabinet it is
 * aimed over, then of the nearest that holds it as wide as it is, then of the nearest, narrower as each cabinet needs. */
export function placeFor(studioCtx: StudioContext, tops: readonly KitchenSpan[], fixture: WorktopUnit, units: readonly WorktopUnit[], facing: { readonly turn: number; readonly middle?: boolean }, room?: RoomAt): SizedPlace | null {
  const { w } = fixture.state, nearest = nearestPlace(tops, fixture, units, facing), sized = nearest && { ...nearest, w };
  if (!room || sized && room(placedAt(fixture, sized))) return sized;
  const straight = Math.abs(Math.sin(facing.turn * Math.PI / 180)) < .01;
  const over = tops.flatMap(top => cabinetsUnder(top, units).flatMap(one => {
    const fits = straight ? sizedOver(studioCtx, top, one, fixture) : fixture, place = placeOnTop(top, fits, facing.turn, one.middle, undefined, units);
    return place ? [{ place: { ...place, w: fits.state.w }, elsewhere: place.off > one.unit.state.w / 2 }] : [];
  }));
  return over.sort((a, b) => Number(a.elsewhere) - Number(b.elsewhere) || b.place.w - a.place.w || a.place.off - b.place.off)
    .find(({ place }) => room(placedAt(fixture, place)))?.place ?? null;
}
