import type { DesignFronts } from '../../src/design/domain/wardrobe/front-settings';
import { pageCatalogOf } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { checkSpec } from '../../src/assistants/app/agent-api';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { appStudio } from '../../src/app/audience';
import { featuresPort } from '../../src/setup/domain/features/feature-on';
import { specOffer } from '../../src/spec/application/spec-offer';
import { BACKGROUND_WORK } from '../../src/app/background-work';
import type { MountEditorOptions } from '../../src/editor/presentation/mount-editor';
import type { WorkspaceOptions } from '../../src/app/design-workspace';

/** B67 with joinery installed: a spec (the agent API, #spec links) that names the business's own hinge or handle builds,
 * and a wrong one is refused naming what joinery offers (own file: it installs a catalog for the whole process). */
const text = readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8');
const testPage = pageCatalogOf({ business: 'joinery', profile: deserializeBusinessProfile(text), assets: 'https://assets.example/joinery/' }), testCatalog = testPage.catalog;

const OFFERED_HINGES = 'standard, wide, widest, zero, thick, glass, corner, b:joinery:blum-110, b:joinery:thick-23.';
const spec = (fronts?: DesignFronts, extra: object = {}) =>
  ({ specVersion: 1, wardrobes: [{ width: 120, height: 220, depth: 60, doors: 'hinged', ...(fronts ? { fronts } : {}), ...extra }] });
const problems = (value: unknown) => {
  const { result } = checkSpec(testPage.studioCtx, value);
  assert.equal(result.ok, false, 'expected the spec to be refused');
  return result.ok ? [] : result.problems;
};

test('a leaf on the business\'s own hinge builds, and the built leaf keeps it', () => {
  const { result, project } = checkSpec(testPage.studioCtx, spec({ leaves: { '0.0': { hingeKind: 'b:joinery:blum-110' } } }));
  assert.ok(result.ok, JSON.stringify(result));
  assert.equal(project?.wardrobes[0]?.fronts?.leaves?.['0.0']?.hingeKind, 'b:joinery:blum-110');
});

test('the business\'s own hinge for a role builds', () => {
  const { result } = checkSpec(testPage.studioCtx, spec({ hinges: { standard: 'b:joinery:blum-110' } }));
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
  assert.ok(checkSpec(testPage.studioCtx, spec(undefined, { handle: { kind: 'b:joinery:oak-bar' } })).result.ok);
  assert.ok(checkSpec(testPage.studioCtx, spec({ leaves: { '0.0': { decor: 'b:joinery:oak' } } })).result.ok);
});

test('the editor and the workspace take their spec offer, features and studio, and no catalog beside it (types, B79)', () => {
  const root = {} as HTMLElement, offer = specOffer(testCatalog);
  const features = featuresPort(testCatalog, 'clients'), studio = appStudio(testPage);
  const editor: MountEditorOptions = { root, features, studio, backgroundWork: BACKGROUND_WORK, specOffer: offer };
  // @ts-expect-error a mount without its spec offer would read no business's catalog
  const forgetful: MountEditorOptions = { root, features, studio, backgroundWork: BACKGROUND_WORK };
  // @ts-expect-error a catalog beside the spec offer: the editor's lists read only its port
  const twoCatalogs: MountEditorOptions = { root, features, studio, backgroundWork: BACKGROUND_WORK, specOffer: offer, catalog: offer.studioCtx };
  const base = { root, platform: {} as WorkspaceOptions['platform'], changed: () => {}, initialLink: async () => {}, features, studio };
  // @ts-expect-error the workspace too: no spec offer
  const workspaceForgetful: WorkspaceOptions = { ...base };
  const workspace: WorkspaceOptions = { ...base, specOffer: offer };
  assert.ok([editor, forgetful, twoCatalogs, workspaceForgetful, workspace].every(Boolean));
});
