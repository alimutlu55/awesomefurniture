/**
 * The sections of the left bar: everything a person chooses from, in the order they stand. One list for the whole editor.
 * The bar shows those that what is chosen has a tool for (contextual-actions.js), so its content is always that part's own:
 * Fronts of a wardrobe, of one door or of one drawer. The tool a section opens with stands on no other bar beside it.
 * A new section is one entry; a new part of a design needs none, only tools named here.
 */
export type SectionId = 'add' | 'type' | 'size' | 'fittings' | 'fronts' | 'finish' | 'paint' | 'legs' | 'make' | 'drawings';

export interface LeftBarSection {
  readonly id: SectionId;
  readonly label: string;
  /** Its icon, by its name among the editor's own (editor-format.js). */
  readonly icon: string;
  /** The tools whose panel it shows. For a selection that has several of them it opens with the first. */
  readonly tools: readonly string[];
  /** The tools its panel holds besides. They stand on no other bar beside it. */
  readonly holds?: readonly string[];
}

/** The page of what a workshop needs of the design as a whole. */
export const WORKSHOP = 'workshop';
/** What is made of a design for the workshop, in the order it stands on that page (drawings-page.ts says how each looks). */
export const WORKSHOP_TOOLS = ['check', 'storage', 'drawings', 'cutting-list', 'pictures', 'share'] as const;
export type WorkshopToolId = typeof WORKSHOP_TOOLS[number];

export const LEFT_BAR_SECTIONS: readonly LeftBarSection[] = [
  { id: 'add', label: 'Add', icon: 'plus', tools: ['add', 'new'] },
  { id: 'type', label: 'Type', icon: 'fixture-type', tools: ['fixture-type', 'furnishing-type'] },
  { id: 'size', label: 'Size', icon: 'sliders', tools: ['resize', 'opening-size', 'room-size', 'wall-size', 'ceiling-size', 'fixture-size', 'door-opens'], holds: ['sketch'] },
  { id: 'fittings', label: 'Fittings', icon: 'stores', tools: ['add-item'], holds: ['auto'] },
  { id: 'fronts', label: 'Fronts', icon: 'doors', tools: ['handles', 'leaf-front', 'drawer-front', 'all-doors'] },
  { id: 'finish', label: 'Finish', icon: 'material', tools: ['fronts', 'leaf-material', 'drawer-material', 'all-finish', 'fixture-finish'], holds: ['copy-finish'] },
  { id: 'paint', label: 'Paint', icon: 'material', tools: ['wall-paint', 'room-paint'] },
  { id: 'legs', label: 'Legs & top', icon: 'legs-top', tools: ['legs-top'] },
  { id: 'make', label: 'Make', icon: 'make', tools: ['make'], holds: ['make-assembly', 'make-parts', 'make-measures', 'make-fronts', 'make-view'] },
  { id: 'drawings', label: 'Drawings', icon: 'drawings', tools: [WORKSHOP], holds: WORKSHOP_TOOLS },
];

export const leftBarSection = (id: SectionId) => LEFT_BAR_SECTIONS.find(section => section.id === id)!;
/** The section a tool opens; undefined: the tool is not the left bar's. */
export const sectionOf = (tool: string) => LEFT_BAR_SECTIONS.find(section => section.tools.includes(tool));
/** Which of a selection's `tools` opens the section; undefined: it has none. */
export const sectionTool = (id: SectionId, tools: readonly string[]) => leftBarSection(id).tools.find(tool => tools.includes(tool));
/** Whether a selection's `tool` is the one its section opens with: of several that belong to one section (the size of a room
 * door, and the way it opens) the others are on the toolbar. */
export function opensSection(tool: string, tools: readonly string[]): boolean {
  const section = sectionOf(tool);
  return !!section && sectionTool(section.id, tools) === tool;
}
/** Whether a section's panel holds the tool: beside the room that is where a person finds it. */
export const heldBySection = (tool: string) => LEFT_BAR_SECTIONS.some(({ holds }) => holds?.includes(tool));

/** The sections for what is chosen: those of its own `tools`, and after them those of `also`, the design's that stand with them. */
export function sectionsFor(tools: readonly string[], also: readonly string[] = []): SectionId[] {
  const has = (of: readonly string[]) => LEFT_BAR_SECTIONS.map(({ id }) => id).filter(id => sectionTool(id, of) !== undefined);
  const own = has(tools);
  return [...own, ...has(also).filter(id => !own.includes(id))];
}

export interface Moment {
  /** The section that is open. */
  readonly showing: SectionId;
  /** The tools of what was chosen until now, and of what is. */
  readonly before: readonly string[];
  readonly tools: readonly string[];
  /** Something is chosen now; without it a change goes to the whole design. */
  readonly chosen: boolean;
  /** What is chosen came into the design just now. */
  readonly added: boolean;
}
/** Whether the open section stays once something else is chosen. Another part that has it too keeps it, so a finish is given
 * to one piece after the other; what was just added keeps the section it came from, so the next can follow. With nothing
 * chosen any more only what is the design's own stays: a panel for one piece does not turn into one for every piece. */
export function staysOpen({ showing, before, tools, chosen, added }: Moment): boolean {
  const tool = sectionTool(showing, tools);
  return chosen ? tool !== undefined || added : tool !== undefined && tool === sectionTool(showing, before);
}
