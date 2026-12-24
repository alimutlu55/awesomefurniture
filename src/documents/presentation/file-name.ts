import { plainLetters } from '../../basics/domain/language/plain-letters';

/** A text as a file's name is written: small letters without accents and figures, so "Schränke, Entwurf" is "schranke-entwurf". */
export const fileNameOf = (text: string) => plainLetters(text).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
