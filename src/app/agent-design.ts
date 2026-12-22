import { leastBoard } from '../domain/kitchen/on-worktop';
import { mendedCode } from './link-code';
import { type AlsoDone, buildFromSpec, createSpecOffer } from '../application/spec/build-from-spec';
import { ROOM_STEPS } from '../application/spec/room-steps';
import { WALL_FINISHES } from '../domain/studio/studio-paint';
import { FINISHES, FIXTURES } from '../domain/studio/fixtures/fixture-kinds';
import { FURNISHINGS, FURNISHING_FINISHES } from '../domain/studio/furnishings/furnishing-kinds';
import type { EditorScene } from '../application/projects/editor-scene';
import { planningProblems } from '../application/spec/agent-planning';
import { createPresetWidths } from '../application/spec/preset-width';
import { stacked } from './agent-examples';
import { specStepsGuide } from '../application/spec/spec-steps';
import { type MakeReport, createMakeReport } from '../application/spec/make-report';
import { notReachedGuide } from '../application/spec/agent-reach';
import type { SceneReport } from '../application/spec/describe-scene';
import { createEditorMapper } from '../application/projects/editor-mapper';
import { designInput } from '../application/engine/engine-service';
import { type EngineReport, createEngineReport } from '../application/engine/engine-report';
import { PERSON_HEIGHT, WORKING_HEIGHTS, workingHeight } from '../domain/ergonomics/working-heights';
import type { StudioContext } from '../domain/catalog/studio-context';
import type { ProjectDocument } from '../domain/project/project';
import type { DesignSpec, SpecProblem } from '../domain/spec/design-spec';
import type { RoomTemplate } from '../domain/rooms/room-template';
import { createDesignSpecCodec } from '../infrastructure/serialization/design-spec-codec';
import { STUDIO_TEMPLATES } from '../domain/studio/studio-templates';
import { CEILING_SHAPES } from '../domain/studio/studio-ceiling';
import { SHAPE_TEMPLATES } from '../domain/wardrobe/shape/shape-templates';
import { MAX_LEAVES, styleOverlays } from '../domain/wardrobe/front-styles';
import { limitValues } from '../domain/construction/parameter-limit';
import { FURNITURE } from '../domain/furniture/furniture';
import { HINGE_SOURCE } from '../domain/wardrobe/hinges';
import { DOOR_LIMITS } from '../domain/wardrobe/door-layout';
import { METHODS } from '../domain/construction/methods';
import { WALL_STRIP_MM } from '../domain/wardrobe/wall-strips';

/**
 * What an agent designs with, for the studio context it is given: the guide, a spec checked and built, its design check
 * and its link. Nothing here reads an installed catalog, so the page (`agent-api.ts`, with the page's context) and the
 * server (`agent-mcp.ts`, with the request's) answer from the same code.
 */
export type AgentProblems = { ok: false; problems: readonly SpecProblem[] };
export type AgentResult = { ok: true; report: SceneReport; shown?: false; link?: string; note?: string } | AgentProblems;

/** A spec an agent can start from: the space under a turning staircase, with a wardrobe filling its wall. */
export const EXAMPLE_SPEC: DesignSpec = {
  specVersion: 1, name: 'Under the stairs',
  room: { width: 380, depth: 115, height: 260, openings: [{ wall: 4, kind: 'door', width: 80 }] },
  ceilings: [{ wall: 1, shape: 'landing', points: [[95, 205], [185, 205], [320, 105], [380, 105]] }],
  wardrobes: [{ against: 1, fill: true, steps: [{ do: 'bays', count: 5 }, ...stacked(1, ['short', 90], ['short', 90]), ...stacked(2, ['pants', 75], ['short', 105]),
    ...stacked(3, ['drawer', 24], ['drawer', 24], ['folded', 33], ['folded', 33], ['folded', 33]), ...stacked(4, ['shoe', 20], ['shoe', 20], ['shoe', 20], ['folded', 38], ['folded', 38]),
    ...stacked(5, ['drawer', 30], ['drawer', 30], ['folded', 35])] }],
};

/** A small design and the link path that opens it, for assistants that cannot run JavaScript. */
export const LINK_EXAMPLE: DesignSpec = { specVersion: 1, room: { template: 'bedroom' }, wardrobes: [{ against: 1, width: 150,
  steps: [{ do: 'bays', count: 2 }, ...stacked(1, ['short', 90], ['short', 90]), ...stacked(2, ['long', 180])] }] };
export const LINK_EXAMPLE_PATH = '/#spec=' + encodeURIComponent(JSON.stringify(LINK_EXAMPLE));

/** The spec in a design link: JSON as written (URL-encoded or not), or base64url JSON (what `link()` makes). */
export function specFromLink(hash: string): unknown {
  const value = new URLSearchParams(hash.replace(/^#/, '')).get('spec');
  if (!value) return null;
  const text = value.trim();
  return JSON.parse(text.startsWith('{') ? text : fromBase64Url(mendedCode(text)));
}

/** Who wrote a design link, read from its form: the site's own pages add `edit=` to the address
 * (`wardrobe-planner-spec.ts`), a tool (`link()`, the MCP server) writes base64url, and JSON written out is by hand, as
 * an assistant in a chat follows the guide. */
export function specLinkMade(search: string, hash: string): 'site' | 'tool' | 'written' {
  if (new URLSearchParams(search).has('edit')) return 'site';
  const value = (new URLSearchParams(hash.replace(/^#/, '')).get('spec') ?? '').trim();
  return value.startsWith('{') ? 'written' : 'tool';
}

/** The parts of the guide for what is not a wardrobe: storage pieces, kitchen units and the room's own, each with the
 * names the business offers (\`known\`) or the registry holds. A part with nothing offered is left out. */
function piecesGuide(studioCtx: StudioContext): string {
  const storage = studioCtx.offered('piece-presets'), kitchen = studioCtx.offered('kitchen-presets');
  const ids = (items: readonly { id: string }[]) => items.map(item => `\`${item.id}\``).join(', ');
  const named = (items: readonly { id: string; label: string }[]) => items.map(item => `\`${item.id}\` (${item.label})`).join(', ');
  const finishes = <G extends string>(groups: readonly G[], all: Readonly<Record<G, readonly { id: string }[]>>) => groups.map(g => `${g}: ${all[g].map(f => f.id).join(', ')}`).join('; ');
  return [
    storage.length ? `## Storage pieces (\`storage[]\`)
\`{ "piece": "chest", "against": 1, "from": 20 }\`: a storage piece built as its preset builds it, at its own size unless you give
\`width\`, \`height\`, \`depth\` (each preset has its own limits; a problem names them). \`"empty": true\` is its bare carcass.
Its shelves are for its usual things (books in a bookcase, plates in a sideboard) and it is built to hold them at the
width you give; \`"keeps"\` says another use, by the same names as a fitting's \`purpose\`.
Against a wall with \`from\`, or on the open floor. Its \`doors\`, \`fronts\`, \`handle\` and \`steps\` are a wardrobe's.
- \`piece\`: ${named(storage)}.` : '',
    kitchen.length ? `## Kitchen units (\`kitchen[]\`)
\`{ "unit": "base", "against": 1, "from": 0 }\` then \`{ "unit": "drawers" }\`, \`{ "unit": "sink-top" }\`: units in order along their
runs. One with \`against\` stands on that wall (\`from\` its left side; left out, the wall's free stretch); one without joins
the unit before it, as Add cabinet does: a base unit beside it, a wall unit above the run.
A sink or a hob is always on a worktop, with ${leastBoard()} cm of it or more on every side. Given no place, it goes where it is best on the
worktop of the unit before it, once every cabinet stands; where no worktop has room, a base cabinet comes with it and the
report says so. Given \`from\` or \`place\`, it stands there along the worktop, in the middle of its depth; off the worktop it is
refused with the nearest that works. A change to the cabinet under it takes it along.
\`width\`, \`height\`, \`depth\` within the unit's own limits. \`"empty": true\` leaves its fittings out. A unit starts without
doors: hang them with the \`doors\` or \`door-on\` step; fit an oven, a dishwasher or drawers with \`add-fitting\`; set the
worktop, backsplash and fronts with \`finish\`. The worktop and plinth run along units that stand side by side.
\`panels\`: \`{ "left": 1.8, "right": 1.8 }\`, its end panels in cm (Size's Left panel and Right panel): a board on a side at
the end of a run (against a wall, in the open, or where a tall unit meets the worktop). It stands outside the unit's width, so
start a unit with a left panel against a wall that far from it; units beside it stand past it. Never an installation strip
or an End/Separator pane for this.
- \`unit\`: ${named(kitchen)}.` : '',
    `## A plan drawn by its measurements (\`room.outline\`, \`room.walls\`)
Instead of \`width\` and \`depth\`: \`{ "height": 260, "thickness": 20, "outline": [[0, 0], [900, 0], [900, 600], [0, 600]],
"walls": [{ "from": [500, 0], "to": [500, 600], "thickness": 10 }] }\`. Points are \`[x, z]\` on the floor in centimetres, x to
the right and z down the page of a floor plan. \`outline\` is the corners of the outer walls in order, each on its wall's
centre line: wall 1 runs from the first corner to the second, and so on round. \`walls\` are drawn from point to point at
any angle, numbered after the outline's, each with its own \`thickness\` and \`height\`: the walls between rooms, or a whole
plan without an outline. A wall that ends on another joins it there, and walls that close a loop make a room: the report
lists the corners, every wall with its two corners, and the rooms with their area.
- A wall has two faces: its front, which \`from\` is measured on, and its back. \`"side": "back"\` on a wardrobe, storage
  piece, kitchen unit or \`edit\` stands it on the back face, in the room behind the wall.
- \`openings[]\` take \`wall\` and \`from\`, or \`"at": [x, z]\`: the wall under that point.
- \`place\` (\`x\`, \`z\`, \`turn\` in degrees, 0 facing +z) stands a wardrobe, a storage piece or a furnishing anywhere on the
  floor at any angle; on an \`edit\` it moves the piece there. The report gives every piece's \`x\`, \`z\` and \`turn\`.

## The room's own (\`room\`, \`ceilings\`)
- \`room.steps\`, run in order before anything is added: ${ROOM_STEPS.map(step => `\`${step.key}\` (${Object.keys(step.fields).join(', ')}): ${step.does}`).join(' ')}
  Walls keep their numbers; a new one takes the next number (the report lists them).
- \`room.paint\`: \`{ "wall": 2, "color": "#637380", "finish": "satin" }\`; without \`wall\`, every wall. Finishes: ${WALL_FINISHES.map(f => `\`${f.id}\``).join(', ')}.
- \`room.fixtures\`, on a wall (\`wall\`, \`at\` its middle from the wall's left end; left out, the free place nearest the wall's
  middle): \`kind\`, \`type\`, \`setup\`, \`width\`, \`depth\`, \`height\`, \`finish\` by group.
${FIXTURES.map(f => `  - \`${f.key}\` (${f.name}): types ${ids(f.types)}${'setups' in f && f.setups ? `; setups ${ids(f.setups)}` : ''}; finishes ${finishes(f.finishes, FINISHES)}.`).join('\n')}
- \`room.furnishings\`, on the floor, placed after the furniture where there is room (\`wall\` to put its back against one,
  or \`place\` for its own x, z and turn): \`kind\`, \`type\`, \`width\`, \`depth\`, \`height\`, \`turn\` (degrees), \`finish\` by group.
${FURNISHINGS.map(f => `  - \`${f.key}\` (${f.name}): types ${ids(f.types)}; finishes ${finishes(f.finishes, FURNISHING_FINISHES)}.`).join('\n')}
- \`ceilings[].flip\`: \`true\` turns it end for end along its wall.
- The report lists every piece under \`wardrobes\` with its \`kind\` (a wardrobe, a storage preset, \`kitchen:\` and its unit), and the
  room's \`fixtures\` and \`furnishings\`.`,
  ].filter(Boolean).join('\n\n');
}

/** Ready-made furniture (\`sets[]\`) and ready-made rooms, as the business offers them with their features on (the
 * \`furniture-sets\` and \`room-templates\` collections). A room is written out as the spec it is, to start from and change. */
/** A room template's spec as an agent writes it: its name (the business's for it) beside its version. */
const roomSpec = ({ specVersion, ...rest }: RoomTemplate['spec'], name: string) => ({ specVersion, name, ...rest });

function readyGuide(studioCtx: StudioContext, sets: boolean, rooms: boolean, listed: boolean): string {
  const offeredSets = sets ? studioCtx.offered('furniture-sets') : [], offeredRooms = sets && rooms ? studioCtx.offered('room-templates') : [];
  if (!offeredSets.length) return '';
  const setLines = offeredSets.map(entry => `  - \`${entry.id}\` (${entry.label}): ${entry.item.description}`).join('\n');
  const roomLines = offeredRooms.map(entry => `- \`${entry.id}\` (${entry.label}): ${entry.item.description}. \`${JSON.stringify(roomSpec(entry.item.spec, entry.label))}\``).join('\n');
  return `\n\n## Ready-made furniture (\`sets[]\`)
\`{ "set": "kitchen-l", "against": 1, "from": 0 }\`: a set of pieces laid out together (a kitchen run, a wardrobe wall, a desk
between bookcases), each piece built by the same commands as one written out. Its first row stands along the wall
(\`against\`, \`from\` its left end), a row turned at an end runs along the next wall; \`"fill": true\` stretches the first
row to the wall's free length, a filler strip closing it where a wardrobe or storage piece meets a wall; \`lengths\` sets each row's length in order (its pieces' widths share it); \`"mirrored": true\`
builds it the other way round (an L turning at the right end instead of the left); without a wall,
\`place\` (\`x\`, \`z\`, \`turn\`) stands it on the open floor. The report lists each piece it built, to change with \`edit\`.
- \`set\`:${listed ? '\n' + setLines : ' catalog {"topic": "sets"} lists them'}${!listed && roomLines ? '\n- A ready-made room with its sets in it: catalog {"topic": "rooms"}.' : roomLines ? `

## Ready-made rooms
Each is a spec: start from it and change what the person wants (the room's sizes, a set's \`lengths\`, a finish, a piece).
A person opens one as it is at \`/editor/?starter=room&room=<id>\`.
${roomLines}` : ''}`;
}

const methodsGuide = () => METHODS.families.filter(family => family.inMake).map(family =>
  `- \`${family.key}\` (${family.label}): ${METHODS.methodsOf(family.key).map(m => `\`${m.key}\` (${m.label})`).join(', ')}.`).join('\n');

const list = (items: readonly { id: string; description: string }[]) => items.map(t => `- \`${t.id}\`: ${t.description}`).join('\n');

/** The guide lists the business's front decors by name only when it offers this many or fewer (the platform's
 * hundreds stay out of the guide; an agent finds them by id). */
const LISTED_FRONT_DECORS = 40;

/** The fronts part of the guide: what the business offers (`known`), in registry order, then its own. */
function frontNames(studioCtx: StudioContext) {
  const overlays = studioCtx.offered('front-overlays');
  const styles = studioCtx.offered('front-styles').map(s => {
    const hung = styleOverlays(s.item, overlays.map(o => o.item)).map(o => o.key);
    return `\`${s.id}\` (${s.label}${hung.length ? `; hung ${hung.join(' or ')}` : ''})`;
  }).join(', ');
  const hinges = studioCtx.offered('hinges').map(h => `  - \`${h.id}\`: ${h.item.use ? `${h.label}. ${h.item.use}.` : `${h.label} (${h.item.role} role).`}`).join('\n');
  const handles = studioCtx.offered('handles').map(h => `\`${h.id}\` ${h.label}${h.item.sizes.length ? ': ' + (h.item.sizes as readonly (number | string)[]).join(', ') : ''}`).join('; ');
  const finishes = studioCtx.offered('handle-finishes').map(f => `\`${f.id}\``).join(', ');
  const decors = studioCtx.offered('materials').filter(m => m.item.allowedZones.includes('fronts'));
  const decorList = decors.length <= LISTED_FRONT_DECORS ? ': ' + decors.map(d => `\`${d.id}\` (${d.label})`).join(', ') : '';
  return { styles, overlays: overlays.map(o => `\`${o.id}\` (${o.label})`).join(', '), hinges, handles, finishes, decorList };
}

/** The guide, with every allowed name read from the registries, every front item from what the studio context offers,
 * and the reveals from what its limits allow a new wardrobe (B69). */
export function agentGuide({ priceEstimates = true, readySets = true, readyRooms = true, readyLists = true, studioCtx }: {
  readonly priceEstimates?: boolean; readonly readySets?: boolean; readonly readyRooms?: boolean; readonly studioCtx: StudioContext;
  /** The ready-made sets and rooms listed one by one; where there is a catalog tool, that lists them. */
  readonly readyLists?: boolean;
}): string {
  const fronts = frontNames(studioCtx);
  const reveals = limitValues(studioCtx.limits.limitFor(studioCtx, 'frontReveal', FURNITURE[0]!.newDesign(studioCtx)));
  const inspectLine = priceEstimates
    ? '- `inspect(spec?, currency?)`: the design check of a spec (or, without one, of the design shown now): `ready` to build or not,\n'
      + '  every finding (manufacturing, drilling, loads) with why and its fixes, the passport (parts, sheets, holes, hardware, weight,\n'
      + '  assembly hours) and the price built yourself, cut and drilled, or built and fitted, in `"pln"`, `"eur"` or `"usd"`.'
    : '- `inspect(spec?)`: the design check of a spec (or, without one, of the design shown now): `ready` to build or not,\n'
      + '  every finding (manufacturing, drilling, loads) with why and its fixes, and the passport (parts, sheets, holes, hardware, weight,\n'
      + '  assembly hours).';
  const inspectStep = priceEstimates
    ? '4. `inspect` it before you give it to the person: it should be `ready`, and the person may want the price.'
    : '4. `inspect` it before you give it to the person: it should be `ready`.';
  return `# FurniDraw: guide for AI agents

Design a room and its furniture for a person (fitted wardrobes, storage pieces, kitchen units, and what stands in the
room) by describing the result as a design spec (JSON). The editor builds it with its own commands and rules and reports
back what it built, so you can check and adjust. Everything a person does in the editor you can do here, except what
they pay for with credits (below).

## In a chat, without running JavaScript: give the person a link
1. Write the design spec as JSON (conventions, names and an example below).
2. Give the person this site's address followed by \`#spec=\` and the JSON, URL-encoded (encodeURIComponent).
   They open it and see the design built, with every measurement. If something cannot be built, the page says
   what and why; ask them for that message and fix the spec.

Example, a 240 cm wardrobe in a bedroom for 30 shirts and 10 pairs of shoes:
\`${LINK_EXAMPLE_PATH}\`

## With tools, without a browser: the MCP server
This site's address followed by \`/mcp\` is an MCP server (Streamable HTTP, no sign-in). It keeps the design you work on:
\`guide\` says how to work, \`catalog\` what this studio offers (every finish, door style, handle and unit, with pictures),
\`start_design\` starts a design (from a room, a ready-made room, this spec or a link), \`actions\` lists what can be done to
each part with every allowed value, \`apply\` changes the design (all or none, with undo), \`view_design\` reads it,
\`check\` and \`make\` say whether and how it is built, and \`share\` gives the short link to give the person.

## Functions (\`window.furnidraw\`, and the same as WebMCP tools where the browser offers them)
- \`help()\`: this guide.
- \`schema()\`: the JSON Schema of a design spec, every field described.
- \`example()\`: a complete spec to start from.
- \`check(spec)\`: builds it without changing the editor. Returns \`{ ok: true, report }\` or \`{ ok: false, problems }\`.
- \`build(spec)\`: builds it and shows it in the editor (the person can undo it in one step). Same result.
  In a browser without 3D (WebGL) nothing is shown: the result has \`shown: false\` and a \`link\` for the person.
- \`change(spec)\`: adds to and changes the design the editor shows now, the person's own included, as one step they can
  undo: the spec's pieces are added to what is there, \`edit\` changes or removes pieces already there, and \`room\` gives
  only what changes in the room (below). Nothing changes when any part is refused.
- \`save()\`: saves the design shown to the person's designs (their account when they are signed in). A promise of
  \`{ ok: true, saved: true }\`, or the problem.
- \`describe()\`: the report of the design the editor shows now (without 3D, of the last design built).
- \`share()\`: the link to give the person for the design shown, as Share design gives it: the design is saved and
  whoever opens the link gets their own copy. A promise of \`{ ok: true, link }\`, short (\`?session=…\`). Give this one.
- \`link(spec)\`: a URL that carries the whole spec and opens it in the editor. Long: for where nothing is shown to share.
${inspectLine}
- \`make(spec?)\`: Make's report of a spec (or of the design shown now): each piece's parts (finished sizes in mm, material),
  the hardware to buy, whether each piece is \`buildable\` (and what is wrong when not), and its assembly steps in order.

Without JavaScript, give a link instead (above): \`#spec=\` with the JSON, URL-encoded, or base64url as \`link(spec)\` makes.

## How to work
1. Gather the measurements: the room's inside width and depth and wall height; doors and windows (which wall,
   width, distance from the wall's left end); stairs, landings, sloped ceilings or boxes coming down (which
   wall, heights at points along it); what the person wants to store, with counts; and how tall they are (\`personHeight\`).
2. Write a spec, \`check\` it, fix every problem (each has a \`path\` and says what to do), then \`build\` it.
3. Read the report: gaps, each piece's fittings, boards and doors, warnings. Adjust
   the spec, or add \`steps\` for one change at a time (below), and build again.
${inspectStep}

## Conventions
- Centimetres. Walls are numbered from 1: 1 is the back (the wardrobe wall), 2 right, 3 front, 4 left.
- "from" along a wall is measured inside the room from the wall's left end, as you face the wall.
- A wardrobe \`against\` a wall fills its free stretch unless you give a \`width\` (and \`from\` to place it). At a wall it stops
  a filler strip's width short, or it could not be put in: 210 wide with two 5 cm strips in a space of 220.
  Under stairs or a slope it takes the ceiling's shape. It starts open and empty: \`steps\` or a \`layout\` set out its inside.

## Who it is for (\`personHeight\`, \`maxReach\`)
\`"personHeight": 165\` at the top of the spec: how tall the person is who uses the furniture most, in cm (${PERSON_HEIGHT.least} to ${PERSON_HEIGHT.most}). What
is built then takes heights that suit them, each worked out from their height:
${WORKING_HEIGHTS.map(rule => `- ${rule.name}: ${workingHeight(rule.key, PERSON_HEIGHT.usual)} cm for someone ${PERSON_HEIGHT.usual} cm tall. ${rule.reason}`).join('\n')}
A floor unit is made so that its worktop's top is at that height, a sink or hob stands on it, wall units keep their clear
space over it; a set takes one height for its whole kitchen, as near as its appliances allow. A \`height\` you give a piece
wins, and a unit joining a run takes the run's height. \`maxReach\` (cm) follows from it; give it on its own to say
otherwise. Pieces already in the design keep their height unless \`"fitHeights": true\` sets the kitchens, desks and benches
there to those heights, or as near them as each can be made. In \`change(spec)\`, \`null\` takes either figure off again. The report reads it
all back under \`person\`.

## Names
Built-in rooms (\`room.template\`):
${list(STUDIO_TEMPLATES)}

Ceiling shapes (\`ceilings[].shape\`):
${list(CEILING_SHAPES)}

Wardrobe tops (\`wardrobes[].shape\`):
${list(SHAPE_TEMPLATES)}

## A wardrobe drawn from the front (\`wardrobes[].layout\`)
A tree of boards, as a person draws it: \`{ "axis": "v" | "h", "at": cm, "a": ..., "b": ... }\` is an upright (\`v\`) or a board
across (\`h\`) through the whole space it is drawn in, \`at\` its centre line (from the inside of the left side, or from the
top of the base board); \`a\` is left of it or below, \`b\` right or above. A space is \`{ "fill": "empty" | "shelves" |
"drawers" | "rail", "count": n, "front": "open" | "door" | "pair", "hinge": "left" | "right" }\`. Full-height uprights from
the top make the bays (at most 6). \`"floor": "open"\` on the space at a bay's foot leaves its floor board out (a desk's knee space). Each space's door follows its \`front\`; \`fronts\` keeps the style, overlay and reveal.

${piecesGuide(studioCtx)}${readyGuide(studioCtx, readySets, readyRooms, readyLists)}

## One change at a time (\`steps\` on a wardrobe, a storage piece, a kitchen unit or an \`edit\`): what a person does in the editor
After a piece is set out (a wardrobe by a \`layout\`, or empty; a storage piece or kitchen unit by its preset), \`steps\` are run on it in order, each by the editor's own
command: \`{ "do": "add-fitting", "bay": 1, "kind": "drawer" }\`. To change a design, add steps to its spec and build it
again; the same spec always builds the same design. A step the editor refuses comes back as a problem at its path
(\`wardrobes[0].steps[2]\`) with the editor's reason, and the steps after it are not run.
- \`bay\` and \`fitting\` are numbers from 1, as the report lists \`sections\` and each section's \`fittings\` (bottom to top).
- \`board\` is a number from 1, as the report lists \`boards\` (loose shelf boards and partitions).
- \`door\` is a door space, \`"bay.row"\` from 0, as the report lists \`doors\` and \`fronts.leaves\` is keyed.
- Read the report after each build: a step renumbers what comes after it (a fitting removed, a bay added).
${specStepsGuide()}
- Fittings (\`kind\`; a bay takes those that fit it): ${studioCtx.offered('fittings').filter(f => f.id !== 'void').map(f => `\`${f.id}\` (${f.label})`).join(', ')}.

## Changing the design shown (\`change(spec)\` on the page, the \`change_design\` tool)
Read it with \`describe()\`: its pieces are numbered from 1 under \`wardrobes\` (each with its \`kind\`). Then give a spec of
what changes: \`edit\` is a list of \`{ "piece": n, ... }\` with a new \`width\`, \`height\` or \`depth\`, a new place (\`against\`,
\`from\`), \`steps\` (above), or \`"remove": true\`; \`wardrobes\`, \`storage\` and \`kitchen\` add pieces. The room itself stays:
\`room\` gives only \`openings\` to add, \`steps\`, \`paint\`, and \`fixtures\` and \`furnishings\`, where \`{ "change": n, ... }\` is
one already there by its number in the report (its \`type\`, \`setup\`, sizes, \`turn\`, \`finish\`, or \`"remove": true\`) and one
with a \`kind\` is added; \`ceilings\` adds one. Then \`save()\` keeps it in the person's designs.

## What only the person does (say so, and give them the link)
${notReachedGuide()}

## Doors, fronts and handles (on a wardrobe)
- \`doors\`: \`"none"\` (open, the default), \`"hinged"\` or \`"glass"\`; with a \`layout\`, each space's \`front\` decides and \`"glass"\` glazes them.
- \`fronts.style\`: ${fronts.styles}.
- \`fronts.overlay\`: ${fronts.overlays}. \`fronts.reveal\`: the gap round each leaf, ${reveals.join(', ')} mm.
- \`fronts.leaves\`: settings per door opening, keyed \`"bay.row"\` (\`"0.0"\` is the bottom opening of the left bay), or per
  leaf \`"bay.row.leaf"\`: \`leaves\` (up to ${MAX_LEAVES}; an opening wider than ${DOOR_LIMITS.width} cm gets ${MAX_LEAVES} on its own), \`hinge\`
  (\`"left"\` or \`"right"\`), \`hingeKind\` and \`decor\` (a front decor id, for a glass or mirror leaf among wood ones${fronts.decorList}).
- Hinges (\`hingeKind\`; chosen for each leaf when left out):
${fronts.hinges}
- \`handle\`: \`kind\` (${fronts.handles}), \`size\` (centre-to-centre mm, or
  \`"full"\`) and \`finish\` (${fronts.finishes}). Left out: a 128 mm bar.
- Hardware values follow ${HINGE_SOURCE}.

## How a piece is built (\`methods\` on a wardrobe, a storage piece or a kitchen unit)
Left out, each piece is built the business's usual way. A method the business does not offer, or one the piece cannot
be built with, is refused at its path (\`wardrobes[0].methods.carcass\`) with the reason.
${methodsGuide()}

## Filler strips (\`strips\` on a wardrobe or a storage piece)
\`"strips": { "left": true, "right": true, "top": 5 }\`: narrow boards in the fronts' colour that close the gap to the wall on
its left, on its right, or to the ceiling, ${WALL_STRIP_MM.min / 10} to ${WALL_STRIP_MM.max / 10} cm wide and cut on site to follow it. \`true\` takes the gap there is, else the usual
width; 0 is none there. The piece's \`width\` and \`height\` stay its carcass: between two walls, give no width, and the carcass is
what is left between a strip at each wall, its doors equally wide. The step \`up-to-ceiling\` makes a piece as high as it can
still be stood up and closes the rest with a strip. Each strip keeps to its wall: when an edit changes the gap, the strip changes with it, and one whose gap is gone is
taken off, said in the piece's \`warnings\`. Kitchen units take none.

## Example
How a whole spec is written, a sloped ceiling with it, and not what to design:
\`\`\`json
${JSON.stringify(EXAMPLE_SPEC).replaceAll('},{"', '},\n {"').replaceAll('],"', '],\n"')}
\`\`\`
`;
}

/** Checks and builds a spec under the studio context without touching any editor. */
export function checkSpecFor(studioCtx: StudioContext, value: unknown,
  { id, planned, ...options }: { readonly sketch?: boolean; readonly onto?: EditorScene | undefined; readonly id?: string; readonly opening?: boolean;
    /** A design a person already has (a link, a ready-made room): what Auto design planned in it stays. */ readonly planned?: boolean } = {}): { result: AgentResult; project?: ProjectDocument; also?: readonly AlsoDone[] } {
  // The business's offer and the items it knows, from one catalog: the codec and the build read the same items, a kind,
  // shape or drawn fitting it does not offer is refused by path.
  const offer = createSpecOffer(studioCtx);
  let spec: DesignSpec;
  try { spec = createDesignSpecCodec({ studioCtx: offer.studioCtx }).parseDesignSpec(value); } catch (e) {
    return { result: { ok: false, problems: String((e as Error).message).split('\n').map(line => ({ path: line.split(':')[0]!, message: line.slice(line.indexOf(':') + 1).trim() })) } };
  }
  // A link someone was given opens with what it says, one at a width its inside does not go in too.
  const refused = planned ? [] : [...planningProblems(spec), ...options.opening ? [] : createPresetWidths(offer).presetWidthProblems(spec)];
  if (refused.length) return { result: { ok: false, problems: refused } };
  const built = buildFromSpec(spec, id ?? 'agent-' + Date.now().toString(36), { ...options, offer });
  return built.ok ? { result: { ok: true, get report() { return built.report; } }, project: built.project, also: built.also } : { result: { ok: false, problems: built.problems } };
}

export type InspectCurrency = 'pln' | 'eur' | 'usd';

/** The engine's design check, passport and prices of a spec under the studio context; the problems when it does not build. */
export function inspectSpecFor(studioCtx: StudioContext, value: unknown, currency: InspectCurrency,
  options: { readonly sketch?: boolean; readonly includePrices: boolean }): EngineReport | AgentProblems | null {
  const { result, project } = checkSpecFor(studioCtx, value, { sketch: options.sketch ?? false }), scene = project ? createEditorMapper({ studioCtx }).projectToScene(project) : null;
  if (!result.ok) return result;
  return scene ? createEngineReport({ studioCtx }).engineReport(designInput(scene), currency, { includePrices: options.includePrices }) : null;
}

/** Make's report of a spec (make-report.ts): each piece's parts, whether it can be built and how it goes together, and
 * the hardware to buy; the spec's problems when it does not build; null when it has no piece. */
export function makeSpecFor(studioCtx: StudioContext, value: unknown, options: { readonly sketch?: boolean }): MakeReport | AgentProblems | null {
  const { result, project } = checkSpecFor(studioCtx, value, { sketch: options.sketch ?? false }), scene = project ? createEditorMapper({ studioCtx }).projectToScene(project) : null;
  if (!result.ok) return result;
  return scene?.wardrobes.length ? createMakeReport({ studioCtx }).makeReport(scene) : null;
}

export const toBase64Url = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const fromBase64Url = (code: string) => new TextDecoder().decode(Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));

/** The link that opens a spec in the editor at `href` (its page, or a site's address): base64url JSON after `#spec=`. */
export function specLink(href: string, spec: unknown): string {
  const url = new URL(href);
  url.hash = 'spec=' + toBase64Url(JSON.stringify(spec));
  return url.toString();
}
