import { stacked } from './agent-examples';
import { fitting } from '../domain/wardrobe/fittings';
import { PRACTICE_RULES } from '../domain/practice/practice-rules';
import { DEFAULT_REACH } from '../domain/wardrobe/max-reach';
import { shelfSpanFor } from '../domain/wardrobe/carcass';
import { DOOR_LIMITS } from '../domain/wardrobe/door-layout';
import { SLIDING_LIMITS } from '../domain/wardrobe/sliding-doors';
import { KEPT_PURPOSES, purposeDef } from '../domain/wardrobe/purposes';

/**
 * `guide {"topic": "design"}`: how a kitchen and a wardrobe wall are planned well, for the agent that designs them. The
 * order a designer works in is written here; why each thing matters is the planning rules' own words (PRACTICE_RULES), what
 * a cabinet can be filled for the purposes' own (KEPT_PURPOSES). The example is one start_design call for a whole kitchen:
 * agent-design-guide.test.ts sends it and holds it to every rule, so what the guide shows is what comes out.
 */
const fill = (purpose: string) => ({ do: 'fill', bay: 1, purpose }), doors = { do: 'doors', layout: 'bay' };
const base = (against: number, from: number, width: number, ...steps: object[]) => ({ unit: 'base', against, from, width, steps });
const upper = (against: number, from: number, width: number, purpose: string) => ({ unit: 'upper', against, from, width, height: 104, steps: [fill(purpose), doors] });
const EXAMPLE = {
  room: { width: 350, depth: 300, height: 255, openings: [{ kind: 'window', wall: 1, from: 94, width: 80, height: 110, sill: 105 }, { kind: 'door', wall: 3, from: 60, width: 90 }] },
  kitchen: [
    { unit: 'corner', against: 2, from: 0, width: 110 },
    { unit: 'filler', against: 1, from: 0, width: 4, height: 246 }, { unit: 'fridge', against: 1, from: 4, width: 60, height: 246 },
    base(1, 64, 30, fill('food')), base(1, 94, 80, doors), { unit: 'sink-top', against: 1, from: 106, width: 56 },
    { unit: 'dishwasher', against: 1, from: 174, width: 60 }, base(1, 234, 53, fill('utensils')),
    base(2, 110, 40, fill('utensils')), base(2, 150, 60, fill('cookware')), { unit: 'hob-top', against: 2, from: 150, width: 60 },
    base(2, 210, 43, fill('cookware')), base(2, 253, 43, fill('food')), { unit: 'filler', against: 2, from: 296, width: 4 },
    upper(2, 0, 100, 'food'), upper(2, 100, 50, 'food'), { unit: 'hood', against: 2, from: 150, width: 60 }, upper(2, 210, 43, 'food'), upper(2, 253, 47, 'food'),
    upper(1, 64, 30, 'dishes'), upper(1, 174, 60, 'dishes'), upper(1, 234, 76, 'dishes'),
  ],
};
/** A wardrobe wall to wall and to the ceiling, too tall for one door: agent-design-guide.test.ts sends this one too. */
const WARDROBE = {
  room: { width: 300, depth: 360, height: 260, openings: [{ kind: 'door', wall: 3, from: 100, width: 80 }] },
  wardrobes: [{ against: 1, from: 0, width: 300, height: 257, steps: [{ do: 'bays', count: 4 },
    ...stacked(1, ['long', 180], ['seasonal', 60]), ...stacked(2, ['short', 90], ['short', 90], ['seasonal', 60]),
    ...stacked(3, ['drawer', 24], ['drawer', 24], ['sdrawer', 16], ['sdrawer', 16], ['folded', 33], ['folded', 33], ['seasonal', 34], ['seasonal', 60]),
    ...stacked(4, ['shoe', 18], ['shoe', 18], ['shoe', 18], ['shoe', 18], ['shoe', 18], ['short', 90], ['seasonal', 60]),
    { do: 'doors', layout: 'rows' }] }],
};
/** Each bay's fittings on a line of their own. */
const bayBreak = /\},\{(?="do":"(?:place-fitting","bay":\d,"kind":"[a-z]+","from":0,|doors"))/g;
const wardrobe = `{"spec": {"specVersion": 1,\n "room": ${JSON.stringify(WARDROBE.room)},\n "wardrobes": [${JSON.stringify(WARDROBE.wardrobes[0]).replace(bayBreak, '},\n  {')}]}}`;
/** How high a fitting is made, from its own entry. */
const high = (key: Parameters<typeof fitting>[0]) => { const f = fitting(key)!; return `${f.min} to ${f.max}`; };
/** One line for the room and one for each cabinet, so it reads as a list. */
const written = `{"spec": {"specVersion": 1,\n "room": ${JSON.stringify(EXAMPLE.room)},\n "kitchen": [\n  ${EXAMPLE.kitchen.map(u => JSON.stringify(u)).join(',\n  ')}\n ]}}`;

/** `units`: the kitchen units this studio offers. The example is given where it offers all of the example's. */
export function agentDesignGuide({ units }: { readonly units: readonly string[] }): string {
  const example = EXAMPLE.kitchen.every(u => units.includes(u.unit)) ? `
## A whole kitchen in one call
An L in a room of 350 by 300 cm, the window over the sink. start_design takes it as it stands:
\`\`\`json
${written}
\`\`\`
Facing wall 1, wall 2 is on its right: wall 1's right end is where wall 2 starts, at 0. So wall 1's cabinets end at
350 - 58 - 5 = 287: wall 2's row stands 58 cm in front, and a 5 cm strip, made for you, lets both open. Its wall cabinets end
at 350 - 35 - 5 = 310. The one in the corner is 100 wide: what is left of it is one door.
` : '';
  return `# Designing well

A kitchen is planned from what is fixed to what is free, a wardrobe from what is kept in it. Write the whole of it in one
start_design, read what comes back, mend it in one or two applies.

## The order for a kitchen
1. **The room**: its walls, doors, windows, and where the water is. Ask the person for what you do not know.
2. **The corners**: a \`corner\` unit where two rows meet, and the row on the other wall ended clear of it, by a cabinet and
   never a filler. Never a drawer unit there.
3. **Sink, dishwasher, hob, fridge**: the sink at the water or the window with the dishwasher beside it, the hob on its own
   stretch with worktop on both sides, the fridge at an end of a row.
4. **The rest of each row, to the wall**: cabinets 30 to 90 wide, side by side. \`fit-to-wall\` then makes the row as long as
   its wall; a \`filler\` closes a strip.
5. **The wall cabinets**, along every row and not only over the sink: sides over the sides below, a hood over the hob, none
   across a window, one in the corner, tops level with the tall cabinets (\`height\`).
6. **What each one keeps**: \`fill\` every bay for it (below). Plates by the dishwasher, pots by the hob, cutlery between
   them, food by the fridge. A cabinet with nothing in it is not finished. The one under the sink stays empty.
7. **Doors** on what has shelves: \`{"do": "doors", "layout": "bay"}\`. Drawers and pull-outs have their own fronts: no doors step.
8. **Read \`review\`** and each piece's \`warnings\`, mend them, then \`check\`. No \`review\` in an answer means
   nothing below was found. A door that opens 90° before it meets something is good enough.

## What fill keeps
\`{"do": "fill", "bay": 1, "purpose": ...}\` puts in the drawers, pull-out or shelves the bay takes, at the heights the things
need: ${KEPT_PURPOSES.map(key => `\`${key}\` (${purposeDef(key)!.label.toLowerCase()})`).join(', ')}. In a cabinet's \`steps\` it goes before its doors.
${example}
## A wardrobe
Ask what they own and hang. Make it as wide and as high as its wall allows, no bay wider than its shelves carry
(${shelfSpanFor(1.8)} cm in 18 mm board). Then set its inside out in the same call: \`bays\`, and each bay from the floor up with
\`place-fitting\`, each one starting where the one under it ends (\`from\`), all of them to the top. How high each is:
- \`short\`, shirts and jackets, ${high('short')}: two over each other in a bay. A rail over ${DEFAULT_REACH} cm off the
  floor is out of reach and not counted, a long one too.
- \`long\`, dresses and coats, ${high('long')}: as high as the longest piece and 15 more. \`pants\`, a trouser pull-out, ${high('pants')}.
- \`drawer\` about 24 and \`sdrawer\` ${high('sdrawer')} for small things: looked down into, no higher than about a metre off the floor.
- \`folded\` ${high('folded')} each, in a stack between the drawers and what a hand reaches. \`shoe\` ${high('shoe')} a rack, at the bottom.
- \`seasonal\`, boxes, ${high('seasonal')}: on top, over what a hand reaches.

A hinged door reaches ${DOOR_LIMITS.height} cm, sliding doors ${SLIDING_LIMITS.span} cm across and ${SLIDING_LIMITS.leafHeight} up. A taller wardrobe takes hinged doors in two rows,
the upper one over what is seldom used: let every bay have two fittings meet at one height (180 below), and
\`{"do": "doors", "layout": "rows"}\` puts the shelf board between them there. A wider one with sliding doors is two pieces side by side. In one call:
\`\`\`json
${wardrobe}
\`\`\`
That one holds 42 shirts, 9 long pieces, 48 folded and 10 pairs of shoes: 14 shirts, 9 long pieces or 2 pairs to a width
of 72 cm. Every answer says what it has \`roomFor\` now, and what is \`notCounted\` with why. Short of what they own: widen it, or put a
second wardrobe on another wall, before you rebuild it by hand.

## Why, rule by rule
What \`review\` looks for:
${PRACTICE_RULES.map(rule => `- ${rule.why}`).join('\n')}
`;
}
