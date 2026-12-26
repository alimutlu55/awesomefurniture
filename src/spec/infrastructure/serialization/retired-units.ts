/**
 * Design links written while the Wine cooler and Bar-height cabinet were kitchen units of their own: each is read as the
 * base cabinet it was, at its own size, so the link opens the same design. Runs on the spec as a link holds it, before it
 * is checked; a spec an assistant writes now is told the units there are. A saved design never names its preset, so it
 * needs none of this; a profile's are read away by `setup/domain/retired-profile-items.ts`.
 */
type Raw = Record<string, unknown>;
const object = (value: unknown): value is Raw => value !== null && typeof value === 'object' && !Array.isArray(value);

/** The least height and depth (cm) of a base cabinet a wine cooler goes in: one asked for smaller, which was drawn though
 * it could not be made, opens at these. */
const COOLER_FITS = { height: 82, depth: 55 };
const atLeast = (unit: Raw, axis: keyof typeof COOLER_FITS) => typeof unit[axis] === 'number' ? { [axis]: Math.max(unit[axis], COOLER_FITS[axis]) } : {};

const BASE_FOR: Readonly<Record<string, (unit: Raw) => Raw>> = {
  'wine-cooler': unit => ({ ...unit, unit: 'base', width: unit['width'] ?? 30,
    ...(unit['empty'] ? {} : { ...atLeast(unit, 'height'), ...atLeast(unit, 'depth'), steps: [{ do: 'add-fitting', bay: 1, kind: 'wine' }, ...(Array.isArray(unit['steps']) ? unit['steps'] : [])] }) }),
  'bar-counter': unit => ({ ...unit, unit: 'base', height: unit['height'] ?? 100 }),
};

/** The spec of a link with its retired kitchen units read as the base cabinets they were. */
export function withoutRetiredUnits(spec: unknown): unknown {
  if (!object(spec) || !Array.isArray(spec['kitchen'])) return spec;
  return { ...spec, kitchen: spec['kitchen'].map((unit: unknown) => {
    const read = object(unit) && typeof unit['unit'] === 'string' && Object.hasOwn(BASE_FOR, unit['unit']) ? BASE_FOR[unit['unit']] : undefined;
    return read ? read(unit as Raw) : unit;
  }) };
}
