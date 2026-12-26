import { unitAxes } from '../geometry/turned';
import { mm, type P } from './drawing';

/** A point of the room seen from above, in millimetres: x to the right, the room's back (−z) up the sheet. */
export const plan = (x: number, z: number): P => ({ x: mm(x), y: -mm(z) });

/** A point of a piece seen from above: `s` from its middle to its right, `t` from its middle to its front. */
export function local(p: { readonly x: number; readonly z: number; readonly angle: number }, s: number, t: number): P {
  const { u, v } = unitAxes(p.angle);
  return plan(p.x + u.x * s + v.x * t, p.z + u.z * s + v.z * t);
}

/** The corners of what is `w` wide and `d` deep about that middle: back left, back right, front right, front left. */
export const footprint = (p: { readonly x: number; readonly z: number; readonly angle: number }, w: number, d: number): P[] =>
  [local(p, -w / 2, -d / 2), local(p, w / 2, -d / 2), local(p, w / 2, d / 2), local(p, -w / 2, d / 2)];

/** An arc from the closed position to `degrees` open, sampled every 5 degrees (and at its end); the same polyline reaches
 * SVG and vector PDF. Past 90 degrees it swings back behind the hinge. */
export function swingArc(at: (s: number, t: number) => P, hinge: number, front: number, radius: number, sign: 1 | -1, degrees: number): P[] {
  const steps = [...Array.from({ length: Math.floor(degrees / 5) + 1 }, (_, i) => i * 5), ...(degrees % 5 ? [degrees] : [])];
  return steps.map(deg => {
    const a = deg * Math.PI / 180;
    return at(hinge + sign * radius * Math.cos(a), front + radius * Math.sin(a));
  });
}

/** A quarter circle (a room door's swing). */
export const quarterArc = (at: (s: number, t: number) => P, hinge: number, front: number, radius: number, sign: 1 | -1) => swingArc(at, hinge, front, radius, sign, 90);
