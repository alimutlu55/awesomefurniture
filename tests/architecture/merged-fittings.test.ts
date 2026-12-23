// Kinds that were one thing under two names merged (C4, D4): the cutlery and pan drawers are drawers, the kitchen's open
// shelf (`niche`) is the shelf. A design saved before opens with the same boards, holes, fittings, steps, hardware list
// and fronts as develop built it (tests/fixtures/c4-merged-kinds.json), only the merged kinds' part names now its kind's
// ("Drawer front"), and saves in the new form, which opens the same again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { platformStudio } from '../../src/catalogue/domain/studio-context';
import { withMergedFittings } from '../../src/saving/infrastructure/serialization/merged-fittings';
import { FITTINGS } from '../../src/design/domain/wardrobe/fittings';
import { mergedKindsHash } from '../helpers/merged-kinds-built';

const known = platformStudio();
const { projectToScene } = createEditorMapper({ studioCtx: known });
const { parseProject, serializeProject } = createProjectCodec({ studioCtx: known });
const SAVED = JSON.parse(readFileSync('tests/fixtures/c4-merged-kinds.json', 'utf8')) as Record<string, { project: unknown; built: string }>;
const cases = Object.entries(SAVED).filter(([name]) => !name.startsWith('_'));

test('the merged kinds name the kinds merged into them, which are gone from the registry', () => {
  const drawer = FITTINGS.find(f => f.key === 'drawer')!, shelf = FITTINGS.find(f => f.key === 'shelf')!;
  assert.deepEqual([...('mergedKeys' in drawer ? drawer.mergedKeys : [])], ['cutlery', 'pan']);
  assert.deepEqual([...('mergedKeys' in shelf ? shelf.mergedKeys : [])], ['niche']);
  for (const gone of ['cutlery', 'pan', 'niche']) assert.ok(!FITTINGS.some(f => f.key === gone), gone);
  assert.ok(cases.some(([, c]) => /"cutlery"/.test(JSON.stringify(c.project))) && cases.some(([, c]) => /"niche"/.test(JSON.stringify(c.project))), 'cases hold each');
});

for (const [name, saved] of cases) test(`${name}: saved before the merge, opens with what develop built; saves in the new form`, () => {
  const scene = projectToScene(parseProject(structuredClone(saved.project)))!;
  assert.doesNotMatch(JSON.stringify(scene.wardrobes.map(w => w.state.secs)), /"(cutlery|pan|niche)"/, 'opened as the kinds they are now');
  assert.equal(mergedKindsHash(scene), saved.built, 'boards, holes, fittings, steps, hardware list and fronts as develop built them');
  const again = parseProject(JSON.parse(serializeProject(parseProject(structuredClone(saved.project)))));
  assert.equal(withMergedFittings(again), again, 'saved in the new form: nothing left to read');
  assert.equal(mergedKindsHash(projectToScene(again)!), saved.built, 'saved and opened again: the same');
});

test('a piece\'s own heights for merged kinds join its kind\'s: the lowest least, the highest most', () => {
  const doc = { wardrobes: [{ construction: { fittingHeightsMm: { cutlery: { min: 100, max: 220 }, pan: { min: 180, max: 400 }, drawer: { min: 150 } } }, sections: [] }] };
  const merged = withMergedFittings(doc) as typeof doc;
  assert.deepEqual(merged.wardrobes[0]!.construction.fittingHeightsMm, { drawer: { min: 100, max: 400 } });
  assert.equal(withMergedFittings(merged), merged);
});
