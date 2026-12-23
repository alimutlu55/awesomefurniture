import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_OFFER as offer } from './platform-offer';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { previewRefit } from '../../src/ideas/application/commands/preview-refit';
import { generateDesignedLayouts } from '../../src/planner/domain/wardrobe-composer';
import { spaceSpec, personaBelongings, space } from '../../src/website/presentation/experience/spaces';
import { shortlist } from '../../src/editor/presentation/compare-layouts';
const { projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });

test('a blocked 240 to 180 cm resize offers a valid plan without changing the saved design', async () => {
  const spec = spaceSpec(space('bedroom'), personaBelongings('lover'));
  const built = buildFromSpec(spec, 'resize', { offer });
  assert.ok(built.ok);
  const scene = projectToScene(built.project)!;
  const probe = structuredClone(scene);
  assert.equal(createSceneCommands(() => probe,{ studioCtx:offer.studioCtx }).setCabinetSize('w',180,false), false);
  const snapshot = structuredClone(scene);
  const resized = await previewRefit(scene,180,offer,async cfg => {
    const ideas = generateDesignedLayouts(PLATFORM_STUDIO, cfg);
    const ranks = shortlist(ideas,['short','long']);
    assert.equal(ranks.size,Math.min(3,ideas.length));
    assert.ok(ranks.has(0));
    return ideas;
  });
  assert.ok(resized);
  assert.equal(resized.wardrobes[0]!.state.w,180);
  assert.deepEqual(resized.wardrobes[0]!.state.profile.needs,scene.wardrobes[0]!.state.profile.needs);
  assert.deepEqual(resized.studio,scene.studio);
  assert.equal(await previewRefit(scene,180,offer,async () => []), null);
  assert.equal(await previewRefit(scene,5,offer,async () => []), null);
  assert.deepEqual(scene,snapshot);
});
