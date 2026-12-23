import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands.js';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { WardrobePlanner } from '../../src/furniture/domain/planner/wardrobe-planner.js';
import { plannerMin } from '../../src/design/domain/wardrobe/fittings';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { pieceOf } from '../helpers/worked';
import { chooseInside } from '../../src/editing/application/projects/editor-scene';
const platform = studioContext(platformCatalog());

// A 120 cm wardrobe with one shelf board; the space above it is `above` cm tall (interior 218.4 cm, board 1.8 cm).
function wardrobeWithSpace(above: number) {
  const design: any = { w: 120, h: 230, d: 60, n: 1, wt: [100, 100, 100, 100, 100, 100], secs: [[], [], [], [], [], []], dividers: [], fin: 'Oak', doors: 'none',
    profile: { longDrop: 160, reach: 185, allowLift: false, needs: {}, upper: 'auto', drawers: 'auto', density: 'comfort', growth: 15, accessible: false } };
  const events: string[] = [], piece = pieceOf(design), commands: any = createDesignCommands(PLATFORM_STUDIO, () => piece, { report: (m: string) => events.push(m) } as any, { fittings: undefined, items: platform, limits: platform.limits });
  commands.addShelfBoard();
  design.dividers[0].y = 218.4 - above - .9;
  const space = createWardrobeGeometry(PLATFORM_STUDIO, () => design).sectionSpaces(0).at(-1)!;
  assert.ok(Math.abs(space.h - above) < .01);
  chooseInside(piece, { space: { i: 0, x: (space.x0! + space.x1!) / 2, y: (space.y0 + space.y1) / 2 } });
  return { design, piece, events, commands };
}

test('a hanging rail goes by hand into a 96.7 cm space (shirts need about 90 cm)', () => {
  const { design, events, commands } = wardrobeWithSpace(96.7);
  commands.addMod('short');
  assert.deepEqual(events, []);
  assert.equal(design.secs[0].length, 1);
  assert.equal(design.secs[0][0].k, 'short');
  assert.ok(Math.abs(design.secs[0][0].h - 96.7) < .01);
});

test('a space too low for a hanging rail says what it needs and what it has', () => {
  const { design, events, commands } = wardrobeWithSpace(85);
  commands.addMod('short');
  assert.equal(design.secs[0].length, 0);
  assert.deepEqual(events, ['Hanging rail needs 90 cm of height; this space is 85 cm']);
});

test('a space too narrow for a hanging rail says so, not the height', () => {
  const { design, piece, events, commands } = wardrobeWithSpace(110);
  design.dividers.push({ i: 0, orientation: 'vertical', x: 40, y0: design.dividers[0].y + 1.8, y1: 218.4 });
  chooseInside(piece, { space: { i: 0, x: 20, y: 200 } });
  commands.addMod('short');
  assert.match(events[0] ?? '', /^Hanging rail needs 45 cm of width; this space is [\d.]+ cm$/);
});

test('Auto design still plans short hanging from 100 cm, and counts a shorter one put in by hand', () => {
  assert.equal(plannerMin('short'), 100);
  const cfg: any = { w: 120, h: 230, d: 60, needs: { short: 20 } };
  const bay = (h: number) => WardrobePlanner.analyze({ sections: [{ width: 120, items: [{ k: 'short', h, purpose: 'short' }] }] } as any, cfg) as any;
  assert.equal(bay(95).capacities.short, bay(100).capacities.short);
  assert.ok(!bay(95).errors.some((e: string) => /fitting height is invalid/.test(e)));
  assert.ok(bay(85).errors.some((e: string) => /fitting height is invalid/.test(e)));
});
