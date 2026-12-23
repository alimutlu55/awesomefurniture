import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { Evaluation } from '../../src/checks/domain/rules/engine-rules';
import { APP_LANGUAGES } from '../../src/kit/presentation/i18n/languages';
import { translateMessage } from '../../src/kit/presentation/i18n/message';
import { statusMarkup } from '../../src/checks/presentation/insight-markup';

/** The Design check's own words: its counts in every language of the editor. */
const found = (blocking: number, warning: number, advice: number) => ({ findings: [{}], counts: { blocking, warning, advice }, ready: !blocking }) as unknown as Evaluation;
const texts = (html: string) => html.split(/<[^>]*>/).map(text => text.trim()).filter(text => text && text !== '·');
const languages = APP_LANGUAGES.filter(language => language.code !== 'en').map(({ code }) =>
  [code, JSON.parse(readFileSync(`src/kit/presentation/i18n/locales/${code}.json`, 'utf8')) as Record<string, string>] as const);

test('the summary counts one and several in the right words', () => {
  assert.deepEqual(texts(statusMarkup(found(0, 0, 1))), ['No blocking issues', '1 note']);
  assert.deepEqual(texts(statusMarkup(found(0, 1, 4))), ['No blocking issues', '1 to check', '4 notes']);
  assert.deepEqual(texts(statusMarkup(found(2, 0, 21))), ['Not ready to build', '2 to fix before building', '21 notes']);
});

test('every word of the summary is in all the editor\'s languages', () => {
  const said = [1, 2, 5].flatMap(n => [...texts(statusMarkup(found(n, n, n))), ...texts(statusMarkup(found(0, n, n)))]);
  for (const [code, messages] of languages) for (const text of said) assert.notEqual(translateMessage(text, messages), text, `${code}: ${text}`);
});
