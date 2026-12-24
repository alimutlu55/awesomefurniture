import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parameterRegistry } from '../../src/furniture/domain/construction/parameter-registry';
import { PARAMETERS, param, parameter, parameterRange } from '../../src/furniture/domain/construction/parameters';
import { FITTING_HEIGHT_PARAMETERS } from '../../src/furniture/domain/construction/fitting-size-parameters';
import { HOOD_GAP_PARAMETERS } from '../../src/furniture/domain/construction/kitchen-parameters';
import { SIZE_LIMIT_PARAMETERS } from '../../src/furniture/domain/size-limit-parameters';
import { STARTING_PARAMETERS } from '../../src/furniture/domain/starting-size-parameters';
import { CONFIRMAT_ENTRY } from '../../src/catalogue/domain/hardware/hardware-registry';
import { parameterDesigns } from '../fixtures/parameter-designs';
import { wardrobe } from './rule-fixtures';
import { migrateKitchenDoors } from '../../src/furniture/domain/kitchen/kitchen-migration';
import { piecefronts } from '../../src/furniture/domain/drawings/fronts';

const pieces = [
  ['wardrobe', wardrobe({})],
  ['wardrobe-drawers', wardrobe({ secs: [[{ k: 'drawer', h: 20 }], [], [], [], [], []] })],
  // Saved designs as they open: a kitchen saved before units hung doors gets them (kitchen-migration.ts).
  ...Object.entries(parameterDesigns()).filter(([name]) => name.startsWith('unit:') || name.includes('-preset:')).map(([name, design]) => [name, migrateKitchenDoors(PLATFORM_STUDIO, design)] as const),
] as const;

// How high a hood hangs over a hob is no piece's own (hood-over-hob.test.ts).
const generated = new Set<string>([...HOOD_GAP_PARAMETERS, ...FITTING_HEIGHT_PARAMETERS, ...STARTING_PARAMETERS, ...SIZE_LIMIT_PARAMETERS].map(entry => entry.key));

test('the public range table narrows the old ranges and includes every new piece value', () => {
  const legacy = JSON.parse(readFileSync('tests/fixtures/parameter-baseline.json', 'utf8'));
  const table = Object.fromEntries(pieces.map(([name, design]) => [
    // B50's generated fitting heights are the entries' own limits (parameter-fitting-heights.test.ts checks them), and B15's
    // size limits the size kinds' own ranges (parameter-size-limits.test.ts).
    name, Object.fromEntries(PARAMETERS.filter(entry => entry.appliesTo(design, PLATFORM_STUDIO) && !generated.has(entry.key)).map(entry => {
      const { key } = entry;
      // B11 gave wardrobes and storage pieces a plinth height, and B13 a front thickness: their legacy entry was never a
      // range they had.
      const pieceOwn = (key === 'plinthHeight' || key === 'frontThickness') && design.product !== 'kitchen';
      // A piece with no front at all has no hinge or handle to bind its front's thickness. The laundry wall cupboard's legacy
      // range was its Shelves' door's: the Shelves are gone, and a unit starts open.
      const frontless = key === 'frontThickness' && !piecefronts(PLATFORM_STUDIO, design).fronts.length;
      const before = (pieceOwn || frontless ? undefined : legacy[name.startsWith('wardrobe') ? 'wardrobe:default' : name][key]?.range)
        ?? { min: entry.platform.min, max: entry.platform.max };
      const after = parameterRange(PLATFORM_STUDIO, design, key), value = param(PLATFORM_STUDIO, design, key);
      assert.ok(after.min >= before.min && after.max <= before.max, `${name} ${key}: range widened`);
      assert.ok(value >= after.min && value <= after.max, `${name} ${key}: initial value ${value} outside ${after.min}–${after.max}`);
      return [key, { before, after }];
    })),
  ]));
  assert.deepEqual(table, JSON.parse(readFileSync('tests/fixtures/parameter-limits.json', 'utf8')));
});

test('the connector caps wardrobe stock, and assignments refuse thicker boards', () => {
  const design = wardrobe({});
  assert.deepEqual(parameterRange(PLATFORM_STUDIO, design, 'carcassThickness'), { min: 18, max: 25, limitedBy: { max: 'confirmat' } });
  assert.equal(parameter('carcassThickness').assign!(design, 26, PLATFORM_STUDIO), null);
  assert.equal(parameter('shelfThickness').assign!(design, 26, PLATFORM_STUDIO), null);
});

test('conflicting hardware limits keep both entries and the empty range', () => {
  const entries = [{ ...CONFIRMAT_ENTRY, key: 'thick-only' as const,
    rules: { ...CONFIRMAT_ENTRY.rules, boardThicknessMm: { min: 30, max: 40, standard: [30] } } }, CONFIRMAT_ENTRY];
  const registry = parameterRegistry([parameter('carcassThickness')], () => entries);
  assert.deepEqual(registry.parameterRange(PLATFORM_STUDIO, wardrobe({}), 'carcassThickness'),
    { min: 30, max: 25, limitedBy: { min: 'thick-only', max: 'confirmat' } });
});
