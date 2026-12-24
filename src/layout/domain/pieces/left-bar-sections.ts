/**
 * The sections of the left bar: everything a person chooses from, in the order they stand. One list for the whole editor.
 * A section opens by the tool of what is chosen that belongs to it (contextual-actions.js), so its content is always that
 * part's own: Fronts of a wardrobe, of one door or of one drawer. The tool a section opens with stands on no other bar
 * beside it. A new section is one entry; a new part of a design needs none, only tools named here.
 */
export type SectionId = 'add' | 'room' | 'fittings' | 'size' | 'finish' | 'fronts' | 'legs' | 'make';

export interface LeftBarSection {
  readonly id: SectionId;
  readonly label: string;
  /** Its icon, by its name among the editor's own (editor-format.js). */
  readonly icon: string;
  /** What it is about: the whole design, with nothing chosen in it, the part that is chosen, or how that is built. */
  readonly of: 'design' | 'part' | 'making';
  /** The tools whose panel it shows. For a selection that has several of them it opens with the first. */
  readonly tools: readonly string[];
}

/** The tools that change what a tap in the room does: Make takes the piece apart, Fronts of a piece chooses its columns.
 * They open only when they are asked for, and stay on for another piece that has the same tool. */
const MODES: readonly string[] = ['make', 'handles'];

export const LEFT_BAR_SECTIONS: readonly LeftBarSection[] = [
  { id: 'add', label: 'Add', icon: 'plus', of: 'design', tools: ['add'] },
  { id: 'room', label: 'Room', icon: 'room-wall', of: 'design', tools: ['new'] },
  { id: 'fittings', label: 'Fittings', icon: 'stores', of: 'part', tools: ['add-item'] },
  { id: 'size', label: 'Size', icon: 'sliders', of: 'part',
    tools: ['resize', 'opening-size', 'room-size', 'wall-size', 'ceiling-size', 'fixture-size', 'fixture-type', 'furnishing-type', 'door-opens'] },
  { id: 'finish', label: 'Finish', icon: 'material', of: 'part',
    tools: ['fronts', 'leaf-material', 'drawer-material', 'all-finish', 'wall-paint', 'room-paint', 'fixture-finish'] },
  { id: 'fronts', label: 'Fronts', icon: 'doors', of: 'part', tools: ['handles', 'leaf-front', 'drawer-front', 'all-doors'] },
  { id: 'legs', label: 'Legs & top', icon: 'legs-top', of: 'part', tools: ['legs-top'] },
  { id: 'make', label: 'Make', icon: 'make', of: 'making', tools: ['make', 'make-parts'] },
];

/** The sections a part just chosen opens on: the first of these it has. */
const FIRST: readonly SectionId[] = ['fittings', 'fronts', 'size', 'finish', 'legs', 'make'];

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

export interface Moment {
  /** The section that is open; null: none. */
  readonly showing: SectionId | null;
  /** The tools of what was chosen until now, and of what is; null: nothing is chosen. */
  readonly before: readonly string[];
  readonly tools: readonly string[] | null;
  /** What is chosen came into the design just now. */
  readonly added: boolean;
  /** The section of the design as a whole, where a person starts with nothing chosen. */
  readonly home: SectionId;
}
/** The section that is open once something else is chosen. Another part that has it too keeps it, so a finish is given to
 * one piece after the other; what was just added keeps the section it came from, so the next can follow. */
export function nextSection({ showing, before, tools, added, home }: Moment): SectionId {
  if (!tools) return home;
  const opens = (id: SectionId) => {
    const tool = sectionTool(id, tools);
    return tool !== undefined && (!MODES.includes(tool) || (id === showing && tool === sectionTool(id, before)));
  };
  if (showing && (opens(showing) || (added && !sectionTool(showing, tools)))) return showing;
  return FIRST.find(opens) ?? home;
}
