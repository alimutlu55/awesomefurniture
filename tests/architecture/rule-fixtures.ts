import type { DrawingInput } from '../../src/furniture/domain/placed-piece';
import { builtOnce } from '../helpers/built-once';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { PLATFORM_OFFER } from './platform-offer';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { createFromTemplate } from '../../src/furniture/domain/wardrobe/shape/shape-templates';
import { maxHeight } from '../../src/furniture/domain/wardrobe/shape/wardrobe-shape';
import { generateDesignedLayouts } from '../../src/planner/domain/wardrobe-composer';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { personaBelongings, SPACES, spaceSpec } from '../../src/website/presentation/experience/spaces';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { worked } from '../helpers/worked';
const { projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const platformPort = studioContext(platformCatalog());

/** Designs the engineering rule tests share: one wardrobe on its own, the six golden wardrobes as Auto design applies
 * them (golden.test.ts), and every welcome space as the welcome builds it for an everyday person. */

export const alone = (design: EditorDesign): DrawingInput => ({ pieces: [{ id: 1, name: 'Wardrobe', x: 0, y: 0, z: 0, angle: 0, design }] });
export const wardrobe = (over: Partial<EditorDesign>): EditorDesign => ({ ...createInitialDesign(), ...over });

type GoldenCase = { template?: 'sloped' | 'stepped'; w?: number; accessible?: boolean; needs?: Record<string, number> };
/** The six golden wardrobes' cases (golden.test.ts). */
export const GOLDEN: Record<string, GoldenCase> = {
  'regular-default': {},
  'regular-modest-handbags': { needs: { short: 14, long: 4, pants: 8, folded: 20, shoes: 6, small: 20, handbags: 6 } },
  'regular-accessible': { accessible: true },
  'regular-narrow': { w: 100 },
  'sloped-default': { template: 'sloped' },
  'stepped-default': { template: 'stepped' },
};

/** A golden case's wardrobe before Auto design: the editor state golden.test.ts plans. */
export function goldenBlank(c: GoldenCase) {
  const state = createEditorState(PLATFORM_STUDIO);
  if (c.w) state.w = c.w;
  if (c.template) {
    const start = createFromTemplate(c.template, { studioCtx: PLATFORM_STUDIO, w: state.w, h: state.h, maxN: 6 });
    Object.assign(state, { shape: start.shape, n: start.n, wt: start.wt, h: maxHeight(start.shape) });
  }
  if (c.accessible) Object.assign(state.profile, { accessible: true, reach: 122 });
  if (c.needs) state.profile.needs = { ...state.profile.needs, ...c.needs } as never;
  return state;
}

/** Planned once and shared (built-once.ts): golden.test.ts runs Auto design on the same six itself, every time. */
export const goldenWardrobes = (): [string, EditorDesign][] => builtOnce('golden-wardrobes', planGoldenWardrobes);
function planGoldenWardrobes(): [string, EditorDesign][] {
  return Object.entries(GOLDEN).map(([name, c]) => {
    const state = goldenBlank(c);
    const commands = createDesignCommands(PLATFORM_STUDIO, worked(() => state), {}, { fittings: undefined, items: platformPort, limits: platformPort.limits }), best = generateDesignedLayouts(PLATFORM_STUDIO, createWardrobeGeometry(PLATFORM_STUDIO, () => state).plannerConfig())[0];
    if (best) commands.applyProposal(best as never);
    return [name, state];
  });
}

/** Built once and shared (built-once.ts). */
export const welcomeSpaces = (): [string, DrawingInput][] => builtOnce('welcome-spaces', buildWelcomeSpaces);
function buildWelcomeSpaces(): [string, DrawingInput][] {
  return SPACES.map(s => {
    const built = buildFromSpec(spaceSpec(s, personaBelongings('everyday')), 'welcome-' + s.id, { offer: PLATFORM_OFFER });
    if (!built.ok) throw new Error(s.id + ': ' + JSON.stringify(built.problems));
    const scene = projectToScene(built.project)!;
    return [s.name, { studio: scene.studio, pieces: scene.wardrobes.map(c => ({ id: c.id, name: c.name, x: c.x, y: c.y || 0, z: c.z, angle: c.angle, design: c.state })) }];
  });
}
