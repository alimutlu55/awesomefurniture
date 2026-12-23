import { quarterArc } from '../../../basics/domain/drawings/plan-point';
import type { Item, P } from '../../../basics/domain/drawings/drawing';

/** An opening's swept footprint in drawing millimetres, used for both drawing and clash checks. */
export interface Operation { readonly points: readonly P[]; readonly items: readonly Item[]; readonly bottom: number; readonly top: number }

/** Confirmed room-door operation, viewed from inside the room; callers omit unconfirmed doors. */
export function roomDoorOperation(at: (s: number, t: number) => P, left: number, face: number, width: number, height = 205, hinge: 'left' | 'right' = 'left', swing: 'in' | 'out' = 'in'): Operation {
  const place = (s: number, t: number) => at(s, swing === 'in' ? t : 2 * face - t);
  const h = hinge === 'left' ? left : left + width;
  const pivot = place(h, face), arc = quarterArc(place, h, face, width, hinge === 'left' ? 1 : -1);
  return { points: [pivot, ...arc], bottom: 0, top: height, items: [{ kind: 'line', stroke: 'swing', points: arc },
    { kind: 'line', stroke: 'swing', points: [pivot, arc.at(-1)!] }] };
}
