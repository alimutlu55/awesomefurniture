import { PLATFORM_OFFER } from '../tests/architecture/platform-offer.ts';
import { buildStarterDesign } from '../src/application/projects/build-starter-design.ts';
import { starterLayouts } from '../src/application/projects/starter-layouts.ts';
import { projectToScene } from '../src/application/projects/editor-mapper.ts';
import { designInput } from '../src/application/engine/engine-service.ts';
import { buildModel } from '../src/domain/engine/build-model.ts';
import { evaluate, RULE_PACKS } from '../src/domain/engine/rules/rule-packs.ts';
import { makeReport } from '../src/application/spec/make-report.ts';
import { deserializeProject, serializeProject } from '../src/infrastructure/serialization/project-codec.ts';
import { parseDesignSpec } from '../src/infrastructure/serialization/design-spec-codec.ts';
import { platformKnownItems } from '../src/domain/catalog/known-items.ts';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';

const rooms = starterLayouts(PLATFORM_OFFER, true);
assert.equal(rooms.length, 78);
let pieces = 0;
assert.deepEqual(rooms.map(r => r.id), PLATFORM_OFFER.roomTemplates.map(r => r.id));
const known = platformKnownItems();
for (const { id, label, item } of rooms) {
  assert.ok(existsSync(new URL('../public/onboarding/' + id + '.jpg', import.meta.url)), id);
  parseDesignSpec(item.spec, known);
  const design = buildStarterDesign({ kind:'room', room:id }, 'check', PLATFORM_OFFER);
  assert.ok(design?.studio && design.name === label, id);
  const count = (item.spec.kitchen?.length ?? 0) + (item.spec.wardrobes?.length ?? 0);
  assert.ok(count > 0, id);
  assert.equal(design.wardrobes.length, count, id);
  if (process.argv.includes('--make')) {
    const scene = projectToScene(deserializeProject(serializeProject(design, known), known), platformKnownItems());
    const report = makeReport(scene, platformKnownItems());
    assert.ok(report.pieces.length, id);
    pieces += report.pieces.length;
    const { findings } = evaluate(buildModel(designInput(scene), known), known, RULE_PACKS);
    const issues = findings.filter(f => f.severity === 'blocking' || f.severity === 'warning');
    assert.deepEqual(issues.map(f => f.title), [], id);
    for (const piece of report.pieces) {
      assert.deepEqual(piece.defects, [], id + ' / ' + piece.name);
      assert.ok(piece.buildable, id);
    }
  }
}
console.log('Verified', rooms.length, 'editable layouts and previews');
if (pieces) console.log('Verified', pieces, 'manufacturable pieces');
