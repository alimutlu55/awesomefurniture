import type { ShapeTemplateId } from '../../src/design/domain/wardrobe/shape/outline';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { createFromTemplate } from '../../src/furniture/domain/wardrobe/shape/shape-templates';
import { maxHeight } from '../../src/furniture/domain/wardrobe/shape/wardrobe-shape';
import { generateDesignedLayouts } from '../../src/planner/domain/wardrobe-composer';
import { WardrobePlanner } from '../../src/furniture/domain/planner/wardrobe-planner.js';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { worked } from '../helpers/worked';
const platform = studioContext(platformCatalog());

/** Auto design for a shaped wardrobe plans under its top, so the idea a person picks is exactly
 * what they get: same fittings, nothing cut or moved, and the capacity the idea promised. */

function shaped(template: ShapeTemplateId) {
  const state = createEditorState(platform), start = createFromTemplate(template, { studioCtx: PLATFORM_STUDIO, w: state.w, h: state.h, maxN: 6 });
  Object.assign(state, { shape: start.shape, n: start.n, wt: start.wt, h: maxHeight(start.shape) });
  const geometry = createWardrobeGeometry(PLATFORM_STUDIO, () => state), messages: string[] = [];
  return { state, geometry, messages, commands: createDesignCommands(PLATFORM_STUDIO, worked(() => state), { report: m => messages.push(m) }, { fittings: undefined, items: platform, limits: platform.limits }) };
}
type Secs = readonly (readonly { k: string; h: number; purpose?: string | undefined }[])[];
const contents = (secs: Secs) => secs.map(s => s.map(it => `${it.k}/${it.purpose}`));
/** What a thicker shelf takes of the room standing on it: 25 mm where the plan draws 18 (engine/physics/thicker-shelves.ts). */
const THICKER = .7;

for (const template of ['sloped', 'stepped', 'under-stairs', 'alcove'] as const) {
  test(`shaped Auto design · ${template}: the chosen idea is applied as it is, under the top`, () => {
    const { state, geometry, messages, commands } = shaped(template);
    const outline = JSON.stringify(geometry.shapeInfo().shape.top);
    const cfg = geometry.plannerConfig(), ideas = generateDesignedLayouts(PLATFORM_STUDIO, cfg);
    assert.ok(ideas.length > 0, 'there are ideas for this shape');
    const idea = ideas[0]!;
    commands.applyProposal(idea as never);
    const applied = state.secs.slice(0, state.n);
    assert.deepEqual(contents(applied), contents(idea.sections.map(s => s.items)), 'the wardrobe holds exactly the chosen idea');
    applied.forEach((items, i) => items.forEach((it, j) => {
      const less = idea.sections[i]!.items[j]!.h - it.h;
      assert.ok(less > -.01 && less < THICKER + .01, `bay ${i + 1}, fitting ${j + 1}: as high as planned, less what a thicker shelf under it takes`);
    }));
    assert.equal(JSON.stringify(geometry.shapeInfo().shape.top), outline, 'the wardrobe outline (and its steps) does not move');
    for (let i = 0; i < state.n; i++) {
      assert.ok(geometry.overflow(i) <= .05, `bay ${i + 1}: nothing reaches above the top`);
      state.secs[i]!.forEach((_, j) => assert.equal(geometry.fittingFit(i, j)?.cut, false, `bay ${i + 1}, fitting ${j + 1}: not cut by the top`));
    }
    assert.ok(!messages.some(m => /no longer fit|removed/i.test(m)), 'nothing had to be removed: ' + messages.join(' | '));
    const widths = geometry.widths();
    const holds = WardrobePlanner.analyze(applied.map((items, i) => ({ width: widths[i]!, items })), { ...cfg, shape: undefined }).coverage.total ?? 0;
    const promised = idea.metrics.coverage.total ?? 0;
    assert.ok(Math.abs(holds - promised) < .005, `it holds what the idea promised (${holds} vs ${promised})`);
  });
}

test('a rectangular wardrobe plans as before: no shape and no fixed bays in its planner settings', () => {
  const state = createEditorState(platform), cfg = createWardrobeGeometry(PLATFORM_STUDIO, () => state).plannerConfig() as Record<string, unknown>;
  assert.equal(cfg.shape, undefined);
  assert.equal(cfg.bayWidths, undefined);
});
