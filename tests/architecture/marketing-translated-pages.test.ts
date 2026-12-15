import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { languages, homePath } from '../../src/presentation/marketing/translations';
import { guides } from '../../src/presentation/marketing/guides';
import { homeCopy } from '../../src/presentation/marketing/home-copy';
import { translatedPages, pageVersions, pagesInLanguage } from '../../src/presentation/marketing/translated-pages';
import { renderMarketing, sitemap, publicPaths } from '../../scripts/marketing-site';
import { escapeHtml } from '../../src/presentation/marketing/seo';

const template = readFileSync('index.html', 'utf8');
const others = languages.filter(c => c.lang !== 'en');
const english = (slug: string) => guides.find(g => g.slug === slug);

/** The pages every other language has; a language may add pages its own searches ask for. */
const MAIN_PAGES = ['wardrobe-designer', 'kitchen-cabinet-design-software', 'under-stairs-wardrobe', 'cabinet-cut-list-generator'];

test('every other language has the main pages, each translated page the translation of an English page', () => {
  for (const c of others) {
    const sources = pagesInLanguage(c.lang).map(g => g.translationOf);
    for (const main of MAIN_PAGES) assert.ok(sources.includes(main), `${c.lang} translates ${main}`);
    assert.equal(new Set(sources).size, sources.length, `${c.lang} translates each page once`);
  }
  for (const page of translatedPages) {
    const source = english(page.translationOf!);
    assert.ok(source, `${page.slug} translates an English page`);
    assert.ok(page.slug.startsWith(`${page.lang}/`), `${page.slug} lives under its language`);
    assert.equal(page.shape, source!.shape, page.slug);
    assert.deepEqual(page.starter, source!.starter, page.slug);
    assert.equal(page.sections.length, source!.sections.length, `${page.slug} keeps every section`);
    assert.equal(page.faqs?.length ?? 0, source!.faqs?.length ?? 0, `${page.slug} keeps every question`);
    assert.ok(page.title.length <= 70 && page.description.length <= 170, `${page.slug} fits a search result`);
  }
  assert.equal(new Set(translatedPages.map(g => g.slug)).size, translatedPages.length);
});

test('a translated page is written whole in its language, with its own address and its versions named', () => {
  const titles = new Set<string>();
  for (const page of translatedPages) {
    const path = `/${page.slug}/`, html = renderMarketing(template, path), h = homeCopy(page.lang!);
    assert.ok(html.includes(`<html lang="${page.lang}"`), path);
    assert.ok(html.includes(`<link rel="canonical" href="https://furnidraw.com${path}">`), path);
    assert.equal((html.match(/<h1\b/g) ?? []).length, 1, path);
    assert.ok(!titles.has(page.title)); titles.add(page.title);
    for (const s of page.sections) assert.ok(html.includes(escapeHtml(s.title)), `${path} ${s.title}`);
    // The page's own frame is in its language: none of the English words the layout used to carry.
    for (const words of ['Frequently Asked Questions', 'Open the studio', 'KEEP EXPLORING', 'Open kitchen planner in 3D', 'Design a fitted wardrobe'])
      assert.ok(!html.includes(words), `${path} has no "${words}"`);
    if (page.faqs?.length) assert.ok(html.includes(h.page.faq), path);
    // Every version names every other, the English page the default; the language menu opens each version.
    const versions = pageVersions(page);
    assert.equal(versions.length, 1 + translatedPages.filter(t => t.translationOf === page.translationOf).length, path);
    for (const v of versions) {
      assert.ok(html.includes(`hreflang="${v.lang}" href="https://furnidraw.com${v.path}"`), `${path} names ${v.lang}`);
      assert.ok(html.includes(`<a href="${v.path}" lang="${v.lang}"`), `${path} menu opens ${v.lang}`);
    }
    assert.ok(html.includes(`hreflang="x-default" href="https://furnidraw.com/${page.translationOf}/"`), path);
    // The studio opens in the page's language; links inside the text reach public pages.
    assert.ok(html.includes(`lang=${page.lang}`), `${path} opens the studio in ${page.lang}`);
    const text = JSON.stringify(page);
    for (const [, target] of text.matchAll(/\]\((\/[^)]*)\)/g)) assert.ok(publicPaths().includes(target!), `${path} links to ${target}`);
  }
});

test('the sitemap and each language\'s home page lead to the translated pages', () => {
  const xml = sitemap();
  for (const page of translatedPages) {
    assert.ok(xml.includes(`<loc>https://furnidraw.com/${page.slug}/</loc>`), page.slug);
    assert.ok(renderMarketing(template, homePath(page.lang!)).includes(`href="/${page.slug}/"`), `${page.lang} home links ${page.slug}`);
  }
  // The English page lists every version of itself in the sitemap.
  for (const v of pageVersions(translatedPages[0]!)) assert.ok(xml.includes(`hreflang="${v.lang}" href="https://furnidraw.com${v.path}"`));
});

test('the English pages read as they did: their frame is the English words', () => {
  const html = renderMarketing(template, '/kitchen-cabinet-design-software/');
  for (const words of ['Frequently Asked Questions', 'Open the studio ↗', 'KEEP EXPLORING', 'Open kitchen planner in 3D', 'Base Units (60/80/100 cm)'])
    assert.ok(html.includes(words), words);
  assert.ok(renderMarketing(template, '/wardrobe-designer/').includes('Design a fitted wardrobe <em>online.</em>'));
});
