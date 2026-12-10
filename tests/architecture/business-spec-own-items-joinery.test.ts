import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { checkSpec } from '../../src/app/agent-api';
import { installCatalog } from '../../src/domain/catalog/active-catalog';
import type { DesignFronts } from '../../src/domain/wardrobe/front-styles';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { activeCatalog } from '../../src/domain/catalog/active-catalog';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { specOffer } from '../../src/application/spec/build-from-spec';
import type { MountEditorOptions } from '../../src/presentation/editor/mount-editor';
import type { WorkspaceOptions } from '../../src/app/design-workspace';

/** B67 with joinery installed: a spec (the agent API, #spec links) that names the business's own hinge or handle builds,
 * and a wrong one is refused naming what joinery offers (own file: it installs a catalog for the whole process). */
const text = readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8');
installCatalog({ business: 'joinery', profile: deserializeBusinessProfile(text), assets: 'https://assets.example/joinery/' });

const OFFERED_HINGES = 'standard, wide, widest, zero, thick, glass, corner, b:joinery:blum-110, b:joinery:thick-23.';
const spec = (fronts?: DesignFronts, extra: object = {}) =>
  ({ specVersion: 1, wardrobes: [{ width: 120, height: 220, depth: 60, doors: 'hinged', ...(fronts ? { fronts } : {}), ...extra }] });
const problems = (value: unknown) => {
  const { result } = checkSpec(value);
  assert.equal(result.ok, false, 'expected the spec to be refused');
  return result.ok ? [] : result.problems;
};

test('a leaf on the business\'s own hinge builds, and the built leaf keeps it', () => {
  const { result, project } = checkSpec(spec({ leaves: { '0.0': { hingeKind: 'b:joinery:blum-110' } } }));
  assert.ok(result.ok, JSON.stringify(result));
  assert.equal(project?.wardrobes[0]?.fronts?.leaves?.['0.0']?.hingeKind, 'b:joinery:blum-110');
});

test('the business\'s own hinge for a role builds', () => {
  const { result } = checkSpec(spec({ hinges: { standard: 'b:joinery:blum-110' } }));
  assert.ok(result.ok, JSON.stringify(result));
});

test('an unknown leaf hinge is refused, naming the nine hinges joinery offers', () => {
  const found = problems(spec({ leaves: { '0.0': { hingeKind: 'nope' } } }));
  assert.ok(found.length > 0);
  for (const { message } of found) assert.ok(message.endsWith(OFFERED_HINGES), message);
  assert.ok(found.some(p => p.path === 'wardrobes.0.fronts.leaves.0.0.hingeKind'));
});

test('an own hinge in the wrong role is refused as a role mismatch', () => {
  const found = problems(spec({ hinges: { thick: 'b:joinery:blum-110' } }));
  assert.ok(found.length > 0);
  for (const { message } of found) assert.match(message, /"b:joinery:blum-110" has role "standard", not "thick"/);
});

test('an unknown hinge for a role names only the offered hinges of that role', () => {
  const found = problems(spec({ hinges: { thick: 'nope' } }));
  assert.ok(found.length > 0);
  for (const { message } of found) assert.ok(message.endsWith('use thick, b:joinery:thick-23.'), message);
});

test('the business\'s own handle and front decor build', () => {
  assert.ok(checkSpec(spec(undefined, { handle: { kind: 'b:joinery:oak-bar' } })).result.ok);
  assert.ok(checkSpec(spec({ leaves: { '0.0': { decor: 'b:joinery:oak' } } })).result.ok);
});

test('the editor and the workspace take a catalog only with its spec offer (types)', () => {
  const root = {} as HTMLElement, catalog = catalogPort(activeCatalog()), offer = specOffer(activeCatalog());
  const both: MountEditorOptions = { root, catalog, specOffer: offer };
  const neither: MountEditorOptions = { root };
  // @ts-expect-error a catalog without its spec offer would hold the welcome to the platform's items
  const catalogOnly: MountEditorOptions = { root, catalog };
  // @ts-expect-error a spec offer without its catalog
  const offerOnly: MountEditorOptions = { root, specOffer: offer };
  const base = { root, platform: {} as WorkspaceOptions['platform'], changed: () => {}, initialLink: async () => {} };
  // @ts-expect-error the workspace too: a catalog without its spec offer
  const workspaceCatalogOnly: WorkspaceOptions = { ...base, catalog };
  const workspaceBoth: WorkspaceOptions = { ...base, catalog, specOffer: offer };
  assert.ok([both, neither, catalogOnly, offerOnly, workspaceCatalogOnly, workspaceBoth].every(Boolean));
});
