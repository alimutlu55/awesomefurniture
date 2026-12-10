/**
 * The one step rule for a numeric setting: a value is on its step's grid counted from the minimum, with room for the
 * rounding of fractional steps (0.1 cm, a 0.1 mm saw kerf). With a whole step it is the integer and multiple test.
 * A leaf, so the saved format (make-construction.ts), the profile check (field-descriptors.ts) and the saved-file schema
 * (parameter-schema.ts) share it without importing each other.
 */
export const onStep = (value: number, min: number, step: number): boolean =>
  Math.abs((value - min) / step - Math.round((value - min) / step)) <= 1e-6;
