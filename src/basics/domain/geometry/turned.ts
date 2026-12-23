export const rad = (angle: number) => angle * Math.PI / 180;

/** Width direction (to the unit's right) and front direction of a unit at `angle`. */
export function unitAxes(angle: number) {
  const a = rad(angle);
  return { u: { x: Math.cos(a), z: -Math.sin(a) }, v: { x: Math.sin(a), z: Math.cos(a) } };
}
