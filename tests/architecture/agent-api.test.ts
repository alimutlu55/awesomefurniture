import { PLATFORM_STUDIO, PLATFORM_CATALOG } from '../helpers/platform-catalog';
import { test } from 'node:test';
import { createEditorMapper } from '../../src/application/projects/editor-mapper';
import { platformStudio } from '../../src/domain/catalog/studio-context';
import { PLATFORM_OFFER } from './platform-offer';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EXAMPLE_SPEC, LINK_EXAMPLE, LINK_EXAMPLE_PATH, agentGuide, checkSpec, createAgentApi, fromBase64Url, registerWebMcpTools, specFromLink } from '../../src/app/agent-api';
import { designFromLink, designLink } from '../../src/app/design-link';
import { mendedCode } from '../../src/app/link-code';
import { STUDIO_TEMPLATES } from '../../src/domain/studio/studio-templates';
import { CEILING_SHAPES } from '../../src/domain/studio/studio-ceiling';
import { POSSESSION_KEYS } from '../../src/domain/wardrobe/possessions';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import type { ProjectDocument } from '../../src/domain/project/project';
import { featuresPort } from '../../src/domain/features/feature-on';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
const { projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const platformFeatures = featuresPort(platformCatalog(), 'clients');

/** The welcome for AI agents: the guide, window.furnidraw, WebMCP tools and design links. */

function editor() {
  const loaded: ProjectDocument[] = [], said: string[] = [];
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  return { loaded, said, replaceDesign: (p: ProjectDocument) => { loaded.push(p); }, scene: () => scene, notify: (m: string) => { said.push(m); } };
}

test('public/llms.txt is the guide the page gives: regenerate with npm run agents:guide', () => {
  assert.equal(readFileSync('public/llms.txt', 'utf8'), agentGuide({ studioCtx: platformStudio(), limits: PLATFORM_OFFER.limits }));
});

test('the guide names every built-in room, ceiling shape and possession, and its example builds', () => {
  const guide = agentGuide({ studioCtx: platformStudio(), limits: PLATFORM_OFFER.limits });
  for (const name of [...STUDIO_TEMPLATES.map(t => t.id), ...CEILING_SHAPES.map(c => c.id), ...POSSESSION_KEYS]) assert.ok(guide.includes('`' + name + '`'), name);
  assert.equal(checkSpec(PLATFORM_CATALOG, EXAMPLE_SPEC).result.ok, true);
});

test('check builds without changing the editor; build shows it as one undo step and says so', () => {
  const e = editor(), api = createAgentApi(PLATFORM_CATALOG, () => e, { href: 'https://example.test/editor' }, () => {}, () => platformFeatures);
  assert.equal(api.check(api.example()).ok, true);
  assert.equal(e.loaded.length, 0, 'check leaves the editor alone');
  const built = api.build(api.example());
  assert.ok(built.ok && built.report.wardrobes[0]!.width === 330);
  assert.equal(e.loaded.length, 1);
  assert.match(e.said[0]!, /Undo restores yours/);
  const bad = api.build({ specVersion: 1, wardrobes: [{ against: 3 }] });
  assert.equal(bad.ok, false);
  assert.ok(!bad.ok && bad.problems[0]!.path.startsWith('wardrobes'), JSON.stringify(bad));
  assert.equal(e.loaded.length, 1, 'nothing is shown for a spec that cannot be built');
  assert.equal(api.check({ room: {} }).ok, false, 'a malformed spec is a problem, not an exception');
});

test('a design link carries the spec and opens the same design', () => {
  const api = createAgentApi(PLATFORM_CATALOG, () => editor(), { href: 'https://example.test/editor?x=1#old' }, () => {}, () => platformFeatures);
  const href = api.link(EXAMPLE_SPEC);
  assert.equal(typeof href, 'string');
  const url = new URL(href as string);
  assert.equal(url.pathname, '/editor');
  const spec = JSON.parse(fromBase64Url(new URLSearchParams(url.hash.slice(1)).get('spec')!));
  assert.deepEqual(spec, EXAMPLE_SPEC);
});

test('where the browser offers WebMCP, the functions are tools; elsewhere nothing is assumed', async () => {
  const tools: { name: string; execute(input: unknown): Promise<any> }[] = [];
  const api = createAgentApi(PLATFORM_CATALOG, () => editor(), { href: 'https://example.test/' }, () => {}, () => platformFeatures);
  assert.equal(registerWebMcpTools(api, { modelContext: { registerTool: (t: never) => tools.push(t) } }, {}, platformFeatures), true);
  assert.deepEqual(tools.map(t => t.name), ['design_guide', 'check_design', 'build_design', 'change_design', 'save_design', 'share_design', 'describe_design', 'design_link', 'inspect_design', 'make_design']);
  const reply = await tools.find(t => t.name === 'check_design')!.execute(EXAMPLE_SPEC);
  assert.equal(JSON.parse(reply.content[0].text).ok, true);
  assert.equal(registerWebMcpTools(api, {}, {}, platformFeatures), false);
});

test('assistants that only read pages find the link recipe and a working example in the page itself', () => {
  for (const page of ['index.html', 'editor.html']) {
    const html = readFileSync(page, 'utf8');
    assert.ok(html.includes('For AI assistants'), page);
    assert.ok(html.includes(LINK_EXAMPLE_PATH), page + ' carries the example link');
  }
  assert.ok(agentGuide({ studioCtx: platformStudio(), limits: PLATFORM_OFFER.limits }).includes(LINK_EXAMPLE_PATH));
  assert.deepEqual(specFromLink(LINK_EXAMPLE_PATH.slice(1)), LINK_EXAMPLE);
  assert.equal(checkSpec(PLATFORM_CATALOG, LINK_EXAMPLE).result.ok, true, 'the example builds');
});

test('a design link takes the JSON as written, URL-encoded, or as base64url', () => {
  const json = JSON.stringify(LINK_EXAMPLE), api = createAgentApi(PLATFORM_CATALOG, () => editor(), { href: 'https://example.test/' }, () => {}, () => platformFeatures);
  assert.deepEqual(specFromLink('#spec=' + json), LINK_EXAMPLE, 'as written');
  assert.deepEqual(specFromLink('#spec=' + encodeURIComponent(json)), LINK_EXAMPLE, 'URL-encoded');
  const linkHref = api.link(LINK_EXAMPLE);
  assert.equal(typeof linkHref, 'string');
  assert.deepEqual(specFromLink(new URL(linkHref as string).hash), LINK_EXAMPLE, 'base64url');
  assert.equal(specFromLink('#other=1'), null);
});

test('in a browser that cannot start the editor (no WebGL), the functions still work and build answers with a link', () => {
  const api = createAgentApi(PLATFORM_CATALOG, () => null, { href: 'https://example.test/' }, () => {}, () => platformFeatures);
  assert.equal(api.describe(), null, 'nothing built yet');
  const built = api.build(LINK_EXAMPLE);
  assert.ok(built.ok && built.shown === false && built.note);
  assert.deepEqual(specFromLink(new URL(built.link!).hash), LINK_EXAMPLE, 'the link opens what was built');
  assert.deepEqual(api.describe(), built.report, 'describe reports the last design built');
  assert.equal(api.build({ specVersion: 1, wardrobes: [{ against: 3 }] }).ok, false);
});

test('inspect · an agent gets the design check, passport and three prices of a spec before giving it to the person', () => {
  const api = createAgentApi(PLATFORM_CATALOG, () => null, { href: 'https://furnidraw.com/editor.html' }, () => {}, () => platformFeatures);
  const report = api.inspect(EXAMPLE_SPEC, 'pln');
  assert.ok(report && 'reportVersion' in report);
  assert.equal(report.reportVersion, 1);
  assert.equal(typeof report.ready, 'boolean');
  assert.ok(report.passport.parts > 0 && report.passport.sheets > 0 && report.passport.assemblyHours > 0);
  assert.deepEqual(report.prices.map(p => p.profile), ['diy', 'panel-shop', 'workshop']);
  assert.ok(report.prices.every(p => p.currency === 'pln' && p.total > 0));
  const bad = api.inspect({ specVersion: 1, wardrobes: 'many' });
  assert.ok(bad && 'ok' in bad && !bad.ok && bad.problems.length > 0);
  assert.equal(api.inspect(), null, 'nothing is shown and nothing was given: nothing to inspect');
});

test('change adds to and edits the design shown as one undo step; save keeps it as the editor saves it', async () => {
  let scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 }, saves = 0;
  const said: string[] = [], shown: ProjectDocument[] = [];
  const e = { scene: () => scene, notify: (m: string) => { said.push(m); }, replaceDesign: (p: ProjectDocument) => { shown.push(p); scene = projectToScene(p)!; } };
  const api = createAgentApi(PLATFORM_CATALOG, () => e, { href: 'https://example.test/editor' }, () => {}, () => platformFeatures, async () => { saves += 1; return true; });
  assert.equal(api.build({ specVersion: 1, room: { width: 400, depth: 350 }, wardrobes: [{ against: 1, width: 200 }] }).ok, true);

  const changed = api.change({ specVersion: 1, edit: [{ piece: 1, steps: [{ do: 'bays', count: 2 }] }], storage: [{ piece: 'chest', against: 3, from: 10 }], room: { furnishings: [{ kind: 'rug' }] } });
  assert.ok(changed.ok && changed.report.wardrobes.length === 2 && changed.report.wardrobes[0]!.sections.length === 2 && changed.report.room!.furnishings.length === 1);
  assert.equal(shown.length, 2);
  assert.match(said.at(-1)!, /changed by an assistant/);

  const refused = api.change({ specVersion: 1, edit: [{ piece: 5, remove: true }] });
  assert.ok(!refused.ok && refused.problems[0]!.path === 'edit[0].piece');
  assert.equal(shown.length, 2, 'a refused change shows nothing');

  assert.deepEqual(await api.save(), { ok: true, saved: true });
  assert.equal(saves, 1);
  const none = createAgentApi(PLATFORM_CATALOG, () => null, { href: 'https://example.test/editor' }, () => {}, () => platformFeatures);
  assert.equal(none.change({ specVersion: 1 }).ok, false, 'nothing is shown to change');
  assert.equal((await none.save()).ok, false);
});

test('share gives the Share menu\'s short link for the design shown; where it cannot be saved, a link that carries it', async () => {
  let scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 }, shares = 0;
  const e = { scene: () => scene, notify: () => {}, replaceDesign: (p: ProjectDocument) => { scene = projectToScene(p)!; } };
  const calls: unknown[] = [];
  const track = (name: string, properties: unknown) => { if (name === 'agent_api_invoked') calls.push(properties); };
  const at = { href: 'https://example.test/editor/' };
  const api = createAgentApi(PLATFORM_CATALOG, () => e, at, track as never, () => platformFeatures, undefined, async () => { shares += 1; return 'https://example.test/editor/?session=abc'; });
  assert.equal(api.build({ specVersion: 1, room: { width: 400, depth: 350 }, wardrobes: [{ against: 1, width: 200 }] }).ok, true);
  assert.deepEqual(await api.share(), { ok: true, link: 'https://example.test/editor/?session=abc' });
  assert.equal(shares, 1);
  assert.deepEqual(calls.at(-1), { method: 'share', ok: true });

  // No cloud here (offline, or a browser that could not sign in as a guest): the link carries the design shown.
  const offline = createAgentApi(PLATFORM_CATALOG, () => e, at, () => {}, () => platformFeatures, undefined, async () => { throw new Error('The cloud session could not be created.'); });
  const carried = await offline.share();
  assert.ok(carried.ok && /carries the whole design/.test(carried.note!));
  const opened = await designFromLink(platformStudio(), new URL((carried as { link: string }).link).hash);
  assert.equal(opened.wardrobes.length, 1);

  // Nothing shown, or a business without sharing: no link, and why.
  const none = await createAgentApi(PLATFORM_CATALOG, () => null, at, () => {}, () => platformFeatures).share();
  assert.ok(!none.ok && /No design is shown/.test(none.problems[0]!.message));
  const off = { ...platformFeatures, agentTool: (name: string) => name !== 'share_design' && platformFeatures.agentTool(name) };
  const refused = await createAgentApi(PLATFORM_CATALOG, () => e, at, () => {}, () => off, undefined, async () => 'never').share();
  assert.ok(!refused.ok && /not available here/.test(refused.problems[0]!.message));
});

test('a link a chat app changed on the way still opens: its dashes are put back', async () => {
  assert.equal(mendedCode('ab\u2013cd\u2014ef-g_h'), 'ab--cd---ef-g_h');
  // A design link whose code holds "--", pasted through an app that made it a dash.
  const scene: EditorScene = projectToScene(checkSpec(PLATFORM_CATALOG, { specVersion: 1, wardrobes: [{ width: 200 }] }).project!)!;
  let link = '';
  for (let n = 0; n < 400 && !link.includes('--'); n++) link = await designLink(platformStudio(), scene, 'https://example.test/editor/', 'Design ' + n);
  assert.ok(link.includes('--'), 'a code with two hyphens in a row');
  const pasted = link.replace(/--/g, '\u2013');
  assert.equal((await designFromLink(platformStudio(), new URL(pasted).hash)).wardrobes.length, 1);
  const spec = { specVersion: 1, name: 'n>>~~', wardrobes: [{ width: 200 }] };
  assert.deepEqual(specFromLink('#spec=' + mendedCode(Buffer.from(JSON.stringify(spec)).toString('base64url')).replace(/--/g, '\u2013')), spec);
});
