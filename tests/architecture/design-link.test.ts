import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import { PLATFORM_OFFER } from './platform-offer';
import assert from 'node:assert/strict';
import { designFromLink, designLink, hasDesign } from '../../src/assistants/app/design-link';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { createSceneDescriber } from '../../src/spec/application/describe-scene';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createDesignSpecCodec } from '../../src/spec/infrastructure/serialization/design-spec-codec';
import { EXAMPLE_SPEC } from '../../src/assistants/app/agent-api';
import { platformStudio } from '../../src/catalogue/domain/studio-context';
const { describeScene } = createSceneDescriber({ studioCtx: PLATFORM_STUDIO });
const { projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });

/** Share links: the whole design in the link, so it reopens exactly as it was shared, on any device. */

const scene = () => {
  const built = buildFromSpec(createDesignSpecCodec({ studioCtx: platformStudio() }).parseDesignSpec(EXAMPLE_SPEC), 'p', { offer: PLATFORM_OFFER });
  assert.ok(built.ok);
  return projectToScene(built.project)!;
};

test('a shared design reopens exactly as it was: room, ceilings, wardrobes and their fittings', async () => {
  const shared = scene(), link = await designLink(platformStudio(), shared, 'https://example.test/editor?x=1#old');
  const url = new URL(link);
  assert.equal(url.origin + url.pathname + url.search, 'https://example.test/editor?x=1');
  assert.ok(hasDesign(url.hash));
  assert.ok(link.length < 4000, 'short enough for messages and chat apps: ' + link.length);
  const reopened = projectToScene(await designFromLink(platformStudio(), url.hash))!;
  assert.deepEqual(describeScene(reopened), describeScene(shared));
  const fittings = (s: typeof shared) => s.wardrobes.map(w => structuredClone([w.state.secs, w.state.dividers, w.state.doors, w.state.fin, w.state.shape]));
  assert.ok(shared.wardrobes[0]!.state.secs.some(s => s.length > 0), 'the example has fittings');
  assert.deepEqual(fittings(reopened), fittings(shared), 'every fitting where it was');
});

test('a damaged or cut-short link is refused, never half-opened', async () => {
  const hash = new URL(await designLink(platformStudio(), scene(), 'https://example.test/')).hash;
  await assert.rejects(designFromLink(platformStudio(), hash.slice(0, hash.length / 2)));
  await assert.rejects(designFromLink(platformStudio(), '#design=not-a-design'));
  await assert.rejects(designFromLink(platformStudio(), '#spec={}'));
  assert.equal(hasDesign('#spec={}'), false);
});

test('portable design links do not depend on a cloud session that may later become private', async () => {
  const url = new URL(await designLink(platformStudio(), scene(), 'https://example.test/?session=shared-owner&project=private-owner&x=1'));
  assert.equal(url.searchParams.has('session'), false);
  assert.equal(url.searchParams.has('project'), false);
  assert.equal(url.searchParams.get('x'), '1');
  assert.ok(hasDesign(url.hash));
});
