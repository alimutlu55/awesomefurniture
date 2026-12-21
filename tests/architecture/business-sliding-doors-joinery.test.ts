import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import { studioContext } from '../../src/domain/catalog/studio-context';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { createEditorModel } from '../../src/application/projects/editor-model';
import type { BusinessProfile } from '../../src/domain/catalog/business-profile';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { panelHeights } from '../../src/domain/wardrobe/sliding-doors';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { createSlidingDoorsChoices } from '../../src/presentation/editor/sliding-doors-choices';

/** B83 with joinery installed: its own panel layout, Low rail (one transom at 30 % of the leaf), is the fifth layout card,
 * splits every leaf at its height and is told apart from Two by that height. Its own file: it installs a catalog. */
const text = readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8');
const testCatalog = catalogFromSource({ business: 'joinery', profile: deserializeBusinessProfile(text), assets: 'https://assets.example/joinery/' });
const testKnown = studioContext(testCatalog);
const { slidingChoices } = createSlidingDoorsChoices({ studioCtx: testKnown });
const port = catalogPort(testCatalog);
const LOW_RAIL = 'b:joinery:low-rail';

function framedPiece() {
  const model = createEditorModel(port), said: string[] = [], state = model.activeCabinet().state;
  Object.assign(state, { w: 200, h: 224, d: 64, doors: 'hinged' });
  const design = createDesignCommands(testKnown, () => model.activeCabinet().state, { report: (m: string) => { said.push(m); } }, { fittings: undefined, items: port, limits: port.limits });
  assert.ok(design.setSlidingDoors({ build: 'aluminium' }), said.join(' | '));
  return { state: () => model.activeCabinet().state, design, said };
}

test('joinery · five layout cards, the last its own Low rail', () => {
  const p = framedPiece();
  assert.deepEqual(slidingChoices(p.state()).layouts.map(c => c.name), ['One', 'Two', 'Three', 'Five', 'Low rail']);
  assert.deepEqual(port.offered('panel-layouts').at(-1)?.item.shares, [.3]);
});

test('joinery · Low rail splits every leaf at 30 % of its height, and the panel marks it, not Two', () => {
  const p = framedPiece();
  assert.ok(p.design.setSlidingPanels(0, LOW_RAIL, true), p.said.join(' | '));
  const at = [panelHeights(testKnown, p.state(), [.3])[0]!], panels = p.state().fronts?.sliding?.panels ?? {};
  const leaves = Object.keys(panels).length;
  assert.ok(leaves >= 2);
  for (const split of Object.values(panels)) assert.deepEqual(split.at, at);
  assert.equal(slidingChoices(p.state()).layout, LOW_RAIL);
  assert.ok(p.design.setSlidingPanels(0, 'two', true));
  assert.equal(slidingChoices(p.state()).layout, 'two');
});

test('joinery · a Low rail with transoms at 30 and 35 % is refused by the profile check', () => {
  const profile = structuredClone(deserializeBusinessProfile(text)) as BusinessProfile & { collections: Record<string, { own: { transoms: unknown }[] }> };
  profile.collections['panel-layouts']!.own[0]!.transoms = [{ heightPercent: 30 }, { heightPercent: 35 }];
  const result = resolveCatalog(profile, { business: 'joinery' });
  assert.equal(result.ok, false);
  const problems = result.ok ? [] : result.problems;
  assert.ok(problems.some(p => p.path.startsWith('collections.panel-layouts.own[0]') && /closer than 10 %/.test(p.message)), JSON.stringify(problems));
});
