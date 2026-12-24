import { plainLetters } from './plain-letters';

/** The words of a text as they are compared: without accents or capitals, and a size taken apart ("60x80" is 60 and 80,
 * "60cm" is 60 and cm). */
const wordsOf = (text: string) => plainLetters(text).replace(/(\d)\s*[x×*]\s*(?=\d)/g, '$1 ').replace(/(\d)(?=\p{L})/gu, '$1 ').split(/[^\p{L}\p{N}.,'’-]+/u).map(word => word.replace(/^[.,'’-]+|[.,'’-]+$/g, '')).filter(Boolean);
const isNumber = (word: string) => /^\d+([.,]\d+)?$/.test(word);

/** A question a person typed, asked of the texts something is known by: every word of it must be found in them, in any order.
 * A word may stand anywhere in another ("schrank" in "Hochschrank"); a number is that number and no part of a longer one. */
export function searchFor(question: string): (texts: readonly string[]) => boolean {
  const asked = wordsOf(question);
  return texts => {
    const known = texts.flatMap(wordsOf);
    return asked.every(word => known.some(other => isNumber(word) ? word === other : other.includes(word)));
  };
}
