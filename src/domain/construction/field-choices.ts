import { allows, type ParameterLimit } from './parameter-limit';

/** What an editor field offers on a piece (B76): a range as a number field and slider with these ends, or a list as
 * choice buttons. `title` names the hardware that narrowed it; `disabled` when nothing can be built. */
export type FieldChoices =
  | { readonly kind: 'range'; readonly min: number; readonly max: number; readonly title: string; readonly disabled: boolean }
  | { readonly kind: 'list'; readonly values: readonly number[]; readonly title: string; readonly disabled: boolean };

/**
 * What a field offers on this piece for `limit`, with `saved` shown (D3). A list keeps a saved value it does not allow,
 * in order, so the field shows it chosen (as the reveal's `gapChoices`). A range keeps its ends: the number field shows
 * the saved value and the slider sits at its nearest end, so the field never offers a value the command would refuse.
 */
export function fieldChoices(limit: ParameterLimit, saved: number): FieldChoices {
  const entries = [...new Set([limit.limitedBy?.min, limit.limitedBy?.max].filter(Boolean))].join(', ');
  const titled = (disabled: boolean) => ({ disabled, title: disabled ? `No buildable thickness (${entries})` : entries ? `Limited by ${entries}` : '' });
  if (limit.kind === 'range') return { kind: 'range', min: limit.min, max: limit.max, ...titled(limit.min > limit.max) };
  const values = !Number.isFinite(saved) || allows(limit, saved) ? [...limit.values] : [...limit.values, saved].sort((a, b) => a - b);
  return { kind: 'list', values, ...titled(limit.values.length === 0) };
}
