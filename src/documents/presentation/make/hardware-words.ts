import { translate } from '../../../kit/presentation/i18n/language';

/** Hardware as a line names it, in the page's language: "Connector screw 7 × 50 mm". The name and the size are said each
 * on its own: a language has a message for either, not for the two together. */
export const hardwareWords = ({ name, size }: { readonly name: string; readonly size: string }) => [name, size].filter(Boolean).map(translate).join(' ');
