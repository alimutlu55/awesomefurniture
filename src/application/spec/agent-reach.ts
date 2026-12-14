import { personTools } from '../../domain/wardrobe/contextual-actions.js';
import { FURNITURE } from '../../domain/furniture/furniture';
import { FEATURES } from '../../domain/features/feature-registry';
import { SPEC_STEPS } from './spec-steps';

/**
 * What a person can do, and how an agent does the same (the agents' parity map). The list of what a person can do is
 * read, never written here: every tool of every part (`personTools`, contextual-actions.js), every kind of furniture
 * Add furniture makes (`FURNITURE`) and every feature (`FEATURES`). Each is reached one of these ways, or is named in
 * `NOT_REACHED` with what is missing. A new tool, kind or feature fails `tests/architecture/agent-reach.test.ts` until
 * it is given a way here; `NOT_REACHED` may only shrink.
 *
 * - a step: the editor's own command, run from a spec's `steps` (`SPEC_STEPS`, which name the tools they stand for);
 * - a field of the design spec, written as the result wanted;
 * - a tool of the agents' server and page (`design_guide`, `check_design`, `inspect_design`, `make_design`, `design_link`);
 * - nothing to do: it changes only what a person sees (a door swung open, a camera turned), never the design;
 * - the person's own: paying and signing in, which an agent is never given.
 */
export type AgentReach =
  | { readonly by: 'steps'; readonly steps: readonly string[] }
  | { readonly by: 'spec'; readonly field: string }
  | { readonly by: 'tool'; readonly tool: string }
  | { readonly by: 'view' }
  | { readonly by: 'person' }
  | { readonly by: 'nothing'; readonly missing: string };

/** Everything a person can do: each part's tools, each kind of furniture added, each feature. */
export const personCan = (): readonly string[] => [
  ...personTools(),
  ...FURNITURE.map(module => 'add:' + module.key), 'add:storage-piece',
  ...FEATURES.map(feature => 'feature:' + feature.key),
];

/** Reached by writing the result in the design spec: the field, as a path in the spec's schema. */
const BY_SPEC: Readonly<Record<string, string>> = {
  'piece:auto': 'wardrobes.for', 'piece:resize': 'wardrobes.width', 'piece:sketch': 'wardrobes.layout', 'piece:handles': 'wardrobes.handle',
  // A spec lists the pieces there are: one more entry is a copy, one fewer a piece removed, one without steps a piece reset.
  'piece:duplicate': 'wardrobes', 'piece:remove': 'wardrobes', 'piece:reset': 'wardrobes.steps',
  'front:leaf-hinge': 'wardrobes.fronts', 'front:leaf-style': 'wardrobes.fronts', 'front:leaf-handle': 'wardrobes.fronts',
  'front:leaf-material': 'wardrobes.fronts', 'front:leaves-1': 'wardrobes.fronts', 'front:leaves-2': 'wardrobes.fronts',
  'none:add': 'wardrobes', 'add:wardrobe': 'wardrobes',
  'studio:new': 'room', 'wall:new': 'room.openings', 'wall:wall-size': 'room.height',
  'opening:opening-size': 'room.openings', 'opening:remove': 'room.openings', 'ceiling:ceiling-size': 'ceilings', 'ceiling:remove': 'ceilings',
  'feature:auto-design': 'wardrobes.for', 'feature:sketch': 'wardrobes.layout', 'feature:studio': 'room',
};

/** Reached by a tool of the agents' server and page. */
const BY_TOOL: Readonly<Record<string, string>> = {
  'feature:design-check': 'inspect_design', 'feature:price-estimates': 'inspect_design', 'feature:sharing': 'design_link',
  // Make's parts, hardware, build check and assembly order (make-report.ts); how the piece is looked at in Make is VIEW_ONLY.
  'piece:make': 'make_design', 'make:make-parts': 'make_design', 'feature:make': 'make_design', 'feature:assembly': 'make_design',
};

/** Changes only what a person sees: nothing of the design, so nothing for an agent to do. */
const VIEW_ONLY: readonly string[] = [
  'piece:open-fronts', 'front:leaf-open', 'fitting:open-drawer',
  'make:make-done', 'make:make-assembly', 'make:make-fronts', 'make:make-measures', 'make:make-view', 'make:view-iso', 'make:view-front',
  'make:view-side', 'make:view-top', 'make:look-lines', 'make:look-material', 'make:look-xray', 'make:make-open', 'make:make-numbers', 'make:make-apart',
  'feature:marketing-site', 'feature:welcome', 'feature:moods', 'feature:analytics',
];

/** The person's own, never an agent's: paying. */
const PERSONS_OWN: readonly string[] = ['feature:credits'];

const MISSING = {
  drawings: 'Technical drawings, the workshop cut list (sizes after banding, drilling, machining) and their PDF are made in the editor only, with the person\'s credits.',
  kitchen: 'Kitchens (units, runs, worktops, sinks and hobs) are built in the editor only: a spec builds wardrobes.',
  storage: 'Chests of drawers, sideboards and other storage pieces are added in the editor only: a spec builds wardrobes.',
  fixtures: 'Toilets, basins, beds and other things that stand in the room are placed in the editor only.',
  room: 'A room is a built-in one or a rectangle: a wall is not split, removed or painted, and a ceiling is not flipped, from a spec.',
  details: 'A door\'s own details (its size, hinges and handle height) are not in the report.',
  images: 'AI images of a design are made in the editor only, with the person\'s credits.',
  account: 'A design is not saved to the person\'s account by an agent: the person opens the link and saves it.',
} as const;

/** What an agent does not reach yet, each with what is missing. May only shrink (agent-reach.test.ts counts it). */
export const NOT_REACHED: Readonly<Record<string, keyof typeof MISSING>> = {
  'piece:drawings': 'drawings', 'feature:drawings': 'drawings',
  'add:kitchen': 'kitchen', 'installation:new': 'kitchen', 'installation:resize': 'kitchen', 'installation:fronts': 'kitchen',
  'installation:duplicate': 'kitchen', 'installation:remove': 'kitchen',
  'add:storage-piece': 'storage',
  'fixture:new': 'fixtures', 'fixture:resize': 'fixtures', 'fixture:duplicate': 'fixtures', 'fixture:remove': 'fixtures', 'fixture:fixture-type': 'fixtures',
  'fixture:furnishing-type': 'fixtures', 'fixture:fixture-size': 'fixtures', 'fixture:fixture-finish': 'fixtures', 'fixture:turn': 'fixtures',
  'wall:wall-paint': 'room', 'wall:split': 'room', 'wall:remove': 'room', 'ceiling:flip': 'room',
  'front:leaf-facts': 'details',
  'feature:ai-images': 'images',
  'feature:account': 'account',
};

/** Every way an agent does what a person does with `can` (a step and a spec field may both reach it); empty when the
 * map does not know it. */
export function agentReach(can: string): readonly AgentReach[] {
  const steps = SPEC_STEPS.filter(step => step.tools.includes(can)).map(step => step.key);
  return [
    ...(steps.length ? [{ by: 'steps' as const, steps }] : []),
    ...(BY_SPEC[can] ? [{ by: 'spec' as const, field: BY_SPEC[can] }] : []),
    ...(BY_TOOL[can] ? [{ by: 'tool' as const, tool: BY_TOOL[can] }] : []),
    ...(VIEW_ONLY.includes(can) ? [{ by: 'view' as const }] : []),
    ...(PERSONS_OWN.includes(can) ? [{ by: 'person' as const }] : []),
    ...(NOT_REACHED[can] ? [{ by: 'nothing' as const, missing: MISSING[NOT_REACHED[can]] }] : []),
  ];
}

/** Every name the map holds, for the test that none is stale. */
export const reachNames = (): readonly string[] => [...Object.keys(BY_SPEC), ...Object.keys(BY_TOOL), ...VIEW_ONLY, ...PERSONS_OWN, ...Object.keys(NOT_REACHED),
  ...SPEC_STEPS.flatMap(step => step.tools)];

/** What agents cannot do yet, for the guide: one line each, so an agent says so instead of trying. */
export const notReachedGuide = (): string => [...new Set(Object.values(NOT_REACHED))].map(key => '- ' + MISSING[key]).join('\n');
