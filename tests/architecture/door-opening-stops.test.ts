import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_OFFER } from './platform-offer';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { drawingInputOf } from '../../src/layout/application/scene-input';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { swing } from '../../src/checks/domain/drawings/manufacturing-rules/swing';
import { hardwareList } from '../../src/build/domain/drawings/hardware-list';
import { makePlacedPiece } from '../../src/build/domain/make-parts';
import { STOP_90 } from '../../src/furniture/domain/wardrobe/hinges';
import { BUILT_IN_LAYOUTS } from '../../src/ideas/application/projects/built-in-layouts';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';

const kitchen = BUILT_IN_LAYOUTS['kitchen-one-wall'];
const build = (stopped: boolean) => {
  const spec = stopped ? kitchen : { ...kitchen, kitchen: kitchen.kitchen!.map(({ openingStops, ...unit }) => unit) };
  const built = buildFromSpec(spec, 'stops', { offer: PLATFORM_OFFER });
  assert.ok(built.ok);
  const known = PLATFORM_OFFER.studioCtx;
  const { projectToScene } = createEditorMapper({ studioCtx: known });
  const { deserializeProject, serializeProject } = createProjectCodec({ studioCtx: known });
  const saved = deserializeProject(serializeProject(built.project));
  const scene = projectToScene(saved);
  assert.ok(scene);
  const input = drawingInputOf(scene), pieces = placePieces(known, input);
  return { clashes: swing(known, input, pieces), pieces };
};

// Two stops are set by hand here. The door by the wall is stopped there without one (door-beside-wall.test.ts), so taking
// both off lets one door swing on: the one beside the deeper piece.
test('hinge stops survive saving, limit the affected doors and leave all machining unchanged', () => {
  const original = build(false), limited = build(true);
  assert.ok(original.clashes.length > 0);
  assert.deepEqual(limited.clashes, []);
  let changed = 0;
  limited.pieces.forEach((piece, i) => {
    const before = makePlacedPiece(PLATFORM_STUDIO, original.pieces[i]!, original.pieces);
    const after = makePlacedPiece(PLATFORM_STUDIO, piece, limited.pieces);
    assert.deepEqual(after?.boards, before?.boards);
    assert.deepEqual(after?.holes, before?.holes);
    after?.motions.forEach((motion, index) => {
      const was = before?.motions[index];
      if (motion?.kind !== 'swing' || was?.kind !== 'swing' || was.angle === motion.angle) return;
      assert.equal(motion.angle, Math.PI / 2);
      assert.ok(was.angle > motion.angle);
      changed++;
    });
  });
  assert.equal(changed, 1);
  // A stop on each hinge of every door that opens square, whoever stopped it.
  const stops = limited.pieces.map(piece => makePlacedPiece(PLATFORM_STUDIO, piece, limited.pieces)?.fittings.filter(f => f.kind === 'hinge' && f.size?.endsWith(STOP_90)).length ?? 0).reduce((a, b) => a + b, 0);
  assert.ok(stops > 0);
  const rows = hardwareList(PLATFORM_STUDIO, limited.pieces).flatMap(page => page.rows);
  assert.equal(rows.filter(row => row[0] === STOP_90).reduce((n, row) => n + Number(row[2]), 0), stops);
});

test('a stop cannot be fitted to a nonexistent leaf', () => {
  const result = buildFromSpec({ ...kitchen, kitchen: [{ unit: 'base', openingStops: ['0.0.8'] }] }, 'bad', { offer: PLATFORM_OFFER });
  assert.ok(!result.ok && result.problems.some(p => p.path.endsWith('.openingStops')));
});
