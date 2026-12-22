import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_OFFER } from './platform-offer';
import { roomFaults } from '../helpers/room-manners';
import { buildFromSpec } from '../../src/application/spec/build-from-spec';
import { createEditorMapper } from '../../src/application/projects/editor-mapper';
import { designInput } from '../../src/application/engine/engine-service';
import { BUILT_IN_LAYOUTS } from '../../src/application/projects/built-in-layouts';
import { buildModel } from '../../src/domain/engine/build-model';
import { evaluate, RULE_PACKS } from '../../src/domain/engine/rules/rule-packs';
import type { DesignSpec } from '../../src/domain/spec/design-spec';

/** The gallery's rooms, as a person opens them: every one is held to the same by `npm run check:starters`. */
const { projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
function faults(spec: DesignSpec): string[] {
  const built = buildFromSpec(spec, 'room', { offer: PLATFORM_OFFER });
  assert.ok(built.ok, JSON.stringify(!built.ok && built.problems));
  const scene = projectToScene(built.project)!;
  return roomFaults(PLATFORM_STUDIO, scene.wardrobes, evaluate(PLATFORM_STUDIO, buildModel(PLATFORM_STUDIO, designInput(scene)), RULE_PACKS).findings);
}
/** A gallery room as it was before it was put right: `undo` takes away what does so. */
function before(room: keyof typeof BUILT_IN_LAYOUTS, undo: (text: string) => string): DesignSpec {
  const text = JSON.stringify(BUILT_IN_LAYOUTS[room]), old = undo(text);
  assert.notEqual(old, text, room);
  return JSON.parse(old);
}

test('a room of the gallery has doors alike, knee room under its desk, heights for who uses it and room to stand', () => {
  for (const room of ['home-office', 'kids-corner-room', 'under-stairs-drawers-room'] as const) assert.deepEqual(faults(BUILT_IN_LAYOUTS[room]), [], room);
});

test('uneven doors, a floor board under a desk, a rail over a child and too little room to stand are each found', () => {
  const office = faults(before('home-office', text => text.replace('{"do":"equal-doors"}', '').replace(',"floor":"open"', '')));
  assert.equal(office.length, 2);
  assert.match(office[0]!, /not equally wide/);
  assert.match(office[1]!, /section 3 is sat at/);
  const kids = faults(before('kids-corner-room', text => text.replace('"height":120', '"height":95')));
  assert.ok(kids.some(fault => /rail .* out of reach/.test(fault)), kids.join());
  const stairs = faults(before('under-stairs-drawers-room', text => text.replace('"depth":150', '"depth":130').replace('"from":45', '"from":25')));
  assert.equal(stairs.length, 1);
  assert.match(stairs[0]!, /^70 cm between/);
});
