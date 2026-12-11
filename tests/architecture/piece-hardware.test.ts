import '../helpers/install-platform';
import assert from 'node:assert/strict';
import test from 'node:test';
import { hardware } from '../../src/domain/hardware/hardware-registry';
import { pieceHardware } from '../../src/domain/hardware/piece-hardware';
import { makePiece } from '../../src/domain/make/make-parts';
import { constructionOf, JOINT_SYSTEMS } from '../../src/domain/make/make-construction';
import { constructionCases } from './construction-cases';
import { alone, goldenWardrobes, wardrobe } from './rule-fixtures';

test('piece hardware includes the registered entries on Make’s buy list', () => {
  for (const [name, design] of [...constructionCases, ...goldenWardrobes()]) {
    for (const joints of JOINT_SYSTEMS) {
      const configured = { ...design, construction: { ...constructionOf(design), joints } };
      const buy = makePiece(alone(configured), 1)?.buy ?? [];
      const entries = new Set(pieceHardware(configured).map(entry => entry.key));
      for (const line of buy) {
        if (!hardware(line.kind)?.rules.boardThicknessMm) continue;
        assert.ok(entries.has(line.kind), `${name}, ${joints}: ${line.kind}`);
      }
    }
  }
});

test('piece hardware follows the connector, fittings and door material', () => {
  const keys = (design: Parameters<typeof pieceHardware>[0]) => pieceHardware(design).map(entry => entry.key);
  assert.ok(keys(wardrobe({})).includes('confirmat'));
  assert.ok(keys(wardrobe({ construction: { joints: 'dowel', back: 'nailed' } })).includes('dowel'));
  assert.ok(keys(wardrobe({ secs: [[{ k: 'drawer', h: 20 }]] })).includes('runner'));
  assert.ok(keys(wardrobe({ doors: 'hinged' })).includes('hinge'));
  assert.ok(!keys(wardrobe({ doors: 'glass' })).includes('hinge'));
});
