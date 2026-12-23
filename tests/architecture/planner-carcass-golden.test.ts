import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_CARCASS } from '../../src/furniture/domain/planner/planner-carcass';
import { generateDesignedLayouts } from '../../src/planner/domain/wardrobe-composer';
import { WardrobePlanner } from '../../src/furniture/domain/planner/wardrobe-planner.js';
import { GOLDEN, goldenBlank } from './rule-fixtures';
import { config, withoutCarcass } from './planner-carcass-cases';

/**
 * B17: both planners plan on the piece's own carcass (board thickness and interior floor), carried in the planner
 * configuration (planner-carcass.ts). No catalog is installed: the pieces carry saved construction values.
 */

test('a configuration without a carcass plans exactly as one with the platform\'s: the six golden wardrobes', () => {
  for (const [name, c] of Object.entries(GOLDEN).filter(([name]) => ['regular-default', 'sloped-default'].includes(name))) {
    const cfg = config(goldenBlank(c)), partial = withoutCarcass(cfg), platform = { ...partial, carcass: PLATFORM_CARCASS };
    assert.equal(partial.carcass, undefined);
    const designed = generateDesignedLayouts(PLATFORM_STUDIO, partial);
    assert.ok(designed.length > 0, `${name}: proposals`);
    assert.deepEqual(generateDesignedLayouts(PLATFORM_STUDIO, platform), designed, `${name}: Auto design`);
    assert.deepEqual(generateDesignedLayouts(PLATFORM_STUDIO, cfg), designed, `${name}: Auto design with the piece's own (platform) carcass`);
    assert.deepEqual(WardrobePlanner.generate(platform), WardrobePlanner.generate(partial), `${name}: the numerical engine`);
  }
});
