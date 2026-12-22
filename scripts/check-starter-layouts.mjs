import { PLATFORM_OFFER } from '../tests/architecture/platform-offer.ts';
import { buildStarterDesign } from '../src/application/projects/build-starter-design.ts';
import { starterLayouts } from '../src/application/projects/starter-layouts.ts';
import { createEditorMapper } from '../src/application/projects/editor-mapper.ts';
import { designInput } from '../src/application/engine/engine-service.ts';
import { buildModel } from '../src/domain/engine/build-model.ts';
import { evaluate, RULE_PACKS } from '../src/domain/engine/rules/rule-packs.ts';
import { createMakeReport } from '../src/application/spec/make-report.ts';
import { createProjectCodec } from '../src/infrastructure/serialization/project-codec.ts';
import { createDesignSpecCodec } from '../src/infrastructure/serialization/design-spec-codec.ts';
import { platformStudio } from '../src/domain/catalog/studio-context.ts';
import { doubledBoards } from '../tests/helpers/doubled-boards.ts';
import { roomFaults } from '../tests/helpers/room-manners.ts';
import { buildFromSpec } from '../src/application/spec/build-from-spec.ts';
import { FURNITURE_SETS } from '../src/domain/sets/furniture-sets.ts';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';

/** Rooms the planning rules (domain/practice) still say something of: loose furniture stands close to a cabinet's front.
 * They can be built. This list may only shrink: move the furniture in the room, then take the room out of here. */
const PLANNING_DEBT = {};
/** The pieces whose doors stay unequal, by room and the piece's number, with why. May only shrink too. */
const UNEVEN_DOORS = {
  'under-stairs-room': { 1: 'two doors of its last section, under the slope, meet on a loose upright: stood where equal doors would meet, it no longer parts them' },
};
const rooms = starterLayouts(PLATFORM_OFFER, true);
assert.equal(rooms.length, 78);
let pieces = 0;
assert.deepEqual(rooms.map(r => r.id), PLATFORM_OFFER.roomTemplates.map(r => r.id));
const studioCtx = platformStudio();
const { parseDesignSpec } = createDesignSpecCodec({ studioCtx });
const { deserializeProject, serializeProject } = createProjectCodec({ studioCtx });
for (const { id, label, item } of rooms) {
  assert.ok(existsSync(new URL('../public/onboarding/' + id + '.jpg', import.meta.url)), id);
  parseDesignSpec(item.spec);
  const design = buildStarterDesign({ kind:'room', room:id }, 'check', PLATFORM_OFFER);
  assert.ok(design?.studio && design.name === label, id);
  const count = (item.spec.kitchen?.length ?? 0) + (item.spec.wardrobes?.length ?? 0);
  assert.ok(count > 0, id);
  assert.equal(design.wardrobes.length, count, id);
  if (process.argv.includes('--make')) {
    const scene = createEditorMapper({ studioCtx: platformStudio() }).projectToScene(deserializeProject(serializeProject(design)));
    const report = createMakeReport({ studioCtx: platformStudio() }).makeReport(scene);
    assert.ok(report.pieces.length, id);
    for (const piece of scene.wardrobes) assert.deepEqual(doubledBoards(studioCtx, piece.state), [], id + ' / ' + piece.name);
    pieces += report.pieces.length;
    const { findings } = evaluate(studioCtx, buildModel(studioCtx, designInput(scene)), RULE_PACKS);
    // Advice too, where a room the app lays out itself ought to give none: comfort, and room to walk past.
    assert.deepEqual(roomFaults(studioCtx, scene.wardrobes, findings, UNEVEN_DOORS[id]), [], id);
    const issues = findings.filter(f => f.severity === 'blocking' || f.severity === 'warning');
    const planning = issues.filter(f => f.pack === 'practice');
    assert.deepEqual(issues.filter(f => f.pack !== 'practice').map(f => f.title), [], id);
    assert.equal(planning.length, PLANNING_DEBT[id] ?? 0, id + ': ' + planning.map(f => f.title).join('; '));
    for (const piece of report.pieces) {
      assert.deepEqual(piece.defects, [], id + ' / ' + piece.name);
      assert.ok(piece.buildable, id);
    }
  }
}
console.log('Verified', rooms.length, 'editable layouts and previews');
if (pieces) console.log('Verified', pieces, 'manufacturable pieces');

/** A set stands in a person's own room, so it is held to the same manners alone, in a room any set fits. Its kitchen
 * cabinets arrive empty, for the person to fill: what the planning rules say of that is not a fault of the set. */
if (process.argv.includes('--make')) {
  const room = { width: 900, depth: 700, height: 260 }, { projectToScene } = createEditorMapper({ studioCtx });
  for (const { id } of FURNITURE_SETS) {
    const built = buildFromSpec(parseDesignSpec({ specVersion: 1, room, sets: [{ set: id, against: 1, from: 0 }] }), 'check', { offer: PLATFORM_OFFER });
    assert.ok(built.ok, id);
    const scene = projectToScene(built.project), { findings } = evaluate(studioCtx, buildModel(studioCtx, designInput(scene)), RULE_PACKS);
    assert.deepEqual(roomFaults(studioCtx, scene.wardrobes, findings), [], id);
    assert.deepEqual(findings.filter(f => (f.severity === 'blocking' || f.severity === 'warning') && f.pack !== 'practice').map(f => f.title), [], id);
  }
  console.log('Verified', FURNITURE_SETS.length, 'furniture sets on their own');
}
