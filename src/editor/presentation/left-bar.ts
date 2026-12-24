import { LEFT_BAR_SECTIONS, leftBarSection, nextSection, sectionTool, type LeftBarSection, type SectionId } from '../../layout/domain/pieces/left-bar-sections';
import { icon } from '../../kit/presentation/editor-format.js';
import type { createLeftBarChoice } from './left-bar-choice';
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
  readonly panels: Pick<ReturnType<typeof createLeftBarPanels>, 'listen' | 'section' | 'guest' | 'any' | 'close'>;
  readonly choice: ReturnType<typeof createLeftBarChoice>;
  readonly changes: { listen(heard: () => void): () => void };
  /** How many edits the design has seen: another choice that came with one was made by it, not by a tap. */
  edits(): number;
  /** Whether this editor has the section at all (a business may offer no room, or no Make). */
  has(section: SectionId): boolean;
  /** Runs a tool that opens a panel: `asked` by the person, or because its section stays open for another choice. */
  run(tool: string, asked: boolean): void;
  /** Lets go of what is chosen, in the furniture or the room. */
  toDesign(section: SectionId): void;
  /** Chooses the piece the chosen part belongs to, as a whole. */
  toPiece(): void;
  report(message: string): void;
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
export function createLeftBar({ document, app, hide, show, wide, panels, choice, changes, edits, has, run, toDesign, toPiece, report, remembered, lifetime }: LeftBarPorts) {
  const sections = LEFT_BAR_SECTIONS.filter(section => has(section.id)), buttons = new Map<SectionId, HTMLElement>();
  let was = { key: null as string | null, kind: '', edits: edits() };
  /** The section last open, and the kind of part its panel was opened for. */
  let last: SectionId | null = null, openedFor = '';
  /** A choice nothing opened for: it is not tried again. */
  let nothingFor: string | null = null;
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
  const group = (section: LeftBarSection) => section.of + (section.mode ?? '');
  sections.forEach((section, at) => {
    if (at && group(section) !== group(sections[at - 1]!)) show.before(document.createElement('hr'));
    show.before(button(section));
  });

  /** The whole view is free for the bar: wide enough, and not given to the film of a piece being put together. */
  const stands = () => wide.matches && !app.classList.contains('assembly-studio-on');
  /** The section can be opened: for the design as a whole always, else for what is chosen or the piece it is part of. */
  const usable = (id: SectionId, tools: readonly string[]) => leftBarSection(id).of === 'design' || !!sectionTool(id, tools) || !!sectionTool(id, choice.piece());

  function draw() {
    if (!stands()) { delete app.dataset.leftBar; return; }
    const open = !remembered.hidden || panels.any(), at = open && !panels.guest() ? panels.section() : null, { tools } = choice.now();
    app.dataset.leftBar = open ? 'open' : 'hidden';
    for (const [id, b] of buttons) {
      b.setAttribute('aria-current', String(id === at));
      b.setAttribute('aria-disabled', String(!usable(id, tools)));
    }
  }

  /** Opens a section for what is chosen now. */
  function open(id: SectionId, asked: boolean) {
    const from = choice.now(), tool = sectionTool(id, from.tools);
    // A mode that is on already has its panel.
    if (!tool || leftBarSection(id).mode && panels.section() === id && !panels.guest()) return;
    opening = true;
    try { panels.close(asked); run(tool, asked); } finally { opening = false; }
    const { key, kind } = choice.now(), now = key ?? kind;
    was = { key, kind, edits: edits() };
    last = id;
    openedFor = kind;
    // A tool may choose something else instead, as Make does: that has its own turn.
    nothingFor = panels.any() || now !== (from.key ?? from.kind) ? null : now;
  }

  /** After anything: the section fits what is chosen, and one is open unless the person hid them. */
  function settle() {
    if (opening) return;
    if (!stands()) { if (app.dataset.leftBar) panels.close(); draw(); return; }
    const now = choice.now(), other = now.key !== was.key || now.kind !== was.kind, edited = edits() !== was.edits, at = panels.section();
    was = { key: now.key, kind: now.kind, edits: edits() };
    // A panel that something else opened is for what is chosen now.
    if (at && at !== last) { last = at; openedFor = now.kind; }
    if (remembered.hidden) { if (other) panels.close(); }
    else if (other || (!panels.any() && nothingFor !== (now.key ?? now.kind))) {
      const id = nextSection({ showing: at ?? last, tools: now.key === null ? null : now.tools, added: edited, home: now.home });
      if (id !== at || (sectionTool(id, now.tools) && now.kind !== openedFor)) open(id, false);
    }
    draw();
  }

  /** A person asks for a section: its panel shows, for what is chosen or else for the piece it is part of. */
  function press(id: SectionId) {
    if (!usable(id, choice.now().tools)) { report('Choose a piece in the room first.'); return; }
    remembered.hidden = false;
    opening = true;
    try {
      if (leftBarSection(id).of === 'design') toDesign(id);
      else if (!sectionTool(id, choice.now().tools)) toPiece();
    } finally { opening = false; }
    open(id, true);
    draw();
  }

  lifetime.listen(hide, 'click', () => { remembered.hidden = true; panels.close(true); draw(); });
  lifetime.listen(show, 'click', () => { remembered.hidden = false; nothingFor = null; settle(); });
  lifetime.listen(wide, 'change', settle);
  lifetime.cleanup(changes.listen(settle));
  panels.listen(settle);
  // The room has its place from the first frame on; the first section opens once the editor is whole.
  draw();
  queueMicrotask(settle);
}
