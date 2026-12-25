import { icon, esc } from '../../kit/presentation/editor-format.js';
import { groupHeading } from '../../kit/presentation/section-parts';
import { makeViewActions } from '../../layout/domain/pieces/contextual-actions.js';

export interface MakeToolsPagePorts {
  readonly document: Pick<Document, 'createElement'>;
  /** What the panels of the left bar stand in. */
  readonly frame: HTMLElement;
  /** Whether the business offers a tool of Make. */
  allowed(tool: string): boolean;
}

interface Line { readonly tool: string; readonly icon: string; readonly title: string; readonly note: string; /** What a switch says while it is on, and off. */ readonly says?: readonly [on: string, off: string] }
const LINES: readonly Line[] = [
  { tool: 'make-assembly', icon: 'apart', title: 'Assembly', note: 'Step by step' },
  { tool: 'make-parts', icon: 'parts', title: 'Parts and cutting list', note: 'Boards, edges, hardware' },
  { tool: 'make-measures', icon: 'dims', title: 'Sizes', note: 'Measurements on or off', says: ['On', 'Off'] },
  { tool: 'make-fronts', icon: 'doors', title: 'Fronts', note: 'Solid or as outlines', says: ['Solid', 'Outlines'] },
];
/** Where the piece is seen from, how it is drawn, and what is shown of it, a line each: the tools a phone has in its View menu. */
const VIEWS = ['view-', 'look-', 'make-'].map(kind => makeViewActions.filter(([tool]) => tool!.startsWith(kind)));

/**
 * Make beside the room: the tools of the piece that is shown taken apart (make-view.ts), which a phone has in its toolbar.
 * Each button names its tool in `data-tool`; Make itself says with `aria-pressed` which are on.
 */
export function createMakeToolsPage({ document, frame, allowed }: MakeToolsPagePorts) {
  const line = ({ tool, icon: sign, title, note, says }: Line) => `<button type="button" class="bar-row" data-tool="${tool}"><i aria-hidden="true">${icon(sign)}</i><span><b>${esc(title)}</b><small>${esc(note)}</small></span>`
    + (says ? `<em class="bar-on">${esc(says[0])}</em><em class="bar-off">${esc(says[1])}</em>` : icon('next')) + '</button>';
  const choice = ([tool, label]: readonly string[]) => `<button type="button" data-tool="${tool}" data-i18n-sense="tool"><span>${esc(label!)}</span></button>`;
  // There from the start, so that Make finds its tools to mark when it opens.
  const panel = document.createElement('div');
  panel.className = 'pop make-tools';
  panel.dataset.contextSection = 'make';
  panel.setAttribute('role', 'region');
  panel.setAttribute('aria-label', 'Make');
  panel.innerHTML = groupHeading('Take it apart') + `<div class="bar-rows">${LINES.filter(({ tool }) => allowed(tool)).map(line).join('')}</div>`
    + groupHeading('View') + VIEWS.map(tools => `<div class="bar-options">${tools.filter(([tool]) => allowed(tool!)).map(choice).join('')}</div>`).join('');
  frame.append(panel);
  return { open() { panel.classList.add('show'); } };
}
