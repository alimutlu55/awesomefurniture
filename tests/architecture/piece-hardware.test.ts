import { constructionOf } from '../../src/catalogue/domain/make/saved-construction';
import { JOINT_SYSTEMS } from '../../src/catalogue/domain/construction/joint-methods';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import test from 'node:test';
import { hardware } from '../../src/catalogue/domain/hardware/hardware-registry';
import { pieceHardware } from '../../src/furniture/domain/hardware/piece-hardware';
import { makePiece } from '../../src/build/domain/make-parts';
import { constructionCases } from './construction-cases';
import { alone, goldenWardrobes, wardrobe } from './rule-fixtures';

test('piece hardware includes the registered entries on Make’s buy list', () => {
  for (const [name, design] of [...constructionCases, ...goldenWardrobes()]) {
    for (const joints of JOINT_SYSTEMS) {
      const configured = { ...design, construction: { ...constructionOf(design), joints } };
      const buy = makePiece(PLATFORM_STUDIO, alone(configured), 1)?.buy ?? [];
      const entries = new Set(pieceHardware(PLATFORM_STUDIO, configured).map(entry => entry.key));
      for (const line of buy) {
        if (!hardware(line.kind)?.rules.boardThicknessMm) continue;
        // A pane of glass or mirror hangs on the clamp hinge, which bores and binds no board: pieceHardware leaves it out
        // (the glass-door assertion below; hingeRecords too). The first platform pieces with glass doors are the display
        // and drinks cabinets and the mirror cabinet.
        const variant = hardware(line.kind)?.variants?.find(v => v.key === (line as { item?: string }).item) as { cup?: unknown } | undefined;
        if (variant && variant.cup === null) continue;
        assert.ok(entries.has(line.kind), `${name}, ${joints}: ${line.kind}`);
      }
    }
  }
});

test('piece hardware follows the connector, fittings and door material', () => {
  const keys = (design: Parameters<typeof pieceHardware>[1]) => pieceHardware(PLATFORM_STUDIO, design).map(entry => entry.key);
  assert.ok(keys(wardrobe({})).includes('confirmat'));
  assert.ok(keys(wardrobe({ construction: { joints: 'dowel', back: 'nailed' } })).includes('dowel'));
  assert.ok(keys(wardrobe({ secs: [[{ k: 'drawer', h: 20 }]] })).includes('runner'));
  assert.ok(keys(wardrobe({ doors: 'hinged' })).includes('hinge'));
  assert.ok(!keys(wardrobe({ doors: 'glass' })).includes('hinge'));
});
