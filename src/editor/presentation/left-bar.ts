import { LEFT_BAR_SECTIONS, leftBarSection, nextSection, sectionHeading, sectionOf, sectionTool, type LeftBarSection, type SectionId } from '../../layout/domain/pieces/left-bar-sections';
import { icon } from '../../kit/presentation/editor-format.js';
import type { Choice, createLeftBarChoice } from './left-bar-choice';
import type { createLeftBarHead } from './left-bar-head';
import type { createLeftBarPanels } from './left-bar-panels';

export interface LeftBarPorts {
  readonly document: Pick<Document, 'createElement'>;
  /** The editor's root, which says how the bar stands: `data-left-bar` is `open`, or `hidden` down to its icons; without it
   * there is no bar, and the panels lie over the room. */
  readonly app: HTMLElement;
  /** The button that hides the panel, and the one at the foot of the icons that shows it: the icons stand before it. */
  readonly hide: HTMLElement;
  readonly show: HTMLElement;
  /** Whether the editor is wide enough for the bar. */
  readonly wide: { readonly matches: boolean } & Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;
  readonly panels: Pick<ReturnType<typeof createLeftBarPanels>, 'listen' | 'section' | 'tool' | 'guest' | 'any' | 'close'>;
  /** What stands over the panel of the open section. */
  readonly head: Pick<ReturnType<typeof createLeftBarHead>, 'render' | 'listen'>;
  readonly choice: ReturnType<typeof createLeftBarChoice>;
  readonly changes: { listen(heard: () => void): () => void };
  /** How many edits the design has seen: another choice that came with one was made by it, not by a tap. */
  edits(): number;
  /** Whether this editor has the section at all (a business may offer no room, or no Make). */
  has(section: SectionId): boolean;
  /** Runs a tool that opens a panel: `asked` by the person, or because its section stays open for another choice. */
  run(tool: string, asked: boolean): void;
  /** Ends what a person is in the middle of (Measure, Copy finish, a board being placed), where a tap in the room is its own. */
  endTools(): void;
  /** Lets go of what is chosen, in the furniture or the room. */
  toDesign(section: SectionId): void;
  /** Chooses the piece the chosen part belongs to, as a whole. */
  toPiece(): void;
  report(message: string): void;
  /** Another section is open now, or none is. */
  turned(): void;
  /** Whether the person hid the panel, as this device remembers it. */
  readonly remembered: { hidden: boolean };
  readonly lifetime: { listen(target: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>, type: string, heard: (event: Event) => void): void; cleanup(dispose: () => void): void };
}

/**
 * The left bar: one icon for each section, and beside them the panel of the section that is open. On a wide screen it always
 * stands, and one section is always open in it: the one that fits what is chosen (left-bar-sections.ts). A person hides the
 * panel and it stays hidden, whatever they choose, until they press a section; a panel something else opens meanwhile shows
 * until it is closed. The panels themselves are the editor's own (left-bar-panels.ts), opened by their own tools.
 */
export function createLeftBar({ document, app, hide, show, wide, panels, head, choice, changes, edits, has, run, endTools, toDesign, toPiece, report, turned, remembered, lifetime }: LeftBarPorts) {
  const sections = LEFT_BAR_SECTIONS.filter(section => has(section.id)), buttons = new Map<SectionId, HTMLElement>();
  /** What was chosen, and how many edits there were, when the bar last looked. */
  let was: Choice = { key: null, kind: '', tools: [], home: 'add', whole: undefined }, seen = edits();
  /** The section last open, and the kind of part its panel was opened for. */
  let last: SectionId | null = null, openedFor = '';
  /** The section that is marked. */
  let marked: SectionId | null = null;
  /** A choice nothing opened for: it is not tried again. */
  let nothingFor: string | null = null;
  const nameOf = ({ key, kind }: Choice) => key ?? kind;
  let opening = false;

  function button(section: LeftBarSection) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.section = section.id;
    b.dataset.i18nSense = 'tool';
    b.innerHTML = icon(section.icon) + `<span>${section.label}</span>`;
    b.addEventListener('click', () => { press(section.id); });
    buttons.set(section.id, b);
    return b;
  }
  /** What a section is about sets it apart from the one before. */
  sections.forEach((section, at) => {
    if (at && section.of !== sections[at - 1]!.of) show.before(document.createElement('hr'));
    show.before(button(section));
  });

  /** The whole view is free for the bar: wide enough, and not given to the film of a piece being put together. */
  const stands = () => wide.matches && !app.classList.contains('assembly-studio-on');
  /** The sections that can be opened: those about the design as a whole, and those of what is chosen or the piece it is part of. */
  function usable(): (id: SectionId) => boolean {
    const { tools } = choice.now(), piece = choice.piece();
    return id => leftBarSection(id).of !== 'part' || !!sectionTool(id, tools) || !!sectionTool(id, piece);
  }

  function draw() {
    const there = stands(), open = there && (!remembered.hidden || panels.any()), at = open && !panels.guest() ? panels.section() : null, can = usable();
    if (there) app.dataset.leftBar = open ? 'open' : 'hidden'; else delete app.dataset.leftBar;
    for (const [id, b] of buttons) {
      b.setAttribute('aria-current', String(id === at));
      b.setAttribute('aria-disabled', String(!can(id)));
    }
    // With a panel of no section over it the head stays as it is: it is covered.
    if (at) { const tool = panels.tool(); head.render(sectionHeading(at, tool), leftBarSection(at), tool); }
    if (at !== marked) { marked = at; turned(); }
  }

  /** Opens a section for what is chosen now. */
  function open(id: SectionId, asked: boolean) {
    const from = choice.now(), tool = sectionTool(id, from.tools), before = panels.section();
    if (!tool) return;
    opening = true;
    try {
      panels.close(asked);
      if (asked) endTools();
      run(tool, asked);
      // The tool had nothing to open yet, or put away what it had open itself: the section that was open stays.
      const back = panels.any() || !before ? undefined : sectionTool(before, choice.now().tools);
      if (back) run(back, false);
    } finally { opening = false; }
    was = choice.now(); seen = edits();
    last = panels.section() ?? id;
    openedFor = was.kind;
    // A tool may choose something else instead, as Make does: that has its own turn.
    nothingFor = panels.any() || nameOf(was) !== nameOf(from) ? null : nameOf(was);
  }

  /** After anything: the section fits what is chosen, and one is open unless the person hid them. */
  function settle() {
    if (opening) return;
    if (!stands()) { if (app.dataset.leftBar) panels.close(); draw(); return; }
    // The bar has just come, the window being wide enough now: what is open was a sheet, and opens again as a section.
    const came = !app.dataset.leftBar;
    if (came) draw();
    const now = choice.now(), before = was, other = now.key !== before.key || now.kind !== before.kind, added = edits() !== seen, at = panels.section();
    was = now; seen = edits();
    // A panel that something else opened is for what is chosen now.
    if (at && at !== last) { last = at; openedFor = now.kind; }
    if (came && at) open(at, false);
    else if (remembered.hidden) { if (other) panels.close(); }
    else if (other || (!panels.any() && nothingFor !== nameOf(now))) {
      // A panel that went away by itself was let go of: what was chosen before keeps its section, not the tap in the room it changed.
      const id = nextSection({ showing: at ?? last, before: other ? before.tools : [], tools: now.key === null ? null : now.tools, added, home: now.home });
      if (id !== at || (sectionTool(id, now.tools) && now.kind !== openedFor)) open(id, false);
    }
    draw();
  }

  /** A person asks for a section: its panel shows, for what is chosen or else for the piece it is part of. */
  function press(id: SectionId) {
    if (!usable()(id)) { report(choice.piece().length ? 'This piece has nothing to set here.' : 'Choose a piece in the room first.'); return; }
    remembered.hidden = false;
    const { of } = leftBarSection(id), has = !!sectionTool(id, choice.now().tools);
    opening = true;
    try {
      if (of === 'design' || (of === 'making' && !has)) toDesign(id);
      else if (!has) toPiece();
    } finally { opening = false; }
    open(id, true);
    draw();
  }

  // Something else is chosen in the head: the same section, for that.
  head.listen(choose => {
    const id = marked;
    opening = true;
    try { choose(); } finally { opening = false; }
    if (id) open(id, true);
    draw();
  });
  // The button that was pressed goes away with it: the one that undoes it takes the focus.
  lifetime.listen(hide, 'click', () => { remembered.hidden = true; panels.close(true); draw(); show.focus(); });
  lifetime.listen(show, 'click', () => { remembered.hidden = false; nothingFor = null; settle(); hide.focus(); });
  lifetime.listen(wide, 'change', settle);
  lifetime.cleanup(changes.listen(settle));
  panels.listen(settle);
  // The room has its place from the first frame on; the first section opens once the editor is whole.
  draw();
  queueMicrotask(settle);
  return {
    /** Whether the section that a tool opens, or that begins with it, is open now. */
    shows: (tool: string) => marked !== null && (sectionOf(tool)?.id === marked || leftBarSection(marked).page?.card === tool),
    /** Opens the section of a tool of what is chosen. False: the tool is no section's, or there is no bar. */
    open(tool: string): boolean {
      const section = sectionOf(tool);
      if (!section || !stands()) return false;
      remembered.hidden = false;
      open(section.id, true);
      draw();
      return true;
    },
  };
}
