import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import test from 'node:test';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { fieldChoices } from '../../src/catalogue/domain/construction/field-choices';
import { PARAMETERS, applies, param, parameterRange, type ParameterKey } from '../../src/furniture/domain/construction/parameters';
import { FURNITURE } from '../../src/furniture/domain/furniture';

/** B76: what an editor field offers, from the piece's limit. The platform's case is today's field exactly. */
test('a range keeps its ends and does not widen to a saved value outside it', () => {
  const limit = { kind: 'range', min: 10, max: 16, step: .1 } as const;
  assert.deepEqual(fieldChoices(limit, 20), { kind: 'range', min: 10, max: 16, title: '', disabled: false });
  assert.deepEqual(fieldChoices({ ...limit, limitedBy: { min: 'A', max: 'A' } }, 12), { kind: 'range', min: 10, max: 16, title: 'Limited by A', disabled: false });
  assert.deepEqual(fieldChoices({ ...limit, min: 3, max: 2, limitedBy: { min: 'A', max: 'B' } }, 2),
    { kind: 'range', min: 3, max: 2, title: 'No buildable thickness (A, B)', disabled: true });
});

test('a list adds a saved value it does not allow, in order; an empty list is disabled', () => {
  const limit = { kind: 'list', values: [1.8, 2.5] } as const;
  assert.deepEqual(fieldChoices(limit, 1.8), { kind: 'list', values: [1.8, 2.5], title: '', disabled: false });
  assert.deepEqual(fieldChoices(limit, 2.0), { kind: 'list', values: [1.8, 2.0, 2.5], title: '', disabled: false });
  assert.deepEqual(fieldChoices(limit, 3), { kind: 'list', values: [1.8, 2.5, 3], title: '', disabled: false });
  assert.deepEqual(fieldChoices({ kind: 'list', values: [], limitedBy: { max: 'H' } }, 2),
    { kind: 'list', values: [2], title: 'No buildable thickness (H)', disabled: true });
});

/** Today's fields (before B76): ends, title and disabled state from `parameterRange`. */
const today = (design: Parameters<typeof parameterRange>[1], key: ParameterKey) => {
  const range = parameterRange(PLATFORM_STUDIO, design, key);
  const entries = [...new Set([range.limitedBy?.min, range.limitedBy?.max].filter(Boolean))].join(', ');
  const disabled = range.min > range.max;
  return { kind: 'range', min: range.min, max: range.max, title: disabled ? `No buildable thickness (${entries})` : entries ? `Limited by ${entries}` : '', disabled };
};

test('on the platform every field shows what it shows today, on every new design of every kind', () => {
  const limits = studioContext(platformCatalog()).limits;
  // The kitchen fields (every length parameter with a field) and the wardrobe's board stock fields.
  const fields = PARAMETERS.filter(p => p.field && (p.measure === 'length' || p.key === 'carcassThickness' || p.key === 'shelfThickness'));
  assert.ok(fields.some(p => p.key === 'plinthHeight') && fields.some(p => p.key === 'carcassThickness'));
  let compared = 0;
  for (const entry of fields) for (const module of FURNITURE) for (const design of module.newDesigns(PLATFORM_STUDIO)) {
    if (!applies(PLATFORM_STUDIO, design, entry.key) && entry.measure === 'length') continue;
    const value = entry.measure === 'length' ? param(PLATFORM_STUDIO, design, entry.key) : 0;
    assert.deepEqual(fieldChoices(limits.limitFor(PLATFORM_STUDIO, entry.key, design), value), today(design, entry.key), `${entry.key} on a new ${module.key}`);
    compared++;
  }
  assert.ok(compared > fields.length, `${compared} comparisons`);
});
