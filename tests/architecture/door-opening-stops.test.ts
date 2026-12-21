import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_OFFER } from './platform-offer';
import { buildFromSpec } from '../../src/application/spec/build-from-spec';
import { createEditorMapper } from '../../src/application/projects/editor-mapper';
import { designInput } from '../../src/application/engine/engine-service';
import { placePieces } from '../../src/domain/drawings/room-pieces';
import { swing } from '../../src/domain/drawings/manufacturing-rules/swing';
import { hardwareList } from '../../src/domain/drawings/hardware-list';
import { makePlacedPiece } from '../../src/domain/make/make-parts';
import { STOP_90 } from '../../src/domain/wardrobe/hinges';
import { BUILT_IN_LAYOUTS } from '../../src/application/projects/built-in-layouts';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';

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
  const input = designInput(scene), pieces = placePieces(known, input);
  return { clashes: swing(known, input, pieces), pieces };
};

test('hinge stops survive saving, limit the affected doors and leave all machining unchanged', () => {
  const original = build(false), limited = build(true);
  assert.ok(original.clashes.length > 0);
  assert.deepEqual(limited.clashes, []);
  let count = 0, changed = 0;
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
      count += after.fittings.filter(f => f.kind === 'hinge' && f.boards[0] === index).length;
    });
  });
  assert.equal(changed, 2);
  assert.ok(count > 0);
  const rows = hardwareList(PLATFORM_STUDIO, limited.pieces).flatMap(page => page.rows);
  assert.equal(rows.filter(row => row[0] === STOP_90).reduce((n, row) => n + Number(row[2]), 0), count);
});

test('a stop cannot be fitted to a nonexistent leaf', () => {
  const result = buildFromSpec({ ...kitchen, kitchen: [{ unit: 'base', openingStops: ['0.0.8'] }] }, 'bad', { offer: PLATFORM_OFFER });
  assert.ok(!result.ok && result.problems.some(p => p.path.endsWith('.openingStops')));
});
