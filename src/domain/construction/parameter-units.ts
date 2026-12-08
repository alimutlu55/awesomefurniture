/** Kitchen settings are saved in centimetres, board stock in whole millimetres. */
export type ParameterUnit = 'cm' | 'mm';

export const toMillimetres = (value: number, unit: ParameterUnit) => unit === 'mm' ? value : Math.round(value * 100) / 10;
export const fromMillimetres = (mm: number, unit: ParameterUnit) => unit === 'mm' ? mm : Math.round(mm * 10) / 100;
