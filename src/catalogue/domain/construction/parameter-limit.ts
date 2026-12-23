import type { ParameterDefinition } from './parameter-types';

/**
 * What a setting may be set to: a range (its ends and step) or a list of allowed values (B69). The business's choice in
 * its profile (`{ min, max }` or `{ values }`), narrowed to a piece by the entry's rule and the hardware, comes out as
 * one of these (`ResolvedParameter.limitFor`). A leaf: it imports nothing, so the profile, the commands and the editor
 * share it. An empty range (`min > max`) or an empty list means nothing can be built.
 */
export type ParameterLimit =
  | { readonly kind: 'range'; readonly min: number; readonly max: number; readonly step: number;
      readonly limitedBy?: { readonly min?: string; readonly max?: string } }
  | { readonly kind: 'list'; readonly values: readonly number[];
      readonly limitedBy?: { readonly min?: string; readonly max?: string } };

/** The tolerance the commands compare a requested value with (a value typed as 1.8 may arrive as 1.7999999999). */
const TOLERANCE = 1e-9;

/** Whether `value` is inside the limit (1e-9 tolerance, the commands' own). */
export function allows(limit: ParameterLimit, value: number): boolean {
  if (!Number.isFinite(value)) return false;
  return limit.kind === 'range'
    ? value >= limit.min - TOLERANCE && value <= limit.max + TOLERANCE
    : limit.values.some(allowed => Math.abs(allowed - value) <= TOLERANCE);
}

/** Every value a client may pick: a list's values, or a range's steps from its minimum (the reveal's 2, 3, 4). */
export function limitValues(limit: ParameterLimit): number[] {
  if (limit.kind === 'list') return [...limit.values];
  if (limit.min > limit.max) return [];
  const count = Math.floor((limit.max - limit.min) / limit.step + TOLERANCE) + 1;
  // Rounded so a 0.1 cm step gives 1.7, not 1.7000000000000002.
  return Array.from({ length: count }, (_, i) => Math.round((limit.min + i * limit.step) * 1e9) / 1e9);
}

/** The lowest and highest value the limit allows; `min > max` when it allows none. */
export function limitEnds(limit: ParameterLimit): { readonly min: number; readonly max: number } {
  if (limit.kind === 'range') return { min: limit.min, max: limit.max };
  return limit.values.length ? { min: limit.values[0]!, max: limit.values.at(-1)! } : { min: Infinity, max: -Infinity };
}

/** "10–16 cm", "1.8 or 2.5 cm", "19, 22 or 25 mm". */
export function limitText(limit: ParameterLimit, unit: string): string {
  if (limit.kind === 'range') return `${limit.min}–${limit.max} ${unit}`;
  const values = limit.values.map(String);
  if (values.length <= 1) return `${values[0] ?? 'no value'} ${unit}`;
  return `${values.slice(0, -1).join(', ')} or ${values.at(-1)} ${unit}`;
}

/** Whether `value` is the parameter's `off` (the part left out), which every piece it applies to can be built with when
 * the platform range holds it. */
export function isOff(parameter: Pick<ParameterDefinition, 'off' | 'platform'>, value: number): boolean {
  const { off, platform } = parameter;
  return off !== undefined && Math.abs(value - off) <= 1e-9 && off >= platform.min && off <= platform.max;
}
