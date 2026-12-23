import { createWardrobeGeometry } from '../../../furniture/domain/geometry/wardrobe-geometry.js';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { fitting, hasTrait } from '../../../design/domain/wardrobe/fittings';
import { setIn } from '../../../furniture/domain/wardrobe/fitting-sets';
import { NATURES } from '../../../design/domain/wardrobe/part-natures';
import { installationKind, kitchenUnit } from '../../../design/domain/kitchen/kitchen-units';
import type { KitchenSpan, UnitPose } from '../../../furniture/domain/kitchen/kitchen-runs';
import { type WorktopPlace, footprintOn, placeOnTop } from './on-worktop';
import { BESIDE_HOB } from './worktop-room';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

/**
 * Where a new sink or hob goes on the worktops there are (on-worktop.ts says where one can): over the middle of a
 * cabinet, a sink over one with free room under the worktop for its bowl and its trap, a hob over none that holds a sink,
 * a dishwasher or a fridge; the two apart, with worktop beside the hob. Preferences only, in this order: where a kitchen
 * has nothing better it takes the least bad place. Centimetres.
 */

/** Worktop between a sink and a hob: room to prepare food. To confirm with a workshop. */
const BETWEEN = 60;
/** Whether a place `gap` from a sink is as good for a hob as asked, or as one `now` from it. */
export const clearOfSink = (gap: number, now = Infinity) => gap >= Math.min(BETWEEN, now) - .01;
/** What a sink's bowl and its trap take under the worktop. To confirm with a workshop. */
const BOWL_ROOM = 25;

export type WorktopUnit = UnitPose & { readonly state: UnitPose['state'] & EditorDesign };
type OnWorktop = 'sink' | 'hob';

/** What each wants of its place: `apart`, the other it stands away from; `beside`, worktop on each side of it; `unsuited`,
 * a cabinet with something under the worktop that it should not stand over. */
const WANTS: Readonly<Record<OnWorktop, { readonly apart: OnWorktop; readonly beside: number; unsuited(studioCtx: StudioContext, state: WorktopUnit['state']): boolean }>> = {
  sink: { apart: 'hob', beside: 0, unsuited(studioCtx, state) {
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

/** Every place over a cabinet of these worktops where a new one can stand, the best first. `near`: what it is added beside
 * (the selected unit), which breaks a tie. */
export function newPlaces(studioCtx: StudioContext, tops: readonly KitchenSpan[], fixture: UnitPose, units: readonly WorktopUnit[], near?: { readonly x: number; readonly z: number }): WorktopPlace[] {
  const wants = WANTS[kitchenUnit(fixture.state.unit).fixture as OnWorktop];
  const others = units.filter(unit => unit.id !== fixture.id);
  const rated = tops.flatMap(top => {
    const cabinets = units.filter(unit => top.units.includes(unit.id)), bad = new Set(cabinets.filter(unit => !installationKind(unit.state) && wants.unsuited(studioCtx, unit.state)));
    const standing = others.filter(unit => { const box = footprintOn(top, unit); return kitchenUnit(unit.state.unit).fixture === wants.apart && box.s1 > 0 && box.s0 < top.length && box.t1 > 0 && box.t0 < top.depth; })
      .map(unit => footprintOn(top, unit));
    return cabinets.filter(unit => !installationKind(unit.state)).flatMap(unit => {
      const box = footprintOn(top, unit), middle = (box.s0 + box.s1) / 2, place = placeOnTop(top, fixture, 0, middle, undefined, others);
      if (!place) return [];
      const at = footprintOn(top, { ...fixture, ...place });
      const over = [...bad].reduce((sum, one) => { const under = footprintOn(top, one); return sum + Math.max(0, Math.min(at.s1, under.s1) - Math.max(at.s0, under.s0)); }, 0);
      const between = standing.reduce((sum, one) => sum + Math.max(0, BETWEEN - Math.max(one.s0 - at.s1, at.s0 - one.s1)), 0);
      const beside = Math.max(0, wants.beside - at.s0) + Math.max(0, wants.beside - (top.length - at.s1));
      const off = Math.abs((at.s0 + at.s1) / 2 - middle), away = near ? Math.hypot(place.x - near.x, place.z - near.z) : 0;
      return [{ place, rate: [over, between + beside, off, away] }];
    });
  });
  /** Better in the first thing they differ in by more than a millimetre. */
  const first = (a: readonly number[], b: readonly number[]) => { const k = a.findIndex((v, i) => Math.abs(v - b[i]!) > .1); return k < 0 ? 0 : a[k]! - b[k]!; };
  return rated.sort((a, b) => first(a.rate, b.rate)).map(r => r.place);
}
