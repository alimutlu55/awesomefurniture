import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { generateDesignedLayouts } from '../../src/planner/domain/wardrobe-composer';
import { WardrobePlanner } from '../../src/furniture/domain/planner/wardrobe-planner.js';
import { FITTING_KINDS, hasTrait } from '../../src/design/domain/wardrobe/fittings';

const platform = studioContext(platformCatalog());

/** B78's lead: the 3D renderer configures the shared planner on every draw from a geometry with no fitting limit
 * (cabinet-renderer.js, cabinet-layout-renderer.js). `configure` keeps only the density it derives; a plan reads the
 * limit from the config it is given, so a draw in between cannot widen a business's offer. */
test('a draw configuring the planner without the limit leaves a plan under a business offering no drawers without one', () => {
  const state = createEditorState(platform);
  state.profile = { ...state.profile, engaged: true, needs: { ...state.profile.needs, folded: 40, small: 40 } };
  const noDrawers = FITTING_KINDS.filter(kind => !hasTrait(kind, 'drawerBox'));
  const business = createWardrobeGeometry(PLATFORM_STUDIO, () => state, undefined, { fittings: noDrawers });
  const everyFitting = generateDesignedLayouts(PLATFORM_STUDIO, createWardrobeGeometry(PLATFORM_STUDIO, () => state).plannerConfig());
  assert.ok(everyFitting.some(p => p.sections.some(s => s.items.some(it => hasTrait(it.k, 'drawerBox')))), 'the platform plans drawers here');
  // As the renderer does on each draw, between the business's configure and its plan.
  WardrobePlanner.configure(business.plannerConfig());
  WardrobePlanner.configure(createWardrobeGeometry(PLATFORM_STUDIO, () => state).plannerConfig());
  const plans = generateDesignedLayouts(PLATFORM_STUDIO, business.plannerConfig());
  assert.ok(plans.length);
  for (const plan of plans) assert.ok(!plan.sections.some(s => s.items.some(it => hasTrait(it.k, 'drawerBox'))), 'no plan holds a drawer');
});
