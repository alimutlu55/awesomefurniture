import '../helpers/install-platform';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import baseline from '../../scripts/architecture-baseline.json';
import fixedConstants from '../../scripts/fixed-constants.json';
import { createEditorState } from '../../src/application/projects/editor-state';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { bayClearHeights } from '../../src/domain/planner/bay-ceilings';
import { PLATFORM_CARCASS, interiorHeightOf, plannerCarcass } from '../../src/domain/planner/planner-carcass';
import { generateDesignedLayouts } from '../../src/domain/planner/wardrobe-composer';
import { WardrobePlanner } from '../../src/domain/planner/wardrobe-planner.js';
import { interiorFloorOf } from '../../src/domain/wardrobe/carcass';
import { GOLDEN, goldenBlank } from './rule-fixtures';
import { blank19, ceilingMargins, config, firstProposal, liveIssues, platformPort, verify, withoutCarcass } from './planner-carcass-cases';

/**
 * B17: both planners plan on the piece's own carcass (board thickness and interior floor), carried in the planner
 * configuration (planner-carcass.ts). No catalog is installed: the pieces carry saved construction values.
 */

test('the configuration carries the piece\'s carcass; a public wardrobe plans on 1.8 cm and 9.8 cm', () => {
  const cfg = config(createEditorState(platformPort));
  assert.deepEqual(cfg.carcass, { panel: 1.8, shelf: 1.8, floor: 9.8 });
  assert.deepEqual(PLATFORM_CARCASS, { panel: 1.8, shelf: 1.8, floor: 9.8 });
  assert.equal(interiorHeightOf({ h: 230 }), 230 - 9.8 - 1.8);
  const piece = blank19(200, 230, 60, 12);
  assert.deepEqual(config(piece).carcass, plannerCarcass(piece));
  assert.deepEqual(plannerCarcass(piece), { panel: 1.9, shelf: 1.9, floor: 13.9 });
  assert.deepEqual(plannerCarcass(blank19(200, 230, 60, 12, undefined, 25)), { panel: 1.9, shelf: 2.5, floor: 13.9 });
});

test('a configuration without a carcass plans exactly as one with the platform\'s: the six golden wardrobes', () => {
  for (const [name, c] of Object.entries(GOLDEN)) {
    const cfg = config(goldenBlank(c)), partial = withoutCarcass(cfg), platform = { ...partial, carcass: PLATFORM_CARCASS };
    assert.equal(partial.carcass, undefined);
    const designed = generateDesignedLayouts(partial);
    assert.ok(designed.length > 0, `${name}: proposals`);
    assert.deepEqual(generateDesignedLayouts(platform), designed, `${name}: Auto design`);
    assert.deepEqual(generateDesignedLayouts(cfg), designed, `${name}: Auto design with the piece's own (platform) carcass`);
    assert.deepEqual(WardrobePlanner.generate(platform), WardrobePlanner.generate(partial), `${name}: the numerical engine`);
  }
});

test('19 mm board on a 12 cm plinth: Auto design plans 60 to 300 cm, and each first proposal passes the live check and verifyPiece', () => {
  for (let w = 60; w <= 300; w += 20) {
    const made = firstProposal(() => blank19(w, 230, 60, 12));
    assert.ok(made, `${w} × 230 × 60: Auto design proposes something`);
    const { design } = made!;
    assert.deepEqual(liveIssues(design), [], `${w} × 230 × 60: live check`);
    assert.ok(ceilingMargins(design).every(m => m >= -.05), `${w} × 230 × 60: under the top board (${ceilingMargins(design).map(m => m.toFixed(2))})`);
    assert.deepEqual(verify(design), [], `${w} × 230 × 60: verifyPiece`);
  }
});

test('raised plinths (15 and 25 cm): no fitting rises above the clear interior of its bay', () => {
  for (const plinth of [15, 25]) {
    const { design } = firstProposal(() => blank19(200, 230, 60, plinth))!;
    assert.equal(interiorFloorOf(design), plinth + 1.9);
    const margins = ceilingMargins(design);
    // interiorFloor + stack height ≤ h − panel (+ 0.05): on the base this failed by 7.2 and 17.2 cm.
    margins.forEach((m, i) => assert.ok(m >= -.05, `${plinth} cm plinth, bay ${i + 1}: tallest fitting ${(-m).toFixed(2)} cm above the top board`));
    assert.deepEqual(liveIssues(design), [], `${plinth} cm plinth: live check`);
  }
});

test('a sloped wardrobe on a 15 cm plinth keeps every bay under its top, measured from the piece\'s floor', () => {
  const make = () => blank19(200, 230, 60, 15, 'sloped');
  const cfg = config(make()), floor = interiorFloorOf(make());
  assert.deepEqual(cfg.carcass, { panel: 1.9, shelf: 1.9, floor: 16.9 });
  // bayClearHeights measures from the configuration's floor, 7.1 cm above the platform's 9.8: each bay's clear height is
  // that much lower (within a millimetre: the thicker boards also move each bay 1 mm per board along the slope).
  const widths = createWardrobeGeometry(make).widths(), own = bayClearHeights(cfg, widths)!, platform = bayClearHeights(withoutCarcass(cfg), widths)!;
  own.forEach((h, i) => assert.ok(Math.abs(platform[i]! - h - (floor - 9.8) * 10) < 1, `bay ${i + 1}: ${h} mm against ${platform[i]} mm`));
  const { design } = firstProposal(make)!;
  const g = createWardrobeGeometry(() => design), clear = bayClearHeights(config(design), g.widths())!;
  for (let i = 0; i < design.n; i++) {
    const top = Math.max(0, ...g.computeLayout(i).map(q => q.relY1));
    assert.ok(top <= clear[i]! / 10 + .05, `bay ${i + 1}: stack ${top.toFixed(2)} cm under the clear ${(clear[i]! / 10).toFixed(2)} cm`);
  }
  assert.deepEqual(liveIssues(design), []);
});

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sources(path) : /\.(ts|js|mjs|cjs)$/.test(name) ? [path] : [];
  });
}

test('PANEL and PLINTH are retired: nowhere in src, and no guard entry is left for them', () => {
  const left = sources('src').filter(file => /\b(PANEL|PLINTH)\b/.test(readFileSync(file, 'utf8')));
  assert.deepEqual(left, []);
  assert.doesNotMatch(readFileSync('scripts/architecture/constant-uses.mjs', 'utf8'), /\b(PANEL|PLINTH)\b/);
  for (const [file, counts] of Object.entries(baseline.constantUses)) assert.ok(!('PANEL' in counts) && !('PLINTH' in counts), file);
  for (const [file, names] of Object.entries(fixedConstants as Record<string, Record<string, unknown>>)) {
    assert.ok(!('PANEL' in names) && !('PLINTH' in names), file);
    assert.ok(!JSON.stringify(names).includes('"B17"'), `${file}: no planned B17 entry`);
  }
});
