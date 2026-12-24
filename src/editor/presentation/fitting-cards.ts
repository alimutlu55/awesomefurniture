import { FITTING_GROUPS, fitting } from '../../design/domain/wardrobe/fittings';
import { shelfPossession } from '../../design/domain/wardrobe/possessions';
import { MODS } from '../../furniture/domain/wardrobe/catalog.js';
import { fittingPicture } from '../../furniture/presentation/fitting-picture';
import type { ProductGroup } from '../../kit/presentation/product-page';
import { menuGroup, type SuggestionCard } from './add-suggestions.js';

/** Boards that go in like a fitting and are none, by the key their card has. */
const BOARDS: Readonly<Record<string, { readonly name: string; readonly note: string; readonly attributes: string }>> = {
  divider: { name: 'Divider', note: 'Splits the space side by side', attributes: 'data-a="divider"' },
};

/** What a card of Add item is called. */
export const fittingName = ({ k, label }: Pick<SuggestionCard, 'k' | 'label'>): string =>
  label ?? BOARDS[k]?.name ?? shelfPossession(k)?.label ?? fitting(k)?.menu?.label ?? (MODS as Record<string, { n: string }>)[k]!.n;
/** What its press does, as bindings/add-menu.js reads it. */
export const fittingAttributes = ({ k }: Pick<SuggestionCard, 'k'>): string => BOARDS[k]?.attributes ?? (shelfPossession(k) ? `data-possession="${k}"` : `data-m="${k}"`);

/** The chosen place in a piece that can be open to the floor, and whether it is (knee-space-card.ts). */
export interface KneeSpace { readonly open: boolean }

/** The cards of Fittings beside the room, group by group in the registry's order (`FITTING_GROUPS`): each says what it is
 * for or, where it does not go in the chosen space, what it needs. */
export function fittingGroups(cards: readonly SuggestionCard[], kneeSpace?: KneeSpace): ProductGroup[] {
  return FITTING_GROUPS.map(({ key, label }) => ({ id: key, label, products: [
    ...cards.filter(({ k }) => menuGroup(k) === key).map(card => ({
      attributes: fittingAttributes(card), art: fittingPicture(card.k), name: fittingName(card), press: 'add' as const, off: !card.fit,
      note: card.hint || (BOARDS[card.k]?.note ?? shelfPossession(card.k)?.menu.note ?? fitting(card.k)?.menu?.note),
    })),
    ...(kneeSpace && key === menuGroup('divider') ? [{ attributes: 'data-knee-space', art: fittingPicture('knee-space'), name: 'Knee space', note: 'Open to the floor', on: kneeSpace.open }] : []),
  ] })).filter(group => group.products.length);
}

/** Whether not one fitting goes in any more, though a board still may. */
export const isFull = (cards: readonly SuggestionCard[]) => !cards.some(({ k, fit }) => fit && !BOARDS[k]);
