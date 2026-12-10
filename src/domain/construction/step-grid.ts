/**
 * The one step rule for a numeric setting: a value is on its step's grid counted from the minimum, with room for the
 * rounding of fractional steps (0.1 cm, a 0.1 mm saw kerf). With a whole minimum and step it is exact: the integer and
 * multiple test, so a whole-millimetre field accepts exactly what it did before the kerf's step.
 * A leaf, so the saved format (make-construction.ts), the profile check (field-descriptors.ts) and the saved-file schema
 * (parameter-schema.ts) share it without importing each other.
 */
export const onStep = (value: number, min: number, step: number): boolean =>
  Number.isInteger(min) && Number.isInteger(step) ? Number.isInteger((value - min) / step)
    : Math.abs((value - min) / step - Math.round((value - min) / step)) <= 1e-6;
