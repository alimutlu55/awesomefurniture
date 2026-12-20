import { CATALOG_TOPICS } from './agent-catalog-topics';

/**
 * The MCP server's guide: one page on how to work here, with no lists of names (the catalog and actions tools give those,
 * from the request's business). The design spec in full, for an agent that writes a whole design at once, is
 * `guide {topic: "spec"}` (agentGuide, the same text as /llms.txt).
 */
export interface ToolGuideOptions {
  /** How share links: short (the design saved), long (the link carries it), or no share tool. */
  readonly share: 'short' | 'long' | null;
  readonly check: boolean;
}

export function agentToolGuide(studio: string, { share, check }: ToolGuideOptions): string {
  const checking = check ? '\n6. **check**: whether it is ready to build, each finding with its fix. **make**: each piece\'s parts, hardware and assembly order.'
    : '\n6. **make**: each piece\'s parts, hardware and assembly order.';
  const sharing = share === 'short' ? '\n7. **share**: the link to give the person (short; it opens the design in the editor as their own copy). Give it once the design is as they want it.'
    : share === 'long' ? '\n7. **share**: the link to give the person; it carries the whole design, so give it whole. Give it once the design is as they want it.' : '';
  return `# Designing furniture with ${studio}

You design a room and its furniture (wardrobes, storage pieces, kitchen units, fixtures, loose furniture) for a person,
in the editor's own rules. Every size is in centimetres. Walls are numbered from 1 round the room; a place along a wall,
\`from\`, is measured inside the room from the wall's left end as you face it.

## How to work
1. **catalog**: what this studio offers, by topic (${CATALOG_TOPICS.map(t => t.key).join(', ')}). Each item has the id the
   other tools take, its name, picture or colour, and what it fits. Ask for a part (\`"part": "fronts"\`), a type, words,
   or the colour nearest a hex (\`"colour": "#1f3a5f"\`).
2. **start_design**: from a room (\`{"room": {"width": 400, "depth": 350, "height": 250}}\`), a ready-made room
   (\`{"template": id}\`, catalog topic \`rooms\`), a whole design spec (\`{"spec": ...}\`) or the person's link (\`{"from": url}\`).
   Keep the \`design\` id and its \`revision\`.
3. **actions**: what can be done now to a part, each action with its fields and every value it may take there, and what
   cannot be done now with the reason. \`{"design"}\` is the room (adding pieces, walls, paint); \`{"design", "piece": 1}\` a
   piece; add \`"bay"\`, \`"fitting"\`, \`"board"\` or \`"door"\` to go inside it.
4. **apply** \`{"design", "revision", "actions": [{"do": ..., ...}]}\`: all the actions or none. A refusal names the action
   (\`actions[2].decor\`), says why and what is allowed: fix that one and apply again. \`[{"do": "undo"}]\` takes the last
   change back. A change made from an older revision is refused: view the design again first.
5. **view_design**: the design as it is: a summary, or \`"piece": n\` / \`"part": "room"\` in full.${checking}${sharing}

## Naming parts
Pieces are numbered from 1 as view_design lists them. Inside a piece, bays, fittings (within their bay) and loose boards
are numbered from 1; a door is named by its opening, "bay.row" counted from 0 ("0.0" is the left bay's lowest), or one
leaf, "bay.row.leaf". An action that adds or removes something renumbers what comes after it: read the answer.

## Writing a whole design at once
\`guide {"topic": "spec"}\` gives the design spec in full; start_design takes one as \`spec\`.
`;
}
