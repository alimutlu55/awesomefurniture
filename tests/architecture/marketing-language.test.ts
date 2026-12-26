import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderMarketing } from '../../scripts/marketing-site';
import { languages, homePath } from '../../src/website/presentation/translations';
import { homeCopy } from '../../src/website/presentation/home-copy';
import { escapeHtml } from '../../src/website/presentation/seo';
import { APP_LANGUAGES } from '../../src/kit/presentation/i18n/languages';

const template = readFileSync('index.html', 'utf8');
test('the homepage selector covers every studio language and marks the current route', () => {
  assert.deepEqual(languages.map(l => l.lang), APP_LANGUAGES.map(l => l.code));
  for (const language of languages) {
    const html = renderMarketing(template, homePath(language.lang));
    const menu = html.match(/<details class="site-language">[\s\S]*?<\/details>/)![0];
    assert.equal((menu.match(/aria-current="page"/g) ?? []).length, 1);
    for (const option of languages) {
      assert.ok(menu.includes(`href="${homePath(option.lang)}" lang="${option.lang}" hreflang="${option.lang}"`));
      assert.ok(menu.includes(option.name));
    }
    assert.ok(menu.includes(`data-site-language="${language.lang}"\n        aria-current="page"`));
    assert.ok(html.includes(`/editor/?lang=${language.lang}`));
  }
});
test('localized routes render the Sketch hook, the studio sheets and all six features before JavaScript', () => {
  const headings = new Set<string>();
  for (const language of languages) {
    const copy = homeCopy(language.lang), s = copy.studio, html = renderMarketing(template, homePath(language.lang));
    assert.match(html, new RegExp(`<h1 [^>]*>${escapeHtml(copy.headline).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</h1>`));
    headings.add(copy.headline);
    // The one hook: the size typed, the drawing, Build it in 3D, in the page's language.
    assert.ok(html.includes('data-wardrobe-planner'), `${language.lang}: the drawing is on the page`);
    assert.ok(html.includes('class="sk-svg"'), `${language.lang}: drawn before any script`);
    for (const text of [s.width, s.height, s.depth, s.build, s.hint, s.drawingTitle, s.doorTitle, s.practiceTitle, s.workTitle]) {
      assert.ok(html.includes(escapeHtml(text)), `${language.lang}: ${text}`);
    }
    assert.ok(html.includes(`data-invalid="${escapeHtml(s.invalid)}"`));
    assert.ok(!html.includes('wardrobe-preview'), 'no second hook');
    assert.equal(copy.features.length, 6);
    for (const feature of copy.features) {
      assert.ok(html.includes(`<h2>${escapeHtml(feature.t)}</h2>`));
      assert.ok(html.includes(escapeHtml(feature.p)));
      assert.equal(feature.b.length, 3);
    }
    assert.deepEqual(Object.keys(s), Object.keys(homeCopy('en').studio), `${language.lang}: every studio line translated`);
  }
  assert.equal(headings.size, languages.length);
});

test('every ready-made layout has a localized card, matching preview and editor link before JavaScript', async () => {
  const { ROOM_TEMPLATES } = await import('../../src/ideas/domain/rooms/room-templates');
  const ids = ROOM_TEMPLATES.map(room => room.id as string).sort();
  const byRoom = new Map<string, Set<string>>();
  for (const { lang } of languages) {
    const html = renderMarketing(template, homePath(lang));
    const cards = [...html.matchAll(/<article class="room-card" id="design-([^"]+)">([\s\S]*?)<\/article>/g)];
    assert.deepEqual(cards.map(m => m[1]!).sort(), ids, lang);
    const descriptions = new Set<string>();
    for (const [, id, body] of cards) {
      assert.ok(id && body);
      assert.ok(body.includes(`href="/editor/?lang=${lang}&amp;starter=room&amp;room=${id}"`), id);
      assert.ok(body.includes(`src="/onboarding/${id}.jpg"`), id);
      const title = body.match(/<h3>(.+?)<\/h3>/)?.[1];
      assert.ok(title && body.includes(`alt="${title}"`), id);
      const description = body.match(/<p>(.+?)<\/p>/)?.[1];
      assert.ok(description, id);
      descriptions.add(description);
      const translations = byRoom.get(id) ?? new Set<string>();
      translations.add(description);
      byRoom.set(id, translations);
    }
    assert.equal(descriptions.size, ids.length, lang);
  }
  for (const [id, translations] of byRoom) assert.equal(translations.size, languages.length, id);
});
