import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { renderMarketing } from '../../scripts/marketing-site';
import { assistantsPath } from '../../src/presentation/marketing/assistants-copy';
import { homeCopy } from '../../src/presentation/marketing/home-copy';
import { escapeHtml } from '../../src/presentation/marketing/seo';
import { homePath, languages } from '../../src/presentation/marketing/translations';

const template = readFileSync('index.html', 'utf8');
const css = readFileSync('src/presentation/marketing/home-ask.css', 'utf8');

test('every home page offers designing by an AI assistant on its first screen and in a section of its own', () => {
  for (const { lang } of languages) {
    const html = renderMarketing(template, homePath(lang)), t = homeCopy(lang).studio.ask;
    const hero = html.slice(html.indexOf('class="hero"'), html.indexOf('id="ask"'));
    assert.ok(hero.includes(`<a href="${assistantsPath(lang)}">${escapeHtml(t.hero)}</a>`), `${lang}: the first screen`);
    assert.equal(t.says.length, 3, lang);
    for (const [say, alt] of t.says) assert.ok(html.includes(`<span>${escapeHtml(say!)}</span>`) && html.includes(`alt="${escapeHtml(alt!)}"`), `${lang}: ${say}`);
    if (lang !== 'en') assert.ok(!html.includes(escapeHtml(homeCopy('en').studio.ask.lede)), `${lang} is translated`);
  }
});

test('each message shows its own picture, one of them from the start', () => {
  const html = renderMarketing(template, '/'), ids = [...html.matchAll(/name="ask" value="(\w+)"/g)].map(m => m[1]!);
  assert.equal(ids.length, 3);
  assert.equal(html.match(/name="ask" value="\w+" checked/g)?.length, 1);
  for (const id of ids) {
    assert.ok(html.includes(`data-ask="${id}"`) && existsSync(`public/assets/home-ask/${id}.webp`), id);
    assert.ok(css.includes(`[value="${id}"]:checked) [data-ask="${id}"]`), `${id} is shown by the stylesheet`);
  }
});

test('the home page numbers its sheets in order in every language', () => {
  for (const { lang } of languages) {
    const s = homeCopy(lang).studio;
    const labels = [s.hookLabel, s.ask.label, s.drawingLabel, s.doorLabel, s.practiceLabel, s.workLabel, s.guidesLabel, s.faqLabel];
    assert.deepEqual(labels.map(l => l.slice(0, 2)), labels.map((_, i) => `0${i + 1}`), lang);
  }
});
