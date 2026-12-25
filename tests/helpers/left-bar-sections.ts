import { LEFT_BAR_SECTIONS, sectionOf, sectionTool } from '../../src/layout/domain/pieces/left-bar-sections';

/** Whether a selection's `tool` is the one its section opens with: of several that belong to one section (the size of a room
 * door, and the way it opens) the others are on the toolbar. */
export function opensSection(tool: string, tools: readonly string[]): boolean {
  const section = sectionOf(tool);
  return !!section && sectionTool(section.id, tools) === tool;
}
/** Whether a section's panel holds the tool: beside the room that is where a person finds it. */
export const heldBySection = (tool: string) => LEFT_BAR_SECTIONS.some(({ holds }) => holds?.includes(tool));
