import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publicPaths, renderMarketing } from '../../scripts/marketing-site';
import { assistants, claudeLink, cursorLink, vsCodeLink } from '../../src/presentation/marketing/assistants-page';
import { AGENT_MCP_PATH } from '../../src/infrastructure/business/entry-serving';
import { assistantsCopy, assistantsVersions } from '../../src/presentation/marketing/assistants-copy';
import { homePath, languages } from '../../src/presentation/marketing/translations';
import { escapeHtml } from '../../src/presentation/marketing/seo';
import { readFileSync } from 'node:fs';

const ADDRESS = 'https://furnidraw.com' + AGENT_MCP_PATH;
const page = renderMarketing(readFileSync('index.html', 'utf8'), '/ai-assistants/');

test('the AI assistants page is a public page that gives the address the server answers at', () => {
  assert.ok(publicPaths().includes('/ai-assistants/'));
  assert.match(page, /<h1>Design furniture with your AI assistant<\/h1>/);
  assert.ok(page.includes(`data-copy="${ADDRESS}"`));
  assert.ok(renderMarketing(readFileSync('index.html', 'utf8'), '/').includes('href="/ai-assistants/"'), 'the home page leads to it');
});

test('every assistant has three steps, ends in the same hello, and shows its steps when it is picked', () => {
  const css = readFileSync('src/presentation/marketing/assistants.css', 'utf8');
  for (const a of assistants(ADDRESS)) {
    assert.equal(a.steps.length, 3, a.id);
    assert.equal(a.steps[2]!.say, 'What can you design with FurniDraw?', a.id);
    assert.ok(page.includes(`value="${a.id}"`) && page.includes(`data-assistant="${a.id}"`), a.id);
    assert.ok(css.includes(`[value="${a.id}"]:checked) [data-assistant="${a.id}"]`), `${a.id} is shown by the stylesheet`);
  }
});

test('the one-press links carry our name and address as each maker reads them', () => {
  const claude = new URL(claudeLink(ADDRESS)).searchParams;
  assert.deepEqual([claude.get('modal'), claude.get('connectorName'), claude.get('connectorUrl')], ['add-custom-connector', 'FurniDraw', ADDRESS]);
  assert.deepEqual(JSON.parse(atob(new URL(cursorLink(ADDRESS)).searchParams.get('config')!)), { url: ADDRESS });
  const code = new URL(vsCodeLink(ADDRESS)).searchParams.get('url')!;
  assert.deepEqual(JSON.parse(decodeURIComponent(code.replace('vscode:mcp/install?', ''))), { name: 'FurniDraw', type: 'http', url: ADDRESS });
});

test('the page is written whole in every language of the site, and each language\'s home page leads to its own', () => {
  const template = readFileSync('index.html', 'utf8'), en = assistantsCopy('en');
  const shape = (value: unknown): unknown => typeof value === 'string' ? '' : Array.isArray(value) ? value.map(shape)
    : Object.fromEntries(Object.entries(value as object).map(([key, v]) => [key, shape(v)]));
  assert.deepEqual(assistantsVersions.map(v => v.lang).sort(), languages.map(l => l.lang).sort());
  for (const { lang, path } of assistantsVersions) {
    const t = assistantsCopy(lang), html = renderMarketing(template, path);
    assert.deepEqual(shape(t), shape(en), `${lang} has every word`);
    assert.ok(t.title.length <= 70 && t.description.length <= 170, `${lang} fits a search result`);
    assert.ok(html.includes(`<html lang="${lang}"`) && html.includes(`<h1>${escapeHtml(t.heading)}</h1>`), lang);
    for (const v of assistantsVersions) assert.ok(html.includes(`hreflang="${v.lang}" href="https://furnidraw.com${v.path}"`), `${lang} names ${v.lang}`);
    assert.ok(renderMarketing(template, homePath(lang)).includes(`href="${path}"`), `${lang} home leads to it`);
    if (lang === 'en') continue;
    for (const words of [en.copy + '<', en.more, en.trouble, en.hello, en.connected]) assert.ok(!html.includes(escapeHtml(words)), `${lang} has no "${words}"`);
    assert.ok(!assistants(ADDRESS, lang).some(a => a.id === 'gemini'), 'Gemini takes an app only in English');
  }
});
