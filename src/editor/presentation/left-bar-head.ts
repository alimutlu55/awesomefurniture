import { sectionTool, type LeftBarSection, type SectionHeading } from '../../layout/domain/pieces/left-bar-sections';
import { esc, icon } from '../../kit/presentation/editor-format.js';
import { lengthText, unitSuffix } from '../../kit/presentation/length-unit-state';
import type { ToolbarTitle } from '../../kit/presentation/toolbar-head';
import type { createLeftBarChoice } from './left-bar-choice';

export interface LeftBarHeadPorts {
  readonly document: Pick<Document, 'createElement'>;
  readonly root: HTMLElement;
  /** What the panel of a tool changes, in the words of the toolbar, and its picture as markup (empty: it has none). */
  describe(tool: string): ToolbarTitle;
  picture(tool: string): string;
  readonly choice: Pick<ReturnType<typeof createLeftBarChoice>, 'now' | 'all'>;
  /** The furniture in the room, one after the other. */
  pieces(): readonly { readonly id: number; readonly name: string; readonly state: { readonly w: number; readonly h: number; readonly d: number } }[];
  choosePiece(id: number): void;
  /** Lets go of what is chosen: a change goes to every piece. */
  chooseAll(): void;
}

/** What the menu's two choices that are no piece are called among its values. */
const PART = 'part', ALL = 'all';

/**
 * What stands over the panel of the open section: its name, one line that says what it is for, and the card that says what
 * is being changed. In a section that can change every piece at once (Finish, Fronts) the card is a menu: the chosen part,
 * a piece, or every piece in the room.
 */
export function createLeftBarHead({ document, root, describe, picture, choice, pieces, choosePiece, chooseAll }: LeftBarHeadPorts) {
  root.innerHTML = '<h2 class="bar-title"></h2><p class="bar-about"></p><div class="bar-who"><i aria-hidden="true"></i><span><b></b><small></small></span></div>';
  const $ = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const title = $('h2'), about = $('p'), who = $('.bar-who'), art = $('i'), name = $('b'), detail = $('small');
  const menu = document.createElement('select');
  menu.setAttribute('aria-label', 'What to change');
  who.insertAdjacentHTML('beforeend', icon('chev'));
  who.append(menu);
  let shown = '', heard: (choose: () => void) => void = () => {};
  menu.onchange = () => {
    const { value } = menu;
    if (value !== PART) heard(value === ALL ? chooseAll : () => { choosePiece(Number(value)); });
  };

  /** The choices of the menu; none where the section is about one thing only. */
  function choices(section: LeftBarSection, now: { readonly key: string | null; readonly whole: number | undefined }, part: string): [value: string, label: string][] {
    if (!sectionTool(section.id, choice.all())) return [];
    return [...(now.key !== null && now.whole === undefined ? [[PART, part] as [string, string]] : []),
      ...pieces().map(({ id, name: called, state: { w, h, d } }): [string, string] => [String(id), `${called} · ${[w, h, d].map(lengthText).join(' × ')}${unitSuffix()}`]),
      [ALL, 'Every piece in the room']];
  }
  return {
    /** Called with what to choose when a person takes something else from the menu. */
    listen(changed: (choose: () => void) => void) { heard = changed; },
    render(heading: SectionHeading | undefined, section: LeftBarSection, tool: string) {
      root.hidden = !heading;
      if (!heading) return;
      const now = choice.now(), every = now.key === null && now.kind === 'all', said = every ? { name: 'Every piece in the room', detail: 'Changes go to all of them' } : describe(tool);
      const list = choices(section, now, said.name), value = now.key === null ? ALL : now.whole === undefined ? PART : String(now.whole);
      const drawn = section.of === 'part' ? every ? icon('several') : picture(tool) : '', key = JSON.stringify([heading, section.of, said, drawn, list, value]);
      if (key === shown) return;
      shown = key;
      title.textContent = heading.title;
      about.textContent = heading.about;
      who.hidden = section.of !== 'part';
      art.innerHTML = drawn;
      art.hidden = !drawn;
      name.textContent = said.name;
      detail.textContent = said.detail ?? '';
      detail.classList.toggle('bad', 'bad' in said && !!said.bad);
      who.classList.toggle('opens', list.length > 0);
      menu.hidden = !list.length;
      menu.innerHTML = list.map(([at, label]) => `<option value="${esc(at)}">${esc(label)}</option>`).join('');
      if (list.length) menu.value = value;
    },
  };
}
