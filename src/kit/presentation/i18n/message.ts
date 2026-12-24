import type { Messages } from './languages';

/**
 * Messages are written in English in the code; a language gives each its own words. A message may hold slots:
 *   {0}        free text, shown as it is (a project's name, an email address, a size);
 *   {0:n}      a number, or a list of numbers (50, 287.5, 525);
 *   {0:mark}   a piece's mark on the drawings (W1, K10, K4.1), or a row of them (K1–K4);
 *   {0:ui}     a message itself, translated on its own;
 *   {0:ui x}   the same, looked up in the sense x first: "Back" in {0:ui board} is the message "Back (board)".
 * A target holds {0}, {1}… where its own word order wants them.
 */
export const SLOT = /\{(\d+)(?::(n|mark|ui(?: [a-z ]+)?))?\}/g;

const MARK = '[A-Z]{1,2}\\d+(?:\\.\\d+)?[A-Z]?', MARKS = `${MARK}(?:–${MARK})?`;
const SLOT_TEXT: Readonly<Record<string, string>> = { n: '(\\d+(?:(?:, |[\\s,.])\\d+)*)', mark: `(${MARKS})` };
/** Where two messages are written as one text: sentences, and the parts of a line. */
const JOINS = [/(?<=[.!?…]) (?=\p{Lu})/u, ' · ', '; '] as const;
/** A list is only taken apart when every part of it is known, for a comma also stands inside a sentence. */
const LISTS = [', ', ': ', ' + ', ' – '] as const;
/** What reads the same in every language: numbers, sizes and marks. */
const NEUTRAL = new RegExp(`^(?:[^\\p{L}]*|mm|cm|kg|m²|[^\\p{L}]*\\d[^\\p{L}]*(?:mm|cm|m|m²|kg|l|in)|${MARKS})$`, 'u');
const KEPT = 4000;
/** A message with no more letters of its own than this ("{0:ui} and {1:ui}") says nothing about a text whose words are not known. */
const CONNECTIVE = 4;

/** What a language is asked with: its messages, its code, and the sense a word is meant in ("Back (board)"), which holds for what a slot of the text holds. */
interface Wording { readonly messages: Messages; readonly language: string; readonly sense: string | undefined }
interface Slot { readonly id: string; readonly ui: boolean; readonly sense: string | undefined }
interface Pattern { readonly expression: RegExp; readonly starts: string; readonly ends: string; readonly literal: number; readonly worded: boolean; readonly target: string; readonly opens: boolean; readonly slots: readonly Slot[] }
/** A text in a language's own words, and those of its parts that stay as they were: a name the user gave, or a message no one has translated. */
interface Answer { readonly text: string; readonly kept: readonly string[] }
interface Prepared { readonly patterns: readonly Pattern[]; readonly byLowerCase: ReadonlyMap<string, string>; readonly answers: Map<string, Answer | undefined> }

const prepared = new WeakMap<Messages, Prepared>();

function pattern(source: string, target: string): Pattern {
  const slots: Slot[] = [], literals: string[] = [];
  let expression = '', from = 0;
  for (const slot of source.matchAll(SLOT)) {
    const literal = source.slice(from, slot.index), kind = slot[2];
    literals.push(literal);
    expression += escaped(literal) + (SLOT_TEXT[kind ?? ''] ?? '(.+?)');
    slots.push({ id: slot[1]!, ui: !!kind?.startsWith('ui'), sense: kind?.startsWith('ui ') ? kind.slice(3) : undefined });
    from = slot.index + slot[0].length;
  }
  const last = source.slice(from), own = literals.join('') + last, first = target.match(/^\{(\d+)\}/)?.[1];
  return { expression: new RegExp(`^${expression}${escaped(last)}$`, 'u'), starts: literals[0]!, ends: last, literal: own.length, worded: (own.match(/\p{L}/gu)?.length ?? 0) > CONNECTIVE, target,
    opens: first === undefined || slots.some(slot => slot.id === first && slot.ui), slots };
}
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The message with the most words of its own is the closest one, so it is asked first, whatever the order of the file. */
function prepare(messages: Messages): Prepared {
  const earlier = prepared.get(messages);
  if (earlier) return earlier;
  const all = Object.entries(messages);
  const made: Prepared = {
    patterns: all.filter(([source]) => source.search(SLOT) >= 0).map(([source, target]) => pattern(source, target)).sort((a, b) => b.literal - a.literal),
    byLowerCase: new Map(all.map(([source]) => [source.toLowerCase(), source])),
    answers: new Map(),
  };
  prepared.set(messages, made);
  return made;
}

/** A word taken from the middle of an English line is lower-case there and stays so, but for German, which writes nouns with a capital. */
function inLine(raw: string, translated: string, language: string): string {
  return language === 'de' || !/^\p{Ll}/u.test(raw) || !/^\p{Lu}(?:\p{Ll}|[^\p{L}]|$)/u.test(translated) ? translated
    : translated[0]!.toLocaleLowerCase(language) + translated.slice(1);
}
const asOpening = (source: string, translated: string, language: string) =>
  /^\p{Lu}/u.test(source) && /^\p{Ll}/u.test(translated) ? translated[0]!.toLocaleUpperCase(language) + translated.slice(1) : translated;

const known = (text: string): Answer => ({ text, kept: [] });
const asItIs = (text: string): Answer => ({ text, kept: NEUTRAL.test(text) ? [] : [text] });

/** The key of a text: in the sense it is meant in where the language tells that apart, else the plain one. */
const keyOf = (text: string, sense: string | undefined, has: (key: string) => boolean) =>
  sense && has(`${text} (${sense})`) ? `${text} (${sense})` : has(text) ? text : undefined;

function slotText(raw: string, slot: Slot, wording: Wording): Answer | undefined {
  if (!slot.ui || NEUTRAL.test(raw)) return asItIs(raw);
  const { messages, language } = wording, { byLowerCase } = prepare(messages), sense = slot.sense ?? wording.sense;
  const key = keyOf(raw.toLowerCase(), sense, lower => byLowerCase.has(lower));
  return key === undefined ? find(raw, { messages, language, sense }) : known(inLine(raw, messages[byLowerCase.get(key)!]!, language));
}

/** What each message with slots makes of the text, the closest first: those with `words` of their own, or the ones that only connect. */
function* fromPatterns(text: string, wording: Wording, words: boolean): Generator<Answer> {
  for (const { expression, starts, ends, worded, target, opens, slots } of prepare(wording.messages).patterns) {
    if (worded !== words) continue;
    const match = text.startsWith(starts) && text.endsWith(ends) ? text.match(expression) : null;
    if (!match) continue;
    const answers = slots.map((slot, index) => slotText(match[index + 1]!, slot, wording));
    if (!worded && answers.includes(undefined)) continue;
    const said = answers.map((answer, index) => answer ?? asItIs(match[index + 1]!)), values = new Map(slots.map((slot, index) => [slot.id, said[index]!.text]));
    const filled = target.replace(/\{(\d+)\}/g, (_, id: string) => values.get(id) ?? '');
    yield { text: opens ? asOpening(text, filled, wording.language) : filled, kept: said.flatMap(answer => answer.kept) };
  }
}

/** What the parts of the text make of it, for each separator it is written with. */
function* fromParts(text: string, wording: Wording): Generator<Answer> {
  for (const separator of [...JOINS, ...LISTS]) {
    const parts = text.split(separator);
    if (parts.length < 2) continue;
    const answers = parts.map(part => NEUTRAL.test(part) ? known(part) : find(part, wording));
    const enough = (LISTS as readonly unknown[]).includes(separator) ? !answers.includes(undefined) : answers.some((answer, index) => answer && !NEUTRAL.test(parts[index]!));
    const said = answers.map((answer, index) => answer ?? asItIs(parts[index]!));
    if (enough) yield { text: said.map(answer => answer.text).join(typeof separator === 'string' ? separator : ' '), kept: said.flatMap(answer => answer.kept) };
  }
}

/** The first answer that says the whole text, else the one that leaves the least of it in English. */
function best(answers: Iterable<Answer>): Answer | undefined {
  let least: Answer | undefined;
  const left = (answer: Answer) => answer.kept.join('').length;
  for (const answer of answers) {
    if (!answer.kept.length) return answer;
    if (!least || left(answer) < left(least)) least = answer;
  }
  return least;
}
/** The parts of a line come before "{0:ui} and {1:ui}": an "and" joins less of a text than a "; " does. */
function* answersTo(text: string, wording: Wording): Generator<Answer> {
  yield* fromPatterns(text, wording, true);
  yield* fromParts(text, wording);
  yield* fromPatterns(text, wording, false);
}

function find(text: string, wording: Wording): Answer | undefined {
  const { messages, sense } = wording, key = keyOf(text, sense, own => Object.hasOwn(messages, own));
  if (key !== undefined) return known(messages[key]!);
  const { answers } = prepare(messages), asked = sense ? `${text} (${sense})` : text;
  if (answers.has(asked)) return answers.get(asked);
  const answer = best(answersTo(text, wording));
  if (answers.size >= KEPT) answers.clear();
  answers.set(asked, answer);
  return answer;
}

/** A line break in the code is a space on the page. */
const asLine = (source: string) => source.trim().replace(/\s*\n\s*/g, ' ');

/** The text in a language's own words, else as it is written in the code; `sense` is what its words are meant as. Figures
 * change while something is dragged and say the same everywhere, so they are passed on at once. Values are plain text: never
 * evaluate or inject translated markup. */
export function translateMessage(source: string, messages: Messages, language = 'en', sense?: string): string {
  const text = source.trim(), answer = text && !NEUTRAL.test(text) ? find(asLine(source), { messages, language, sense }) : undefined;
  if (!answer) return source;
  const at = source.indexOf(text);
  return source.slice(0, at) + answer.text + source.slice(at + text.length);
}
/** The parts of a text that stay as they were in a language: the whole text when it knows none of it, nothing when it is said in full. */
export function untranslated(source: string, messages: Messages, language = 'en'): readonly string[] {
  const text = asLine(source);
  return !text || NEUTRAL.test(text) ? [] : find(text, { messages, language, sense: undefined })?.kept ?? [text];
}
