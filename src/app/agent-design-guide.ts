import { stacked } from './agent-examples';
import { FITTINGS, type FittingKind } from '../domain/wardrobe/fittings';
import { PRACTICE_RULES } from '../domain/practice/practice-rules';
import { DEFAULT_REACH } from '../domain/wardrobe/max-reach';
import { shelfSpanFor } from '../domain/wardrobe/carcass';
import { CASING_WIDTH } from '../domain/studio/opening-fit';
import { FIXTURES } from '../domain/studio/fixtures/fixture-kinds';
import { FURNISHINGS } from '../domain/studio/furnishings/furnishing-kinds';
import type { SizeRanges } from '../domain/furniture/size-kinds';
import { DOOR_LIMITS } from '../domain/wardrobe/door-layout';
import { SLIDING_LIMITS } from '../domain/wardrobe/sliding-doors';
import { KEPT_PURPOSES, purposeDef } from '../domain/wardrobe/purposes';

/**
 * `guide {"topic": "design"}`: one way of working for anything built in, for the agent that designs it, never a recipe for
 * one kind of furniture (the owner, 2026-12-22: "a framework to build things"). The agent decides what it becomes; this
 * holds what any of it must get right. What there is to build with is read from the registry (FITTINGS), and what is true
 * of one kind alone is a planning rule in its own words (PRACTICE_RULES). The example shows the form, not a design;
 * agent-design-guide.test.ts builds it. Whole designs in one call are held by agent-whole-designs.test.ts.
 */
const EXAMPLE = {
  room: { width: 320, depth: 300, height: 255 },
  wardrobes: [{ against: 1, from: 0, width: 160, height: 220, steps: [{ do: 'bays', count: 2 }, ...stacked(1, ['drawer', 24], ['drawer', 24], ['short', 100]),
    { do: 'place-shelf', bay: 2, at: 40 }, { do: 'place-shelf', bay: 2, at: 80 }, { do: 'place-shelf', bay: 2, at: 120 }, { do: 'place-shelf', bay: 2, at: 160 }] }],
  kitchen: [
    { unit: 'base', against: 2, from: 60, width: 60, steps: [{ do: 'fill', bay: 1, purpose: 'cleaning' }] },
    { unit: 'base', against: 2, from: 120, width: 60, steps: [{ do: 'doors', layout: 'bay' }] },
    { unit: 'sink-top', against: 2, from: 121, width: 56 },
  ],
};
const named = (list: readonly { readonly key: string }[]) => list.map(entry => `\`${entry.key}\``).join(', ');
const span = ([least, most]: readonly [number, number]) => `${least} to ${most}`;
const lines = (list: readonly object[], by: string) => list.map(entry => JSON.stringify(entry)).join(by);

/** What a fitting needs of its bay and what it keeps, from its own entry. */
function block(kind: FittingKind): string {
  const f = FITTINGS.find(f => f.key === kind)!, { minWidth, maxWidth, minDepth } = f.fits as { minWidth?: number; maxWidth?: number; minDepth?: number };
  const keeps = (f.purposes ?? []).map(key => purposeDef(key)?.label.toLowerCase()).filter(label => label && label !== 'appliance');
  const room = [minWidth && (maxWidth ? `${minWidth} to ${maxWidth} wide` : `${minWidth} wide or more`), minDepth && `${minDepth} deep`].filter(Boolean).join(', ');
  return `- \`${kind}\` ${f.min} to ${f.max} high, ${room}: ${f.name.toLowerCase()}${keeps.length && keeps.length < 4 ? `, for ${keeps.join(', ')}` : ''}`;
}

/** What of a studio the guide is written for: the kitchen units and fittings it offers, how big its wardrobes are and how
 * low its storage pieces. The example has only what is offered. */
export interface GuideStudio {
  readonly units: readonly string[]; readonly fittings: readonly string[]; readonly sizes: { readonly tall: SizeRanges; readonly low: number };
}
export function agentDesignGuide({ units, fittings, sizes: { tall, low } }: GuideStudio): string {
  const offered = FITTINGS.filter(f => f.nature !== 'space' && fittings.includes(f.key)), kitchen = EXAMPLE.kitchen.every(u => units.includes(u.unit));
  const example = `{"spec": {"specVersion": 1,\n "room": ${JSON.stringify(EXAMPLE.room)},\n "wardrobes": [${lines(EXAMPLE.wardrobes, ',\n  ')}]${
    kitchen ? `,\n "kitchen": [${lines(EXAMPLE.kitchen, ',\n  ')}]` : ''}}}`;
  return `# Designing well

One way of working for anything built in, whatever it is for and whatever it is called. What it becomes is yours to decide;
this is what any of it has to get right. Write the whole of it in one start_design, read what comes back, mend it in one or two applies.

## 1. What is fixed
The walls and their heights, doors, windows and the floor they open over, a sloped ceiling, water, what stands there already.
Give all of it to the room: every answer is measured against it. Ask the person for what you do not know.

## 2. What it is for
List what is kept there, how many and how big, and what people do there: cook, dress, sit, read, come in with wet shoes. Every
thing on the list gets a place, near where it is first used; every place has something from the list. A space with nothing in
it is not finished, unless it is open on purpose (knees, pipes, something to look at): then say so to the person.

## 3. Divide the walls
- First what can only be in one place: the corners, what needs water, the tallest, a seat. The rest shares what is left.
- A wall has two levels, what stands on the floor and what hangs. Plan both along its whole length, their sides over each
  other and their tops level.
- Widths are a sum: side by side they make the wall, with no strip over. \`fit-to-wall\` makes a row as long as its wall; a
  \`filler\` closes a strip. A wardrobe from wall to wall gets a filler strip at each wall by itself (\`strips\`). \`wardrobes\` and \`storage\` stop ${CASING_WIDTH} cm short of a door or window, for its frame.
- In a corner one row ends before the other: the wall less how deep the other stands, less a 5 cm strip, so that both open.
  On a wall of 350 that is 350 - 58 - 5 = 287 beside base cabinets, 350 - 35 - 5 = 310 beside wall cabinets. A cabinet ends
  it, never a filler. What stands in the corner itself is behind the other row: a \`corner\` unit is made for that, any other
  needs a door's width of its front left open. Facing wall 1, wall 2 is on its right: wall 1's right end is where wall 2 starts, at 0.
- A shelf in 18 mm board spans ${shelfSpanFor(1.8)} cm. Wider than that: more \`bays\`.

Three kinds of cabinet, all divided and filled in the same way. The name is only where each is written in the spec:
- \`wardrobes\`: anything on the floor, a wall of it or one narrow piece, ${span(tall.h)} high, ${span(tall.w)} wide, ${span(tall.d)} deep. It starts open and empty.
- \`storage\`: from ${low} high, so what is low, or sat on, or hung on the wall (\`stand\`). A ready piece by name, or its shell to
  set out yourself: \`{"piece": id, "empty": true, "width": ..., "height": ..., "steps": [...]}\`.
- \`kitchen\`: units side by side that share a worktop and a plinth, others hung over them, appliances and a sink in them:
  any counter. \`corner\` takes the corner itself.

## 4. Fill each bay from the floor up
- Heights are a sum too: each thing starts where the one under it ends, all of them to the top. \`place-fitting\` (\`kind\`,
  \`from\`, \`height\`), \`place-shelf\` and \`place-partition\` (\`at\`) put them there exactly, or are refused with what fits.
- A space is as high as what is kept in it and room for a hand; what hangs needs its own length and 15 cm. Things differ
  in size, and so do the spaces for them.
- What is used every day goes between knee and eye, what is heavy low, what is seldom used on top. A hand reaches ${DEFAULT_REACH} cm off
  the floor: over that a rail or a shelf is not counted. A drawer is looked down into: none over about a metre.
- \`{"do": "fill", "bay": 1, "purpose": ...}\` sets a cabinet's bay out for ${KEPT_PURPOSES.map(key => `\`${key}\``).join(', ')} at once. Before its doors.

What there is to build with, in cm (more of each: catalog topic \`fittings\`):
${offered.map(f => block(f.key)).join('\n')}

What else the room holds is given with it, and cabinets keep clear of it: \`fixtures\` on a wall (${named(FIXTURES)}),
\`furnishings\` on the floor (${named(FURNISHINGS)}).

## 5. Close it
- What is on show can stay open, the rest gets a door (\`doors\`, \`door-on\`, \`door-across\`). Drawers and pull-outs have their
  own fronts and need none.
- A hinged leaf is at most ${DOOR_LIMITS.height} high and ${DOOR_LIMITS.width} wide; a wider space gets two. Higher: two rows, \`{"do": "doors", "layout": "rows"}\`, where two things meet at one
  height in every bay. Sliding doors: ${SLIDING_LIMITS.span} across, ${SLIDING_LIMITS.leafHeight} high; wider is two pieces side by side.
- A door that opens 90° before it meets something is good enough.

## 6. Read it against your list
\`roomFor\` is what it holds and \`notCounted\` what does not count, with why; \`empty\`, \`open\` and \`noDoor\` what is not done.
\`review\` is what is badly planned, by the rules below: none in an answer means none was found. Mend it and each \`warnings\`,
then \`check\`. Too little room: widen it or use another wall before you set it out again.

## What is so, and why
${PRACTICE_RULES.map(rule => `- ${rule.why}`).join('\n')}

## How a design is written
It shows the form and not what to design:
\`\`\`json
${example}
\`\`\`
`;
}
