import type { NumberFieldDescriptor } from '../../catalogue/domain/construction/field-descriptors';
import { fromMillimetres, toMillimetres, type ParameterUnit } from '../../basics/domain/construction/parameter-units';
import { onStep } from '../../basics/domain/construction/step-grid';
import { fromCm, lengthUnit, stepIn, toCm, type LengthUnit } from '../../basics/domain/geometry/length-units';

/**
 * How a parameter's value is shown and typed under a studio's length unit (B56): the one place a parameter meets a
 * display unit, for the forms B42's admin draws from the registry. Pure: no DOM. The domain and the profile keep each
 * value in its own unit (cm or mm); only what a person reads and types changes.
 * - A `stock` field (a board stock thickness, D4) is whole millimetres in every unit, as the editor's board rows are.
 * - A `length` field follows the unit: a cm parameter through `fromCm`, an mm one through centimetres first.
 * The editor's own fields keep `number-inputs.ts`, which does the same for plain cm fields.
 */

export interface ParameterDisplay {
  readonly min: number;
  readonly max: number;
  /** The HTML step in the unit shown: a number, or 'any' where no round step exists (inches). */
  readonly step: string;
  /** What follows the number: "mm", "cm" or "in". */
  readonly suffix: string;
}

const isLength = (field: NumberFieldDescriptor): field is NumberFieldDescriptor & { unit: ParameterUnit } =>
  (field.unit === 'cm' || field.unit === 'mm') && field.measure !== 'stock';
const isStock = (field: NumberFieldDescriptor): field is NumberFieldDescriptor & { unit: ParameterUnit } =>
  (field.unit === 'cm' || field.unit === 'mm') && field.measure === 'stock';
const cmOf = (value: number, unit: ParameterUnit) => unit === 'cm' ? value : value / 10;

/** The step in the unit shown. `stepIn` gives the editor's rule; a step finer than its floor that the unit still types
 * (the 0.1 mm saw kerf shown in mm) keeps its own size, so the value stays typeable. */
function shownStep(cmStep: number, unit: LengthUnit): string {
  if (unit === 'in') return stepIn(cmStep, unit);
  const own = fromCm(cmStep, unit, true);
  return own > 0 ? String(own) : stepIn(cmStep, unit);
}

/** The field's bounds, step and suffix in the unit shown. */
export function parameterDisplay(field: NumberFieldDescriptor, unit: LengthUnit): ParameterDisplay {
  if (isStock(field)) {
    return { min: toMillimetres(field.min, field.unit), max: toMillimetres(field.max, field.unit),
      step: String(toMillimetres(field.step, field.unit)), suffix: 'mm' };
  }
  if (!isLength(field)) return { min: field.min, max: field.max, step: String(field.step), suffix: field.unit };
  return {
    min: fromCm(cmOf(field.min, field.unit), unit, true), max: fromCm(cmOf(field.max, field.unit), unit, true),
    step: shownStep(cmOf(field.step, field.unit), unit), suffix: lengthUnit(unit).short,
  };
}

/** A value in the parameter's own unit → the number shown. */
export function toShown(value: number, field: NumberFieldDescriptor, unit: LengthUnit): number {
  if (isStock(field)) return toMillimetres(value, field.unit);
  if (!isLength(field)) return value;
  return fromCm(cmOf(value, field.unit), unit, true);
}

/** A number typed in the unit shown → the value in the parameter's own unit, on the parameter's step from its minimum. */
export function fromShown(typed: number, field: NumberFieldDescriptor, unit: LengthUnit): number {
  const own = isStock(field) ? fromMillimetres(typed, field.unit)
    : !isLength(field) ? typed
    : field.unit === 'cm' ? toCm(typed, unit) : toCm(typed, unit) * 10;
  return onStepOf(own, field.min, field.step);
}

/** The nearest value on the step's grid counted from `min`, without the binary float's tail (10.000000000000002). */
function onStepOf(value: number, min: number, step: number): number {
  const snapped = Math.round((min + Math.round((value - min) / step) * step) * 1e6) / 1e6;
  if (!onStep(snapped, min, step)) throw new Error(`${snapped} is not on the ${step} step from ${min}`);
  return snapped;
}
