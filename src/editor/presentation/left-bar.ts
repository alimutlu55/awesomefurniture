import { leftBarSection, sectionLabel, sectionOf, sectionsFor, sectionTool, staysOpen, type SectionId } from '../../layout/domain/pieces/left-bar-sections';
import { icon } from '../../kit/presentation/editor-format.js';
import type { Choice, createLeftBarChoice } from './left-bar-choice';
import type { createLeftBarPanels } from './left-bar-panels';
import type { SectionValue } from './left-bar-values';

export interface LeftBarPorts {
  readonly document: Pick<Document, 'createElement'>;
  /** The editor's root, which says how the bar stands: `data-left-bar` is `open`, or `hidden` down to its icons; without it
   * there is no bar, and the panels lie over the room. `data-left-panel` is there while a panel is open beside it. */
  readonly app: HTMLElement;
  /** What holds the buttons of the sections. */
  readonly rail: HTMLElement;
  /** The button at the foot of the bar that leaves only its icons, and the one that gives the words back. */
  readonly hide: HTMLElement;
  readonly show: HTMLElement;
  /** Whether the editor is wide enough for the bar. */
  readonly wide: { readonly matches: boolean } & Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;
  readonly panels: Pick<ReturnType<typeof createLeftBarPanels>, 'listen' | 'section' | 'any' | 'close'>;
  readonly choice: Pick<ReturnType<typeof createLeftBarChoice>, 'now'>;
  /** What is chosen now in a section, in a word (left-bar-values.ts). */
  value(section: SectionId): SectionValue | undefined;
  /** The section of the next step; undefined: nothing in particular follows. */
  next(): SectionId | undefined;
  readonly changes: { listen(heard: () => void): () => void };
  /** How many edits the design has seen: another choice that came with one was made by it, not by a tap. */
  edits(): number;
  /** Runs a tool that opens a panel: `asked` by the person, or because its section stays open for another choice. */
  run(tool: string, asked: boolean): void;
  /** Ends what a person is in the middle of (Measure, Copy finish, a board being placed), where a tap in the room is its own. */
  endTools(): void;
  /** Puts the piece that Make shows taken apart together again. */
  endMake(): void;
  /** A person pressed the button of the next step. */
  took(): void;
  /** Whether the person hid the words, as this device remembers it. */
  readonly remembered: { hidden: boolean };
  readonly lifetime: { listen(target: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>, type: string, heard: (event: Event) => void): void; cleanup(dispose: () => void): void };
}

/** One button of the bar, as it is drawn. */
interface Face { readonly button: HTMLElement; readonly name: HTMLElement; readonly value: HTMLElement; said: string }

/**
 * The left bar: a button for each section that what is chosen has (left-bar-sections.ts), with what is chosen in it now, and
 * the next step marked. A press opens the section's panel beside the bar, and closes it again. An open panel follows the
 * choice while another part has the section too, and closes with it otherwise. With nothing chosen in Furniture Add furniture
 * is open by itself, unless the person closed it. The panels themselves are the editor's own (left-bar-panels.ts), opened by
 * their own tools.
 */
export function createLeftBar({ document, app, rail, hide, show, wide, panels, choice, value, next, changes, edits, run, endTools, endMake, took, remembered, lifetime }: LeftBarPorts) {
  const faces = new Map<SectionId, Face>();
  /** What was chosen, and how many edits there were, when the bar last looked. */
  let was: Choice | null = null, seen = edits();
  /** The kind of part that the open panel was opened for. */
  let openedFor = '';
  let opening = false, suggested: SectionId | undefined;
  /** The person closed Add furniture and has not opened it again. */
  let putAway = false;

  function face(id: SectionId): Face {
    const known = faces.get(id);
    if (known) return known;
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.section = id;
    button.dataset.i18nSense = 'tool';
    // It is called by its section alone; what is chosen there describes it.
    button.setAttribute('aria-describedby', 'left-value-' + id);
    button.innerHTML = `${icon(leftBarSection(id).icon)}<b></b><small id="left-value-${id}"></small>`;
    button.addEventListener('click', () => { press(id); });
    const made: Face = { button, name: button.querySelector('b')!, value: button.querySelector('small')!, said: '' };
    faces.set(id, made);
    return made;
  }
  /** What a button is called, which for Add is another thing in Furniture than in Room. */
  function call({ button, name }: Face, label: string) {
    if (button.dataset.label === label) return;
    button.dataset.label = name.textContent = button.title = label;
    button.setAttribute('aria-label', label);
  }
  /** The value has little room on the button: the whole of it is there on hovering it. What is unchanged is left alone, or it
   * would be translated again. */
  function say(shown: Face, now: SectionValue | undefined) {
    const said = JSON.stringify(now ?? ''), line = shown.value;
    if (shown.said === said) return;
    shown.said = said;
    line.hidden = !now;
    line.setAttribute('translate', now?.asWritten ? 'no' : 'yes');
    line.textContent = line.title = now?.text ?? '';
  }

  /** The whole view is free for the bar: wide enough, and not given to the film of a piece being put together. */
  const stands = () => wide.matches && !app.classList.contains('assembly-studio-on');
  /** The sections of what is chosen, and the one that is open where that has it no more: what was just put in it is chosen. */
  function sectionsNow({ tools, also }: Choice, at: SectionId | null): SectionId[] {
    const has = sectionsFor(tools, also);
    return at && !has.includes(at) ? [...has, at] : has;
  }

  function draw() {
    const there = stands(), open = there && panels.any(), at = there ? panels.section() : null, now = choice.now();
    if (there) app.dataset.leftBar = remembered.hidden ? 'hidden' : 'open'; else delete app.dataset.leftBar;
    app.toggleAttribute('data-left-panel', open);
    const ids = sectionsNow(now, at), standing = ids.map(id => face(id));
    if (standing.some(({ button }, i) => rail.children[i] !== button) || rail.children.length !== ids.length) rail.replaceChildren(...standing.map(({ button }) => button));
    suggested = next();
    standing.forEach((shown, i) => {
      const id = ids[i]!;
      call(shown, sectionLabel(id, [...now.tools, ...now.also]));
      say(shown, value(id));
      shown.button.setAttribute('aria-expanded', String(id === at));
      shown.button.toggleAttribute('data-next', id === suggested && id !== at);
    });
  }

  /** The section is Add furniture: in Room, Add is for the room. */
  function addsFurniture(id: SectionId): boolean {
    const { tools, also } = choice.now();
    return id === 'add' && sectionTool(id, [...tools, ...also]) === 'add';
  }

  /** Opens a section for what is chosen now. */
  function open(id: SectionId, asked: boolean) {
    const { tools, also } = choice.now(), tool = sectionTool(id, [...tools, ...also]);
    if (!tool) return;
    opening = true;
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

  /** After anything: an open panel is about what is chosen, or it closes. */
  function settle() {
    if (opening) return;
    if (!stands()) { if (app.dataset.leftBar) panels.close(); draw(); return; }
    // The bar has just come, the window being wide enough now: what is open was a sheet, and opens again as a panel.
    const came = app.dataset.leftBar === undefined;
    if (came) draw();
    const now = choice.now(), before = was, added = edits() !== seen, at = panels.section();
    const other = !before || now.key !== before.key || now.kind !== before.kind;
    was = now; seen = edits();
    if (now.making !== (at === 'make')) { if (now.making) open('make', false); else panels.close(); }
    else if (at && came) open(at, false);
    else if (at && other) {
      const tools = [...now.tools, ...now.also], stays = staysOpen({ showing: at, before: before ? [...before.tools, ...before.also] : [], tools, chosen: now.key !== null, added });
      if (!stays) panels.close();
      else if (sectionTool(at, tools) && now.kind !== openedFor) open(at, false);
    }
    // Nothing is chosen, to begin with or any more: Add furniture is open, unless the person put it away.
    if (now.resting && (came || !before?.resting) && !putAway && !panels.section()) open('add', false);
    draw();
  }

  /** A person presses a section: its panel opens, or, where it is the open one, closes. */
  function press(id: SectionId) {
    const at = panels.section();
    if (id === suggested) took();
    if (choice.now().making) { opening = true; try { endMake(); } finally { opening = false; } }
    if (addsFurniture(id)) putAway = id === at;
    if (id === at) { endTools(); panels.close(true); was = choice.now(); } else open(id, true);
    draw();
  }

  // The button that was pressed goes away with it: the one that undoes it takes the focus.
  lifetime.listen(hide, 'click', () => { remembered.hidden = true; draw(); show.focus(); });
  lifetime.listen(show, 'click', () => { remembered.hidden = false; draw(); hide.focus(); });
  lifetime.listen(wide, 'change', settle);
  lifetime.cleanup(changes.listen(settle));
  panels.listen(settle);
  // The room has its place from the first frame on; what is open to begin with opens once the editor is whole.
  draw();
  queueMicrotask(settle);
  return {
    /** What the buttons say is another thing now, though nothing in the design changed. */
    refresh: draw,
    /** Opens the section of a tool of what is chosen. False: the tool is no section's, or there is no bar. */
    open(tool: string): boolean {
      const section = sectionOf(tool);
      if (!section || !stands()) return false;
      open(section.id, true);
      draw();
      return true;
    },
  };
}
