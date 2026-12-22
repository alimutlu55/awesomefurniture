import { notReached } from '../application/spec/agent-reach';
import { STUDIO_TEMPLATES } from '../domain/studio/studio-templates';
import { everyAction } from './agent-actions';
import { CATALOG_TOPICS } from './agent-catalog-topics';

/**
 * The MCP server's guide: one page on how to work here, with no lists of names (the catalog and actions tools give those,
 * from the request's business). It says what an agent would otherwise find out by trying: the units, that changes go one
 * at a time, what undo takes back, that an answer's warnings say what was built where it is not what was asked, how a
 * finding is fixed, and what these tools do not do. `guide {topic: "actions"}` lists every action there is, read from the
 * step registries; `guide {topic: "spec"}` is the design spec in full (agentGuide, the same text as /llms.txt).
 */
export interface ToolGuideOptions {
  /** How share links: short (the design saved), long (the link carries it), or no share tool. */
  readonly share: 'short' | 'long' | null;
  readonly check: boolean;
  /** Whether the business's ready-made rooms can be started from. */
  readonly readyRooms: boolean;
}

const SHAPES = STUDIO_TEMPLATES.map(shape => `"${shape.id}"`).join(', ');

export function agentToolGuide(studio: string, { share, check, readyRooms }: ToolGuideOptions): string {
  const checking = check ? '\n6. **check**: whether it is ready to build. **make**: each piece\'s parts, hardware and assembly order.'
    : '\n6. **make**: each piece\'s parts, hardware and assembly order.';
  const sharing = share === 'short' ? '\n7. **share**: the link to give the person (short; it opens the design in the editor as their own copy). Give it once the design is as they want it.'
    : share === 'long' ? '\n7. **share**: the link to give the person; it carries the whole design, so give it whole. Give it once the design is as they want it.' : '';
  const template = readyRooms ? `a ready-made room with its furniture in it (\`{"template": id}\`, an id of catalog topic \`rooms\`), an empty room by its shape (\`{"template": shape}\`: ${SHAPES})`
    : `an empty room by its shape (\`{"template": shape}\`: ${SHAPES})`;
  const fixing = check ? `
## Fixing what check finds
- A finding names its \`piece\`, what was \`measured\` against which \`limit\` (millimetres), and under \`apply\` the actions that fix
  it, where there are any: send those to apply as they are.
- With none, \`why\` says what a workshop would do. A door that opens under 90°: \`move\` the piece \`limit\` clear of what it
  meets (millimetres there), or hang its doors on the other side (\`door-hang\`).
- \`warnings\` gives each piece's warnings, the same ones view_design gives. \`ready\` is about blocking findings only: read the
  warnings too.
` : '';
  return `# Designing furniture with ${studio}

You design a room and its furniture (wardrobes, storage pieces, kitchen units, fixtures, loose furniture) for a person,
in the editor's own rules: what these tools build is what the person's editor opens.

## Units and names
- Every size you give or read in a design is in centimetres. check and make measure in millimetres (a finding's \`measured\`
  and \`limit\`, a part's sizes): divide by 10 before you give one to an action.
- Walls are numbered from 1 round the room: of four, 1 is the back, 2 right, 3 front, 4 left. A place
  along one is measured inside, from its left end as you face it: \`from\` to a piece's left side, \`at\` to a fixture's middle.
- The plan has its own measure: \`x\` to the right and \`z\` down the page of a floor plan (view_design \`{"part": "room"}\`
  gives every corner, wall and enclosed room in it). A wall has two faces: its front, which \`from\` is measured on, and its
  back, where another room is behind it. Walls, corners and openings keep their numbers when others come and go.
- Pieces are numbered from 1 as view_design lists them. Inside a piece, bays, fittings (within their bay) and loose boards
  are numbered from 1; a door is named by the space it is on, "bay.row" counted from 0 ("0.0" is the left bay's lowest), or
  one leaf, "bay.row.leaf". An action that adds or removes something renumbers what comes after it: read the answer.

## How to work
First read \`guide {"topic": "design"}\`: one way of working for anything built in.
1. **catalog**: what this studio offers, by topic (${CATALOG_TOPICS.map(t => t.key).join(', ')}). Each item has the id the
   other tools take, its name, picture or colour, and what it fits. Ask for a part (\`"part": "fronts"\`), a type, words,
   or the colour nearest a hex (\`"colour": "#1f3a5f"\`).
2. **start_design**: from an empty room (\`{"room": {"width": 400, "depth": 350, "height": 250}}\`), a plan drawn by its
   measurements (below), ${template},
   a whole design spec (\`{"spec": ...}\`) or the person's link (\`{"from": url}\`). Keep the \`design\` id and its \`revision\`.
   Ask how tall the person is and apply it first, so heights suit them: \`{"do": "person", "height": 165}\`
   (\`"fit": true\` sets the pieces already there too).
3. **actions**: what can be done now to a part, each action with its fields and every value it may take there, and what
   cannot be done now with the reason. \`{"design"}\` is the room (adding pieces, walls, paint); \`"wall"\`, \`"corner"\`,
   \`"opening"\` or \`"ceiling"\` one part of it; \`{"design", "piece": 1}\` a piece; add \`"bay"\`, \`"fitting"\`, \`"board"\` or
   \`"door"\` to go inside it. Each example is one this part takes as it stands now. \`guide {"topic": "actions"}\` lists every action there is.
4. **apply** \`{"design", "revision", "actions": [{"do": ..., ...}]}\`: all the actions or none. The room's own actions are
   done first, then changes to pieces already there, then what is added, each in the order given.
   One apply at a time: each answer gives the new \`revision\`, which the next apply names, so a second apply sent before the
   first is answered is refused. \`[{"do": "undo"}]\`, alone, takes back the whole last apply (every action in it); sent
   again, it puts that apply back.
5. **view_design**: the design as exact text. The short one shows every wall and every piece; \`"part": "all"\` is everything
   in one answer, every piece with its inside; \`"piece": n\` one piece in full; \`"part": "room"\` the plan. (\`"drawing": "plan"\`,
   or \`"piece": n, "drawing": "front"\`, draws it as SVG.)${checking}${sharing}

## Building from measurements
A plan is drawn wall by wall, a piece built board by board at exact places, anything stands anywhere at any angle:
\`guide {"topic": "measurements"}\` says how.

## Reading the answers
- Every apply answers with \`changed\`: only what reads differently now. \`pieces\` gives the fields that changed (a new piece
  whole), \`walls\` the walls as they are now, \`gone\` and \`renumbered\` the piece numbers. The rest is as it was: do not
  view it again.
- \`review\` is what is badly planned, by \`pieces\` or \`wall\`, with the \`fix\`: new faults after an apply, all in view_design.
  None of it stops the design being built; mend each, or tell the person why it stays.
- A wall: \`floorRow\` stands along it, \`wallRow\` is at the height of wall cabinets, \`sideOn\` a piece of the next wall that
  takes the corner. \`freeAtFloor\`, \`freeAtWallCabinets\` and \`freeFullHeight\` have nothing in them; \`facedBy\` opens into the
  stretch from its end, and a cabinet there keeps \`strip\` clear of it and the room its doors need.
- A piece: \`across\` is from its left side, \`up\` off the room's floor. Heights in actions are above its inside floor
  (\`insideFloor\`), and so are a fitting's \`from\` and a shelf's \`at\`. \`open\` is each empty space inside, \`noDoor\` each
  opening without a door, \`hidden\` the front behind the row that turns at the corner, \`empty\` nothing inside; \`dress\` is
  finishes, fronts, handles, each said once with its pieces. \`colours\` names each finish.
- A front or board says what it belongs to: \`door\`, \`board\`, or the \`bay\` and \`fitting\` it came with; \`behind\` is the door over
  it, \`closes\` the openings one door covers. A fitting's own \`front\`, \`hinge\`, \`tiers\`, \`tray\` and \`mm\` are told where it has them.
- \`"piece": n\` adds \`around\` (what is beside, before, over, under and behind it, by number, and how far \`away\`) and the sizes
  it, a fitting and a door leaf are made in (\`canBe\`, \`heightCanBe\`, \`leafCanBe\`); \`"part": "room"\` adds \`around\` to all in it.
- Read each piece's \`warnings\`: an action can be done and still not give what was asked (a door style made plain,
  \`dress.fronts.madeAs\`; a step in the worktop). The warning says what to change.
- In actions, a choice's \`means\` say what each value is, or \`catalog\` where to read it; its \`notes\` say which values would
  not come out as named; \`notNow\` what cannot be taken now, why, and what to do first (a door too wide: more \`bays\`). What
  stands round a piece can stop a number before its \`max\`.
- A refusal names the action and its field (\`actions[2].decor\`), why, and what is allowed. Nothing was changed: correct it
  and send every action again.
${fixing}
## What these tools do not do
${notReached().map(reason => `- ${reason}`).join('\n')}
- One loose board cannot have a finish of its own: a piece's boards take their finish by part (\`finish\`); a
  door leaf and a drawer front can each have their own.
- A fixture moves along its own wall (\`change-fixture\` with \`at\`): to put it on another wall, take it out and add one there.
- A kitchen unit's settings (plinth height, worktop thickness) are its own: set them on each unit of a run. A run turns a
  corner only as a ready-made set does (catalog topic \`sets\`).
- The person's own saved designs are not reached from here: \`{"from": link}\` starts a copy of one they share.

## Writing a whole design at once
\`guide {"topic": "spec"}\` gives the design spec in full; start_design takes one as \`spec\`, and the room's \`add\` action takes
one piece of it.
`;
}

const PARTS = [
  ['room', 'The room: `{"do": ...}` with no "piece"'],
  ['wall', 'A wall of the room: with "wall"'],
  ['corner', 'A corner of the plan: with "corner"'],
  ['opening', 'A door, window or archway: with "opening"'],
  ['ceiling', 'A ceiling shape: with "ceiling"'],
  ['piece', 'A piece: with "piece"'],
  ['bay', 'A bay: with "piece" and "bay"'],
  ['fitting', 'A fitting: with "piece", "bay" and "fitting"'],
  ['board', 'A loose board: with "piece" and "board"'],
  ['door', 'A door: with "piece" and "door"'],
] as const;

/** Building from measurements, in full: a plan wall by wall, a piece board by board, where anything stands. The guide's
 * own page points here, so it stays one page. */
export function agentMeasurementsGuide(): string {
  return `# Building from measurements

Nothing here needs a ready-made shape: the same actions a ready-made room or piece is made of are yours one at a time.
The plan has its own measure: \`x\` to the right and \`z\` down the page of a floor plan, in centimetres, from one origin.
view_design \`{"part": "room"}\` gives every corner's x and z, each wall's two corners, thickness, height and the way it faces,
each opening's middle, and the enclosed rooms the walls make with their area. A wall is drawn on its centre line; its
\`length\` is its front face inside the room. \`"drawing": "plan"\` draws all of it.

- **A plan.** start_design takes \`{"room": {"height": 260, "thickness": 20, "outline": [[0, 0], [900, 0], [900, 600], [0, 600]],
  "walls": [{"from": [500, 0], "to": [500, 600], "thickness": 10}]}}\`: the outer walls corner to corner in order (wall 1 from
  the first corner to the second), then walls from point to point at any angle, each with its own thickness and height. A
  wall that ends on another joins it there; walls that close a loop make a room. Afterwards: \`add-wall\` between any two
  points, \`move-corner\`, \`join-corners\`, \`move-wall\`, \`wall-length\`, \`wall-size\`, \`split-wall\`, \`remove-wall\`, and \`paint\`
  with \`wall\` for one wall's own colour. An opening goes in by its wall and \`from\`, or by the point it is at (\`"at": [x, z]\`).
- **A piece's inside.** \`place-shelf\`, \`place-partition\` and \`place-fitting\` put a board or a fitting at an exact place;
  \`move-fitting\`, \`fitting-edge\`, \`fitting-width\`, \`board-width\`, \`board-height\` and \`move-board\` set where each one is and
  how long; \`carcass-thickness\`, \`board-thickness\` and \`fitting-thickness\` set the board each is cut from. Heights inside a
  piece are measured from its inside floor (\`insideFloor\` above the room's floor), widths from the bay's left side inside:
  view_design gives every fitting and board in those numbers. \`door-across\`, \`door-leaves\` and \`door-hinge\` hang a door
  over exactly the spaces named, with as many leaves, on the side named.
- **Exact, or refused.** These actions do what was asked to the millimetre or change nothing and say why, with the
  nearest place or size that can be taken. Nothing is moved to somewhere else without saying so.
- **Where anything stands.** A piece, a fixture and a furnishing each report their \`x\`, \`z\` and \`turn\`; \`move\` takes a
  wall and \`from\`, or \`place\` anywhere on the floor at any angle.
- **Order in one apply.** The room's own actions (walls, corners, openings, ceilings, then paint) are done first, then the
  changes to pieces already there, then what is added, each group in the order given: where the order between groups
  matters, send two applies.
- **Numbers.** Walls, corners, openings and ceiling shapes keep their numbers when others are added or taken out, and a
  new one takes the next number; rooms are numbered by the walls round them. Pieces, fixtures, furnishings, fittings and
  boards are renumbered when one is taken out: read the answer.
`;
}

/** Every action there is, by the part it is done to: what an agent can do here, in one list. */
export function agentActionsGuide(): string {
  const all = everyAction();
  return `# Every action there is

apply takes these as \`{"do": key, ...its fields}\`. The actions tool says which a part takes now, each field, and every
value it may take there: ask it before applying.

${PARTS.map(([part, title]) => `## ${title}\n${all.filter(a => a.part === part).map(a => `- \`${a.do}\`: ${a.does}`).join('\n')}`).join('\n\n')}

## Taking a change back
- \`undo\`: alone in its apply, takes back the whole last apply; sent again, it puts that apply back.
`;
}
