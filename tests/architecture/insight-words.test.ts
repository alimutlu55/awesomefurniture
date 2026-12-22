import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { Evaluation } from '../../src/domain/engine/rules/engine-rules';
import { PIECE_USERS, userText } from '../../src/domain/ergonomics/piece-users';
import { APP_LANGUAGES } from '../../src/presentation/i18n/languages';
import { translateMessage } from '../../src/presentation/i18n/message';
import { personMarkup, statusMarkup } from '../../src/presentation/insight/insight-markup';

/** The Design check's own words: its counts, and for whom it says the heights are, in every language of the editor. */
const found = (blocking: number, warning: number, advice: number) => ({ findings: [{}], counts: { blocking, warning, advice }, ready: !blocking }) as unknown as Evaluation;
const texts = (html: string) => html.split(/<[^>]*>/).map(text => text.trim()).filter(text => text && text !== '·');
const languages = APP_LANGUAGES.filter(language => language.code !== 'en').map(({ code }) =>
  [code, JSON.parse(readFileSync(`src/presentation/i18n/locales/${code}.json`, 'utf8')) as Record<string, string>] as const);

test('the summary counts one and several in the right words', () => {
  assert.deepEqual(texts(statusMarkup(found(0, 0, 1))), ['No blocking issues', '1 note']);
  assert.deepEqual(texts(statusMarkup(found(0, 1, 4))), ['No blocking issues', '1 to check', '4 notes']);
  assert.deepEqual(texts(statusMarkup(found(2, 0, 21))), ['Not ready to build', '2 to fix before building', '21 notes']);
});

test('every word of the summary, and who the heights are for, is in all the editor\'s languages', () => {
  const said = [...[1, 2, 5].flatMap(n => [...texts(statusMarkup(found(n, n, n))), ...texts(statusMarkup(found(0, n, n)))]),
    ...['a person 170 cm tall', ...PIECE_USERS.map(({ key }) => userText({ key }))].map(who => texts(personMarkup(who))[0]!)];
  for (const [code, messages] of languages) for (const text of said) assert.notEqual(translateMessage(text, messages), text, `${code}: ${text}`);
});
