import { leftBarSection, sectionLabel, sectionOf, sectionsFor, sectionTool, staysOpen, type SectionId } from '../../layout/domain/pieces/left-bar-sections';
import { icon } from '../../kit/presentation/editor-format.js';
import type { Choice, createLeftBarChoice } from './left-bar-choice';
import type { createLeftBarPanels } from './left-bar-panels';
import { panelsOverRoom } from '../../kit/presentation/panel-over-room';

export interface LeftBarPorts {
  readonly document: Pick<Document, 'createElement'>;
  /** The editor's root, which says how the bar stands: without `data-left-bar` there is no bar, and the panels lie over the
   * room. `data-left-panel` is there while a panel is open beside it. */
  readonly app: HTMLElement;
  /** What holds the buttons of the sections. */
  readonly rail: HTMLElement;
  /** The button at the foot of the bar, which closes the panel and opens it again. */
  readonly foot: HTMLElement;
  /** Whether the editor is wide enough for the bar. */
  readonly wide: { readonly matches: boolean } & Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;
  readonly panels: Pick<ReturnType<typeof createLeftBarPanels>, 'listen' | 'section' | 'any' | 'covered' | 'close' | 'call' | 'leavePages'>;
  readonly choice: Pick<ReturnType<typeof createLeftBarChoice>, 'now'>;
  /** How many things must be put right before the design can be built (check-watch.ts). */
  toFix(): number | undefined;
  readonly changes: { listen(heard: () => void): () => void };
  /** How many edits the design has seen: another choice that came with one was made by it, not by a tap. */
  edits(): number;
  /** Runs a tool that opens a panel: `asked` by the person, or because its section stays open for another choice or opens by itself. */
  run(tool: string, asked: boolean): void;
  /** Ends what a person is in the middle of (Measure, Copy finish, a board being placed), where a tap in the room is its own. */
  endTools(): void;
  /** Puts the piece that Make shows taken apart together again. */
  endMake(): void;
  readonly lifetime: { listen(target: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>, type: string, heard: (event: Event) => void): void; cleanup(dispose: () => void): void };
}

/** What has the whole view while it is open, by the class it puts on the editor's root: the film of a piece being put together,
 * and Plan my wardrobe. */
const WHOLE_VIEW = ['assembly-studio-on', 'wardrobe-steps-on'];

/** One button of the bar, as it is drawn. */
interface Face { readonly button: HTMLElement; readonly name: HTMLElement }

/**
 * The left bar: a button for each section that what is chosen has (left-bar-sections.ts), by its icon and its name; what is
 * chosen in it is in its panel. Drawings also has the number of things to fix, while there are any.
 * A press opens the section's panel beside the bar, and closes it again; the button at the foot closes the one that is open,
 * and opens the last one. The panel that was pressed follows the choice while another part has the section too. Where none is
 * open the first one of what is chosen opens by itself, and with nothing chosen Add, in Room as in Furniture, unless the person
 * closed the panel: then it stays closed until they open it. A page inside a panel (page-head.ts) leads back to the panel by
 * the section's name. The panels themselves are the editor's own (left-bar-panels.ts),
 * opened by their own tools.
 */
export function createLeftBar({ document, app, rail, foot, wide, panels, choice, toFix, changes, edits, run, endTools, endMake, lifetime }: LeftBarPorts) {
  const faces = new Map<SectionId, Face>();
  /** What was chosen, and how many edits there were, when the bar last looked. */
  let was: Choice | null = null, seen = edits();
  /** The kind of part that the open panel was opened for. */
  let openedFor = '';
  /** The section that the person pressed, for what is chosen now; another one that is open came by itself. */
  let pressed: SectionId | null = null;
  /** The section that was open last. */
  let last: SectionId | null = null;
  let opening = false;
  /** Measure, Draw wall or Copy finish has the room: the panel gave way to it, and is back when that is done. */
  let busy = false;
  /** The person closed the panel, and has not opened one since. */
  let away = false;

  function face(id: SectionId): Face {
    const known = faces.get(id);
    if (known) return known;
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.section = id;
    // Its words have the width of the bar: a language has shorter ones for it where its own are too long. A phone's toolbar has the same.
    button.dataset.i18nSense = 'tool';
    button.innerHTML = `${icon(leftBarSection(id).icon)}<b></b>`;
    button.addEventListener('click', () => { press(id); });
    const made: Face = { button, name: button.querySelector('b')! };
    faces.set(id, made);
    return made;
  }
  /** What a button is called, which for Add is another thing in Furniture than in Room. */
  function call({ button, name }: Face, label: string) {
    if (button.dataset.label === label) return;
    button.dataset.label = name.textContent = button.title = label;
    button.setAttribute('aria-label', label);
  }
  /** What is to be fixed, as a number on the button of Drawings, where it is listed; none: nothing is. */
  const faults = document.createElement('small');
  faults.id = 'left-faults';
  function markFaults({ button }: Face) {
    const count = String(toFix() || '');
    if (faults.textContent === count) return;
    faults.textContent = count;
    if (!count) { faults.remove(); button.removeAttribute('aria-describedby'); return; }
    faults.title = count + ' to fix';
    faults.setAttribute('aria-label', faults.title);
    button.append(faults);
    button.setAttribute('aria-describedby', faults.id);
  }

  /** The view has a place for the bar: it is wide enough, and not given to something else as a whole. */
  const stands = () => wide.matches && !WHOLE_VIEW.some(name => app.classList.contains(name));
  /** The sections of what is chosen, and the one that is open where that has it no more: what was just put in it is chosen. */
  function sectionsNow({ tools }: Choice, at: SectionId | null): SectionId[] {
    const has = sectionsFor(tools);
    return at && !has.includes(at) ? [...has, at] : has;
  }

  function draw() {
    const there = stands(), open = there && panels.any(), at = there ? panels.section() : null, now = choice.now();
    app.toggleAttribute('data-left-bar', there);
    app.toggleAttribute('data-left-panel', open);
    if (at) last = at;
    panels.call(at ? sectionLabel(at, now.tools) : '');
    const ids = sectionsNow(now, at), standing = ids.map(id => face(id));
    if (standing.some(({ button }, i) => rail.children[i] !== button) || rail.children.length !== ids.length) rail.replaceChildren(...standing.map(({ button }) => button));
    standing.forEach((shown, i) => {
      const id = ids[i]!;
      call(shown, sectionLabel(id, now.tools));
      if (id === 'drawings') markFaults(shown);
      shown.button.setAttribute('aria-expanded', String(id === at));
    });
    const does = open ? 'Hide panel' : 'Show panel';
    foot.hidden = !open && !ids.length;
    if (foot.dataset.label !== does) { foot.dataset.label = foot.title = does; foot.setAttribute('aria-label', does); }
  }

  /** Opens a section for what is chosen now, with its `tool`. */
  function open(id: SectionId, asked: boolean, tool = sectionTool(id, choice.now().tools)) {
    if (!tool) return;
    opening = true;
    panels.leavePages();
    if (asked) { away = false; pressed = id; }
    try {
      panels.close(asked);
      if (asked) endTools();
      // The panel has its place before it is filled: a drawing in it is made to its width.
      app.toggleAttribute('data-left-panel', stands());
      run(tool, asked);
    } finally { opening = false; }
    was = choice.now(); seen = edits();
    openedFor = was.kind;
  }

  /** Another thing is chosen than `before`: the open panel stays as it is, is filled for that, or closes. */
  function follow(at: SectionId | null, now: Choice, before: Choice | null, added: boolean) {
    const { tools } = now, has = at !== null && sectionTool(at, tools) !== undefined;
    // Fronts that came by itself with a door is not what a person wants of its cabinet too: that has its own first one.
    const goesOn = at === pressed || !has || at === sectionsFor(tools)[0];
    const stays = at !== null && (at === 'drawings' && panels.covered()
      || goesOn && staysOpen({ showing: at, before: before?.tools ?? [], tools, chosen: now.key !== null, added }));
    if (!stays) { pressed = null; panels.close(); } else if (has && now.kind !== openedFor) open(at, false);
  }
  /** With no panel open the first section opens, but not where the person closed it, and not while a tool has the room. `back`:
   * that is done, or the bar has come: the section that was open then opens again. */
  function openFirst({ opens, tools }: Choice, back: boolean) {
    if (!opens || away || busy || panels.any()) return;
    const next = back && pressed && sectionTool(pressed, tools) ? pressed : sectionsFor(tools)[0];
    if (next) open(next, false);
  }

  /** After anything: an open panel is about what is chosen, or it closes. */
  function settle() {
    if (opening) return;
    if (!stands()) { if (!panelsOverRoom(app)) panels.close(); draw(); return; }
    // The bar has just come, the window being wide enough now: what is open was a sheet, and opens again as a panel.
    const came = panelsOverRoom(app);
    if (came) draw();
    const picking = app.classList.contains('picking');
    if (picking && !busy) panels.close();
    const now = choice.now(), before = was, added = edits() !== seen, at = panels.section();
    if (pressed === 'make' && !now.making) pressed = null;
    was = now; seen = edits();
    if (now.making !== (at === 'make')) { if (now.making) open('make', false); else panels.close(); }
    else if (at && came) open(at, false);
    else if (now.key !== before?.key || now.kind !== before.kind) follow(at, now, before, added);
    const back = busy || came;
    busy = picking;
    openFirst(now, back);
    draw();
  }

  /** A person opens a section, or closes the panel (null). */
  function turn(to: SectionId | null) {
    if (choice.now().making) { opening = true; try { endMake(); } finally { opening = false; } }
    if (to) open(to, true);
    else {
      endTools();
      panels.close(true);
      was = choice.now(); pressed = null; away = true;
    }
    draw();
  }
  /** A person presses a section: its panel opens, or, where it is the open one, closes. */
  const press = (id: SectionId) => { turn(id === panels.section() ? null : id); };

  function openTool(tool: string): boolean {
    const section = sectionOf(tool);
    if (!section || !stands()) return false;
    open(section.id, true, sectionTool(section.id, choice.now().tools) ?? tool);
    draw();
    return true;
  }

  lifetime.listen(foot, 'click', () => {
    const { tools } = choice.now();
    turn(panels.any() ? null : last && sectionTool(last, tools) ? last : sectionsFor(tools)[0] ?? null);
  });
  lifetime.listen(wide, 'change', settle);
  lifetime.cleanup(changes.listen(settle));
  panels.listen(settle);
  // The room has its place from the first frame on; what is open to begin with opens once the editor is whole.
  draw();
  queueMicrotask(settle);
  return {
    /** What the buttons say is another thing now, though nothing in the design changed. */
    refresh: draw,
    /** Opens the section of a tool. False: the tool is no section's, or there is no bar. */
    open: openTool,
    /** The section of `tool` is open, so that a page of it which is opened from elsewhere has it to go back to. */
    under(tool: string) { if (panels.section() !== sectionOf(tool)?.id) openTool(tool); },
  };
}
