import '../helpers/vite-imports';
import assert from 'node:assert/strict';
import test from 'node:test';
import { layoutNames } from '../../src/editor/presentation/compare-layouts';
import type { PlannerProposal } from '../../src/planner/domain/planner-proposal';

const idea = (title: string, capacities: Record<string, number>) => ({ title, metrics: { capacities } }) as unknown as PlannerProposal;

test('no two layouts of Auto design have one name: a taken name gives way to what the layout holds more of', () => {
  const best = { short: 20, shoes: 10, small: 30 };
  assert.deepEqual(layoutNames([idea('Best match', best), idea('Open & Simple', { ...best, shoes: 8 }), idea('Open & Simple', { ...best, shoes: 14, small: 32 }), idea('Open & Simple', best)], ['short', 'shoes', 'small']),
    ['Best match', 'Open & Simple', 'More room: Shoes', 'Layout 4']);
});
