import { personTools } from '../../layout/domain/pieces/contextual-actions.js';
import { FURNITURE } from '../../furniture/domain/furniture';
import { FEATURES } from '../../setup/domain/features/feature-registry';
import { AGENT_STEPS } from '../../spec/application/spec-steps';
import { ROOM_STEPS } from '../../spec/application/room-steps';

/**
 * What a person can do, and how an agent does the same (the agents' parity map). The list of what a person can do is
 * read, never written here: every tool of every part (`personTools`, contextual-actions.js), every kind of furniture
 * Add furniture makes (`FURNITURE`) and every feature (`FEATURES`). Each is reached one of these ways, or is named in
 * `NOT_REACHED` with what is missing. A new tool, kind or feature fails `tests/architecture/agent-reach.test.ts` until
 * it is given a way here; `NOT_REACHED` may only shrink.
 *
 * - a step: the editor's own command, run from a spec's `steps` (`AGENT_STEPS`, which name the tools they stand for, or
 *   the `hand` that does it where no tool does: a drag, a typed size);
 * - a field of the design spec, written as the result wanted;
 * - a tool of the agents' server and page (`design_guide`, `check_design`, `inspect_design`, `make_design`, `share_design`, `design_link`);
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
  'piece:resize': 'wardrobes.width', 'piece:sketch': 'wardrobes.layout', 'piece:handles': 'wardrobes.handle',
  // A spec lists the pieces there are: one more entry is a copy, one fewer a piece removed, one without steps a piece reset.
  'piece:turn-piece': 'wardrobes.place.turn', 'piece:duplicate': 'wardrobes', 'piece:remove': 'wardrobes', 'piece:reset': 'wardrobes.steps',
  'front:resize': 'wardrobes.width', 'front:leaf-hinge': 'wardrobes.fronts', 'front:leaf-front': 'wardrobes.fronts',
  'front:leaf-material': 'wardrobes.fronts', 'front:leaves-1': 'wardrobes.fronts', 'front:leaves-2': 'wardrobes.fronts',
  'none:add': 'wardrobes', 'add:wardrobe': 'wardrobes',
  'studio:new': 'room', 'wall:new': 'room.openings', 'wall:wall-size': 'room.height',
  'opening:opening-size': 'room.openings', 'opening:remove': 'room.openings', 'ceiling:ceiling-size': 'ceilings', 'ceiling:remove': 'ceilings',
  'feature:sketch': 'wardrobes.layout', 'feature:studio': 'room',
  // Ready-made furniture: a set by id, laid out by the same commands; a ready-made room is a room with its furniture written out (the guide lists both).
  'feature:furniture-sets': 'sets', 'feature:room-templates': 'room',
  // Storage pieces and kitchen units, each from its preset; a kitchen's standalone parts (a sink, a hob, a filler, an end
  // panel: an installation) are units of the same list.
  'add:storage-piece': 'storage', 'add:kitchen': 'kitchen',
  'installation:new': 'kitchen', 'installation:resize': 'kitchen.width', 'installation:duplicate': 'kitchen', 'installation:remove': 'kitchen',
  // What stands in the room: fixtures on its walls, furnishings on its floor.
  'fixture:new': 'room.fixtures', 'fixture:duplicate': 'room.fixtures', 'fixture:remove': 'room.fixtures', 'fixture:resize': 'room.fixtures.width',
  'fixture:fixture-type': 'room.fixtures.type', 'fixture:fixture-size': 'room.fixtures.width', 'fixture:fixture-finish': 'room.fixtures.finish',
  'fixture:furnishing-type': 'room.furnishings.type', 'fixture:turn': 'room.furnishings.turn',
  'wall:wall-paint': 'room.paint', 'ceiling:flip': 'ceilings.flip',
  // The room as a whole and its parts' own tools: its size and every wall's paint; a door's hinges and
  // swing; one more entry is a copy, and a sloped ceiling on another wall is its `wall`.
  'studio:room-size': 'room.width', 'studio:room-paint': 'room.paint', 'studio:draw-wall': 'room.walls',
  'opening:door-opens': 'room.openings.hinge', 'opening:duplicate': 'room.openings', 'ceiling:duplicate': 'ceilings', 'ceiling:slope-wall': 'ceilings.wall',
  // Several pieces at once are each piece's own fields: a finish step and a handle on each, a copy as one more entry,
  // a line of fronts as each piece's place, a kitchen's width as its units' widths. Copy finish is the same finish step.
  'all:all-finish': 'wardrobes.steps', 'all:all-doors': 'wardrobes.handle', 'all:line-up': 'wardrobes.against',
  'all:several-duplicate': 'wardrobes', 'tools:copy-finish': 'wardrobes.steps',
};

/** Reached by a tool of the agents' server and page. */
const BY_TOOL: Readonly<Record<string, string>> = {
  'feature:design-check': 'inspect_design', 'feature:price-estimates': 'inspect_design', 'feature:sharing': 'share_design',
  // Make's parts, hardware, build check and assembly order (make-report.ts); how the piece is looked at in Make is VIEW_ONLY.
  'piece:make': 'make_design', 'make:make-parts': 'make_design', 'feature:make': 'make_design', 'feature:assembly': 'make_design',
  // A door's Details (its size, hinges, handle and what the rules say) are in Make's report, door by door.
  'front:leaf-facts': 'make_design',
  // The page's own: the design shown is saved to the person's designs as the editor saves it.
  'feature:account': 'save_design',
};

/** Changes only what a person sees: nothing of the design, so nothing for an agent to do. */
const VIEW_ONLY: readonly string[] = [
  'piece:open-fronts', 'front:leaf-open', 'fitting:open-drawer',
  // Measure reads the room, Select picks pieces and Done ends that, the plan is the room from above: none changes the design.
  'tools:measure', 'tools:select-several', 'all:several-done', 'all:open-all',
  'make:make-done', 'make:make-assembly', 'make:make-fronts', 'make:make-measures', 'make:make-view', 'make:view-iso', 'make:view-front',
  'make:view-side', 'make:view-top', 'make:look-lines', 'make:look-material', 'make:look-xray', 'make:make-open', 'make:make-numbers', 'make:make-apart',
  'feature:marketing-site', 'feature:welcome', 'feature:moods', 'feature:analytics',
];

/** The person's own, never an agent's: paying. */
const PERSONS_OWN: readonly string[] = ['feature:credits'];

const MISSING = {
  drawings: 'Technical drawings, the workshop cut list (sizes after banding, drilling, machining) and their PDF are made in the editor only, with the person\'s credits.',
  images: 'AI images of a design are made in the editor only, with the person\'s credits.',
  planning: 'Auto design, which plans a wardrobe\'s inside, is the person\'s, in the editor: you set it out yourself.',
} as const;

/** What an agent does not reach: what a person pays for with credits, and Auto design, a person's own by the owner's
 * decision (2026-12-22, agent-planning.ts). May only shrink (agent-reach.test.ts counts it). */
export const NOT_REACHED: Readonly<Record<string, keyof typeof MISSING>> = {
  'piece:drawings': 'drawings', 'feature:drawings': 'drawings',
  'feature:ai-images': 'images',
  'piece:auto': 'planning', 'feature:auto-design': 'planning',
};

/** Why each thing in `NOT_REACHED` is not reached, once each: what the agents' guide says these tools do not do. */
export const notReached = (): readonly string[] => [...new Set(Object.values(NOT_REACHED).map(key => MISSING[key]))];

/** Every way an agent does what a person does with `can` (a step and a spec field may both reach it); empty when the
 * map does not know it. */
export function agentReach(can: string): readonly AgentReach[] {
  const steps = [...AGENT_STEPS, ...ROOM_STEPS].filter(step => step.tools.includes(can)).map(step => step.key);
  return [
    ...(steps.length ? [{ by: 'steps' as const, steps }] : []),
    ...(BY_SPEC[can] ? [{ by: 'spec' as const, field: BY_SPEC[can] }] : []),
    ...(BY_TOOL[can] ? [{ by: 'tool' as const, tool: BY_TOOL[can] }] : []),
    ...(VIEW_ONLY.includes(can) ? [{ by: 'view' as const }] : []),
    ...(PERSONS_OWN.includes(can) ? [{ by: 'person' as const }] : []),
    ...(NOT_REACHED[can] ? [{ by: 'nothing' as const, missing: MISSING[NOT_REACHED[can]] }] : []),
  ];
}

/**
 * The editor's own edit functions that no step runs: the second half of the parity map. The tools above are what a
 * person taps; these are what their hands do (a drag, a typed size), read from the code and never written here: every
 * function of a piece's commands (`createDesignCommands`) and every edit of the room (`studio-edit.ts`,
 * `studio-rooms.ts`). Each is run by a step (`commands.<name>` or the edit's name in `src/spec/application/`), or is
 * named here with why it needs none. A new command fails `agent-fundamentals.test.ts` until it has a step or a line
 * here; `open` (what a person does and an agent cannot yet) may only shrink.
 *
 * - `inner`: the editor's own housekeeping after another command, a question it asks, or a redraw: never a person's action;
 * - `other`: the same result by the step or field named;
 * - `person`: Auto design's own, which is a person's (NOT_REACHED);
 * - `open`: not reached.
 */
export interface Unstepped { readonly why: 'inner' | 'other' | 'person' | 'open'; readonly by: string }
const inner = (by: string): Unstepped => ({ why: 'inner', by }), other = (by: string): Unstepped => ({ why: 'other', by }), persons = (by: string): Unstepped => ({ why: 'person', by });
export const COMMANDS_WITHOUT_STEP: Readonly<Record<string, Unstepped>> = {
  run: inner('one undo step round another command'), watching: inner('says what sliding doors newly close off'),
  restoreSection: inner('a drag put back when it is let go nowhere'),
  clampWidths: inner('bays kept within their limits after a size change'), fitColumns: inner('fittings kept in their bay after a size change'),
  compressBay: inner('a bay made to fit after a size change'), fitToShape: inner('fittings kept under a shaped top'), refitAfterSize: inner('the inside refitted after a size change'),
  moveSides: inner('shelves and fittings kept to the sides of a bay whose width changes'), sidesHeld: inner('whether a bay\'s width would leave a shelf no room'),
  limitWidth: inner('the widest a kitchen unit can be for what it holds'), shelfOpenEnd: inner('which end of a shelf board is open'),
  slidingAccess: inner('which pull-outs sliding doors close off'), slidingRemedies: inner('what would free a pull-out'),
  alignDividerTo: inner('a board snapping to a line while it is dragged: a step gives its exact place'), setReachLine: inner('a line drawn in the view, never the design'),
  applyProposal: persons('a plan of Auto design\'s taken'), setPreferences: persons('what Auto design plans for'),
  setDecor: other('finish'), finishCabinet: other('finish'), setFinish: other('finish'), setLinkedDecors: other('finish'), applyDesignerPalette: other('finish'),
  boardPreview: inner('where a board being placed would stand'), placeBoard: other('place-partition, place-shelf'),
  putAllDoors: other('doors'), flipLeafHinge: other('door-hinge'), removeTop: other('remove-fitting'),
  addPossessionShelf: other('place-fitting, change-fitting'), removeShelfBoard: other('remove-fitting, fitting-height'),
  raiseItem: other('move-fitting'), applyRemedy: other('move-fitting, bay-width'), deepenForSliding: other('size'),
  setWardrobeReach: persons('how high the person reaches, which Auto design plans by'),
};
export const ROOM_EDITS_WITHOUT_STEP: Readonly<Record<string, Unstepped>> = {
  setWallLength: other('wall-length'), setInsideLength: other('wall-length'), addWall: other('add-wall'), extendFromCorner: other('add-wall'),
  suggestWall: inner('where a wall being drawn would go'), singleWallStudio: other('room.walls'), moveOpening: other('move-opening'),
  translateStudio: inner('the whole plan shifted on the floor: every measurement between its parts stays'), mergeStudioRoom: other('add-room'),
};

/** Every name the map holds, for the test that none is stale. */
export const reachNames = (): readonly string[] => [...Object.keys(BY_SPEC), ...Object.keys(BY_TOOL), ...VIEW_ONLY, ...PERSONS_OWN, ...Object.keys(NOT_REACHED),
  ...AGENT_STEPS.flatMap(step => step.tools), ...ROOM_STEPS.flatMap(step => step.tools)];

/** What agents cannot do yet, for the guide: one line each, so an agent says so instead of trying. */
export const notReachedGuide = (): string => [...new Set(Object.values(NOT_REACHED))].map(key => '- ' + MISSING[key]).join('\n');
