import { fromCm } from '../../basics/domain/geometry/length-units';
import { currentLanguage } from './i18n/language';
import { currentLengthUnit } from './length-unit-state';

/**
 * How a number stands on the screen. The code writes every number the English way ("126.1 cm") and names boards and gaps in
 * millimetres, as the trade does. What a person reads has the decimal sign of the language they chose, and in inches a size in
 * millimetres has its inches before it: "0.71 in (18 mm)". Only what is shown changes: files, drawings and the design keep theirs.
 */
const SIGNS = new Map<string, string>();
/** "." or ",", as the chosen language writes a number. */
export function decimalSign(): string {
  const language = currentLanguage();
  let sign = SIGNS.get(language);
  if (!sign) SIGNS.set(language, sign = new Intl.NumberFormat(language).formatToParts(1.5).find(part => part.type === 'decimal')?.value ?? '.');
  return sign;
}

/** A number of its own: not part of a mark (K4.1), a version (v1.2) or a date (28.10.2026). */
const DECIMAL = /(?<![\p{Lu}\p{Ll}\d.,]|[\p{Lu}\p{Ll}]-)(\d+)\.(\d+)(?!\d|\.\d)/gu;
/** "1.250": thousands, as some languages write them; the code writes no size with three decimals. */
const isGrouped = (whole: string, rest: string) => rest.length === 3 && whole !== '0';
/** The text with its numbers written as the chosen language does. */
export function withDecimalSign(text: string): string {
  const sign = decimalSign();
  if (sign === '.' || !text.includes('.')) return text;
  // The sign of a diameter counts as a letter, but a number follows it.
  return text.replace(/Ø(?=\d)/g, '\u2300').replace(DECIMAL, (all, whole: string, rest: string) => isGrouped(whole, rest) ? all : whole + sign + rest).replaceAll('\u2300', 'Ø');
}
/** A typed number the way the code writes it, whichever sign it was typed with; '' where it is none. */
export function plainNumber(typed: string): string {
  const text = typed.trim().replace(',', '.');
  return /\d/.test(text) && Number.isFinite(Number(text)) ? text : '';
}

/** An amount the way its buyers write it: zloty the Polish way ("39,99 zł"), any other currency as `language` does. `digits`:
 * how many decimals it has; absent, as many as the currency. */
export const moneyIn = (language: string, amount: number, currency: string, digits?: number): string =>
  new Intl.NumberFormat(currency.toLowerCase() === 'pln' ? 'pl-PL' : language, { style: 'currency', currency: currency.toUpperCase(),
    ...(digits === undefined ? {} : { minimumFractionDigits: digits, maximumFractionDigits: digits }) }).format(amount);
/** An amount in the chosen language. */
export const money = (amount: number, currency: string, digits?: number): string => moneyIn(currentLanguage(), amount, currency, digits);

const NUMBER = String.raw`\d+(?:\.\d+)?`;
/** "18 mm", "600 × 720 × 18 mm", "430–450 mm". */
const MILLIMETRES = new RegExp(String.raw`(?<![\p{L}\d.,])(${NUMBER}(?: ?[×–/] ?${NUMBER})*) ?mm(?![\p{L}\d²])`, 'gu');
/** The text with inches before each size in millimetres, while inches are chosen. */
export const withInches = (text: string): string => currentLengthUnit() !== 'in' || !text.includes('mm') ? text
  : text.replace(MILLIMETRES, (_, sizes: string) => `${sizes.replace(new RegExp(NUMBER, 'g'), mm => String(fromCm(Number(mm) / 10, 'in')))} in (${sizes} mm)`);
