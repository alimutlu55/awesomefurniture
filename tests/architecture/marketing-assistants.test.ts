import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publicPaths, renderMarketing } from '../../scripts/marketing-site';
import { assistants, claudeLink, cursorLink, vsCodeLink } from '../../src/presentation/marketing/assistants-page';
import { AGENT_MCP_PATH } from '../../src/infrastructure/business/entry-serving';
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
