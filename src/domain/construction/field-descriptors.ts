import type { Parameter, ParameterDesign, ParameterRange, ParameterUnit } from './parameter-registry';

/** What a number field needs to be drawn: the editor builds the control, the admin builds its form, from this alone. */
export interface NumberFieldDescriptor {
  readonly kind: 'number';
  readonly key: string;
  readonly label: string;
  readonly unit: ParameterUnit;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly help?: string | undefined;
}

/** The number field for a parameter: its platform range, or the range this piece offers when a design and the entry's
 * narrowing are given. */
export function numberField(parameter: Parameter, range?: ParameterRange): NumberFieldDescriptor {
  const { min, max } = range ?? parameter.platform;
  return { kind: 'number', key: parameter.key, label: parameter.label, unit: parameter.unit, min, max, step: parameter.platform.step, help: parameter.help };
}

export const pieceNumberField = (parameter: Parameter, design: ParameterDesign): NumberFieldDescriptor =>
  numberField(parameter, parameter.range ? parameter.range(design, parameter.platform) : undefined);
