import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import test from 'node:test';
import { defineParameter } from '../../src/furniture/domain/construction/parameter-registry';
import { PARAMETERS, param, parameterRange } from '../../src/furniture/domain/construction/parameters';
import { fitPanelThickness } from '../../src/furniture/domain/make/panel-thickness';
import { shapeProblems } from '../../src/furniture/domain/wardrobe/shape/wardrobe-shape';
import { FURNITURE } from '../../src/furniture/domain/furniture';
import { FITTING_HEIGHT_PARAMETERS } from '../../src/furniture/domain/construction/fitting-size-parameters';
import { SIZE_LIMIT_PARAMETERS } from '../../src/furniture/domain/size-limit-parameters';
import { STARTING_SIZE_PARAMETERS } from '../../src/furniture/domain/starting-size-parameters';

// A value read at creation (B51: a preset's own size, where a wall unit hangs) has no assign: its creator reads it.
const entries = PARAMETERS.filter(entry => entry.levels.includes('business') && !entry.readAtCreation);
const generatedHeights = new Set<string>([...FITTING_HEIGHT_PARAMETERS, ...STARTING_SIZE_PARAMETERS, ...SIZE_LIMIT_PARAMETERS].map(entry => entry.key));
// A starting size (B51) is the piece's own size on its axis, never saved: the piece shows it, not `param`.
const startingAxis = new Map<string, 'w' | 'h' | 'd'>(STARTING_SIZE_PARAMETERS.map(entry => [entry.key, entry.key.endsWith('Width') ? 'w' : entry.key.endsWith('Height') ? 'h' : 'd']));

test('the business level requires an assignment', () => {
  for (const entry of entries) {
    assert.equal(typeof entry.assign, 'function', entry.key);
    const { assign: _assign, ...missing } = entry;
    assert.throws(() => defineParameter(missing), /the business level requires assign/);
  }
});

test('business parameters round-trip across each applicable new piece without mutating it', () => {
  for (const module of FURNITURE) {
    const design = module.newDesign(PLATFORM_STUDIO), before = structuredClone(design);
    for (const entry of entries.filter(entry => entry.appliesTo(design, PLATFORM_STUDIO))) {
      const { min, max } = parameterRange(PLATFORM_STUDIO, design, entry.key);
      const { step } = entry.platform;
      const middle = Number((Math.round((min + max) / (2 * step)) * step).toFixed(6));
      for (const value of [min, middle, max]) {
        const label = `${module.key} ${entry.key} = ${value}`;
        let reason: string | undefined;
        const updated = entry.assign!(design, value, PLATFORM_STUDIO, { onReject: r => { reason = r; } });
        // A fitting height (B50) that would leave an item of its kind in the new piece outside it is refused, not ranged
        // (the base unit's 74.4 cm cupboard under a 122.5 cm lowest height), and so is a size limit (B15) that would leave
        // the piece's own size outside it (a 200 cm wardrobe under a 600 cm narrowest width), and so is a starting size
        // (B51) the piece cannot take (a wardrobe 60 cm high, below the 180 its resize allows).
        if (!updated && reason === 'does-not-fit' && generatedHeights.has(entry.key)) continue;
        assert.ok(updated, label);
        assert.notStrictEqual(updated, design, label);
        const axis = startingAxis.get(entry.key);
        if (axis) assert.equal(Math.round(updated[axis] * 10), value, label);
        else assert.equal(param(PLATFORM_STUDIO, updated, entry.key), value, label);
        assert.deepEqual(design, before, label);
        for (const other of PARAMETERS) {
          if (other.key === entry.key) continue;
          // Shelves without a saved thickness follow the carcass stock; legacy whole-wardrobe carcass edits also size drawer walls,
          // and the doors of a whole-piece stock follow its carcass (as they always did; B13 made that the frontThickness value).
          // An end panel with no thickness of its own is the carcass board (B54's endPanelDefaultThickness fallback).
          // A top with no thickness of its own is a carcass board (make/top-parameters.ts).
          const followsCarcass = entry.key === 'carcassThickness'
            && (other.key === 'shelfThickness' || other.key === 'topThickness' || other.key === 'endPanelDefaultThickness'
              || (module.key === 'wardrobe' && other.key === 'drawerThickness')
              || (design.product !== 'kitchen' && other.key === 'frontThickness'));
          const expected = followsCarcass ? (other.unit === entry.unit ? value : value / 10) : param(PLATFORM_STUDIO, design, other.key);
          assert.equal(param(PLATFORM_STUDIO, updated, other.key), expected, `${label}: ${other.key}`);
        }
      }
    }
  }
});

test('a board stock too thick for the shape is refused without mutating the piece', () => {
  const wardrobe = FURNITURE.find(module => module.key === 'wardrobe')!.newDesign(PLATFORM_STUDIO);
  const shape = { template: 'custom' as const, top: [{ x: 0, y: 120 }, { x: 54.8, y: 120 }, { x: 54.8, y: 140 }, { x: 60, y: 140 }] };
  const design = { ...wardrobe, w: 60, h: 140, n: 1, shape };
  assert.deepEqual(shapeProblems(shape, design.w, 1.8), []);
  assert.ok(shapeProblems(shape, design.w, 2.8).length);
  const before = structuredClone(design);
  const thicker = { ...structuredClone(design), construction: { joints: 'confirmat' as const, back: 'grooved' as const, panelThicknessMm: 28 } };
  assert.equal(fitPanelThickness(PLATFORM_STUDIO, design, thicker), null);
  assert.deepEqual(design, before);
});

test('18 mm shelves are an explicit override when the carcass stock is thicker', () => {
  const wardrobe = FURNITURE.find(module => module.key === 'wardrobe')!.newDesign(PLATFORM_STUDIO);
  const carcass = entries.find(entry => entry.key === 'carcassThickness')!;
  const shelf = entries.find(entry => entry.key === 'shelfThickness')!;
  for (const stock of [19, 25]) {
    const design = carcass.assign!(wardrobe, stock, PLATFORM_STUDIO);
    assert.ok(design);
    for (const value of [18, stock, 24]) {
      const updated = shelf.assign!(design, value, PLATFORM_STUDIO);
      assert.ok(updated);
      assert.equal(param(PLATFORM_STUDIO, updated, 'shelfThickness'), value);
      assert.equal(param(PLATFORM_STUDIO, updated, 'carcassThickness'), stock);
      assert.equal(updated.construction?.shelfThicknessMm, value === stock ? undefined : value);
    }
  }
});
