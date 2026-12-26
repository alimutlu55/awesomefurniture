import type { MaterialFilter } from '../../catalogue/domain/materials/material-browser';

export type FinishFamily = Exclude<MaterialFilter, 'all'>;
/** What a row of samples of one family is called, in the order a person looks: neutrals and woods first. */
const NAMES: Readonly<Record<FinishFamily, string>> = {
  neutral: 'White & grey', oak: 'Light wood', dark: 'Dark wood', color: 'Colours', stone: 'Stone & concrete', textile: 'Textile & linen',
  veneer: 'Real wood veneer', gloss: 'High gloss', metal: 'Metal', glass: 'Glass & mirror',
};
export const FINISH_FAMILIES = Object.keys(NAMES) as readonly FinishFamily[];
export const familyName = (family: FinishFamily): string => NAMES[family];
