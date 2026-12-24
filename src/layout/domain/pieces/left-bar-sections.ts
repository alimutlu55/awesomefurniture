/**
 * The sections of the left bar: everything a person chooses from, in the order they stand. One list for the whole editor.
 * A section opens by the tool of what is chosen that belongs to it (contextual-actions.js), so its content is always that
 * part's own: Fronts of a wardrobe, of one door or of one drawer. The tool a section opens with stands on no other bar
 * beside it. A new section is one entry; a new part of a design needs none, only tools named here.
 */
export type SectionId = 'add' | 'room' | 'fittings' | 'size' | 'finish' | 'fronts' | 'legs' | 'make';

/** What stands over a panel: its name, and what it is for. */
export interface SectionHeading { readonly title: string; readonly about: string }

export interface LeftBarSection {
  readonly id: SectionId;
  readonly label: string;
  /** What it is for, in one line under its name. A section without it has a head of its own: the pages of Add have names. */
  readonly about?: string;
  /** Its panels that are called something else or are for something else, by their tool, or by what they add to. */
  readonly called?: Readonly<Record<string, SectionHeading>>;
  /** Its icon, by its name among the editor's own (editor-format.js). */
  readonly icon: string;
  /** What it is about: the whole design, with nothing chosen in it, the part that is chosen, or how that is built. */
  readonly of: 'design' | 'part' | 'making';
  /** The tools whose panel it shows. For a selection that has several of them it opens with the first. */
  readonly tools: readonly string[];
  /** The tools its page has besides: the one its big card runs, and those in its lines. They stand on no other bar beside it. */
  readonly page?: { readonly card: string; readonly lines: readonly string[] };
}

/** The page of what a workshop needs: about the design as it stands, whatever of the furniture is chosen. */
export const WORKSHOP = 'workshop';
/** What is made of a design for the workshop, in the order it stands on that page (make-page.ts says how each looks). */
export const WORKSHOP_TOOLS = ['check', 'storage', 'drawings', 'cutting-list', 'pictures', 'share'] as const;
export type WorkshopToolId = typeof WORKSHOP_TOOLS[number];

/** The tools that change what a tap in the room does: Fronts of a piece chooses its columns. They open only when they are
 * asked for, and stay on for another piece that has the same tool. */
const MODES: readonly string[] = ['handles'];

export const LEFT_BAR_SECTIONS: readonly LeftBarSection[] = [
  { id: 'add', label: 'Add', icon: 'plus', of: 'design', tools: ['add'] },
  { id: 'room', label: 'Room', icon: 'room-wall', of: 'design', about: 'Set the size, then place doors, windows and walls', tools: ['new'],
    called: { wall: { title: 'This wall', about: 'What goes on the wall you chose' } } },
  { id: 'fittings', label: 'Fittings', icon: 'stores', of: 'part', about: 'Rails, shelves and drawers for the inside', tools: ['add-item'] },
  { id: 'size', label: 'Size', icon: 'sliders', of: 'part', about: 'Type a size, or drag the edges in the room',
    tools: ['resize', 'opening-size', 'room-size', 'wall-size', 'ceiling-size', 'fixture-size', 'fixture-type', 'furnishing-type', 'door-opens'],
    called: { 'fixture-type': { title: 'Type', about: 'Which kind it is, and how it is fitted' }, 'door-opens': { title: 'Opens', about: 'Which way the door opens' } } },
  { id: 'finish', label: 'Finish', icon: 'material', of: 'part', about: 'Boards, colours and wood for the piece',
    tools: ['fronts', 'leaf-material', 'drawer-material', 'all-finish', 'wall-paint', 'room-paint', 'fixture-finish'],
    called: { 'wall-paint': { title: 'Paint', about: 'Colours for the walls' }, 'fixture-finish': { title: 'Finish', about: 'What it is made of, and its colour' } } },
  { id: 'fronts', label: 'Fronts', icon: 'doors', of: 'part', about: 'Doors, their style and their handles', tools: ['handles', 'leaf-front', 'drawer-front', 'all-doors'] },
  { id: 'legs', label: 'Legs & top', icon: 'legs-top', of: 'part', about: 'What it stands on, its top and its sides', tools: ['legs-top'] },
  { id: 'make', label: 'Make', icon: 'make', of: 'making', about: 'Everything a workshop needs to build it', tools: ['make-parts', WORKSHOP],
    page: { card: 'make', lines: WORKSHOP_TOOLS } },
];

/** The sections a part just chosen opens on: the first of these it has. */
const FIRST: readonly SectionId[] = ['fittings', 'fronts', 'size', 'finish', 'legs', 'make'];

export const leftBarSection = (id: SectionId) => LEFT_BAR_SECTIONS.find(section => section.id === id)!;
/** What stands over the panel that `tool` opens in a section; undefined: the panel says it itself. */
export function sectionHeading(id: SectionId, tool: string): SectionHeading | undefined {
  const { label, about, called } = leftBarSection(id);
  return about === undefined ? undefined : called?.[tool] ?? { title: label, about };
}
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
/** Whether a section's page has the tool: beside it that is where a person finds it. */
export const onSectionPage = (tool: string) => LEFT_BAR_SECTIONS.some(({ page }) => page && (page.card === tool || page.lines.includes(tool)));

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
