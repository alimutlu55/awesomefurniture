import { leastBoard } from '../../layout/domain/kitchen/on-worktop';
import { ROOM_STEPS } from '../../spec/application/room-steps';
import { WALL_FINISHES } from '../../room/domain/studio-paint';
import { FINISHES, FIXTURES } from '../../design/domain/studio/fixtures/fixture-kinds';
import { FURNISHINGS, FURNISHING_FINISHES } from '../../design/domain/studio/furnishings/furnishing-kinds';
import type { StudioContext } from '../../catalogue/domain/studio-context';

/** The parts of the guide for what is not a wardrobe: storage pieces, kitchen units and the room's own, each with the
 * names the business offers (\`known\`) or the registry holds. A part with nothing offered is left out. */
export function piecesGuide(studioCtx: StudioContext): string {
  const storage = studioCtx.offered('piece-presets'), kitchen = studioCtx.offered('kitchen-presets');
  const ids = (items: readonly { id: string }[]) => items.map(item => `\`${item.id}\``).join(', ');
  const named = (items: readonly { id: string; label: string }[]) => items.map(item => `\`${item.id}\` (${item.label})`).join(', ');
  const finishes = <G extends string>(groups: readonly G[], all: Readonly<Record<G, readonly { id: string }[]>>) => groups.map(g => `${g}: ${all[g].map(f => f.id).join(', ')}`).join('; ');
  const hobs = studioCtx.offered('hob-kinds').map(kind => `\`${kind.id}\``).join(', ');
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
report says so. A sink's bowl hangs into the cabinet under it, so that one has no partition, shelf, drawer or oven there; with no
\`width\` and no place given, a sink is as wide as its cabinet holds. Given \`from\` or \`place\`, it stands there along the worktop, in
the middle of its depth; off the worktop, or where the cabinet has no room for it, it is refused with the nearest that works. A
change to the cabinet under it takes it along.
A hob is one of ${hobs}: give \`hob\` with it, or the \`hob-kind\` step. A hood given no place hangs over the hob that has none,
as wide as it, at the height its kind needs or level with the wall units beside it, and goes along with the hob. List it after the
hob; the wall units with no place are hung round it.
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
