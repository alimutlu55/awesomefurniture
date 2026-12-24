import { WORKSHOP, WORKSHOP_TOOLS, type WorkshopToolId } from '../../layout/domain/pieces/left-bar-sections';
import { groupHeading, heroCard, nothingHere, row } from '../../kit/presentation/section-parts';
import { catalogPhoto } from '../../furniture/presentation/catalog-art';

/** One thing the workshop needs, as the part of the editor that makes it gives it to the page. */
export interface WorkshopTool {
  open(trigger?: HTMLElement): void;
  /** Puts what it says of itself (its price, what is still to fix) at the end of its line. Answers how to bring that up to
   * date, where it does not do so itself. */
  tag?(line: HTMLElement): (() => void) | void;
}
/** Those there are, by their tool: a business that has one switched off has no line for it. */
export type Workshop = Readonly<Partial<Record<string, WorkshopTool>>>;

export interface MakePagePorts {
  readonly document: Pick<Document, 'createElement'>;
  /** What the panels of the left bar stand in. */
  readonly frame: HTMLElement;
  readonly workshop: Workshop;
  /** Whether there is furniture in the room. */
  furnished(): boolean;
}

interface Line {
  readonly heading: string;
  readonly icon: string;
  readonly title: string;
  readonly note: string;
  /** It is there for a room without furniture too. */
  readonly bare?: boolean;
}
const CHECK = 'Check it', TAKE = 'Take it to the workshop', SHOW = 'Show it';
/** How each tool stands on the page, and the heading it stands under. */
const LINES: Readonly<Record<WorkshopToolId, Line>> = {
  check: { heading: CHECK, icon: 'built', title: 'Design check', note: 'Weights, gaps and safety' },
  storage: { heading: CHECK, icon: 'stores', title: 'Storage and fit', note: 'How much it holds' },
  drawings: { heading: TAKE, icon: 'drawings', title: 'Technical drawings', note: 'PDF with every size', bare: true },
  'cutting-list': { heading: TAKE, icon: 'parts', title: 'Parts and cutting list', note: 'Boards, edges, hardware' },
  pictures: { heading: TAKE, icon: 'camera', title: 'Export images & 3D', note: 'PNG and 3D files' },
  share: { heading: SHOW, icon: 'share', title: 'Share', note: 'A link anyone can open', bare: true },
};

/**
 * Make beside the room: what a workshop needs of the design, on one page. Its big card takes the chosen piece apart; its
 * lines open what a phone has in its menu.
 */
export function createMakePage({ document, frame, workshop, furnished }: MakePagePorts) {
  /** The page, made when it is first opened, and what brings the ends of its lines up to date. */
  function build() {
    const panel = document.createElement('div');
    panel.className = 'pop make-page';
    panel.dataset.contextSection = WORKSHOP;
    panel.setAttribute('role', 'region');
    panel.setAttribute('aria-label', 'Make');
    /** What is about the furniture says so in its attributes, and is there only with some in the room. */
    const only = (furniture: boolean) => furniture ? ' data-furnished' : '';
    const lines = WORKSHOP_TOOLS.filter(tool => workshop[tool]).map(tool => ({ tool, ...LINES[tool] }));
    const groups = [...new Set(lines.map(({ heading }) => heading))].map(heading => ({ heading, lines: lines.filter(line => line.heading === heading) }));
    panel.innerHTML = (workshop.make ? '<div data-furnished>' + heroCard({ art: catalogPhoto('kitchen-bins'), title: 'See how it is built', text: 'Every part and joint, taken apart step by step',
      tag: 'ASSEMBLY', action: { attributes: 'data-tool="make"', icon: 'apart', label: 'Open' } }) + '</div>' : '')
      + '<div data-bare>' + nothingHere('There is no furniture in the room yet. Add a piece first.', '<button type="button" class="bar-do" data-tool="add">Add furniture</button>') + '</div>'
      + groups.map(({ heading, lines }) => `<div${only(!lines.some(({ bare }) => bare))}>${groupHeading(heading)}<div class="bar-rows">`
        + lines.map(({ tool, icon, title, note, bare }) => row({ attributes: `data-tool="${tool}"${only(!bare)}`, icon, title, note })).join('') + '</div></div>').join('');
    frame.append(panel);
    return { panel, refresh: [...panel.querySelectorAll<HTMLElement>('.bar-row')].flatMap(line => workshop[line.dataset.tool!]!.tag?.(line) ?? []) };
  }
  let page: ReturnType<typeof build> | undefined;
  /** Shows the design as it is now. */
  function draw({ panel, refresh }: ReturnType<typeof build>) {
    const there = furnished();
    panel.querySelectorAll<HTMLElement>('[data-furnished]').forEach(part => { part.hidden = !there; });
    panel.querySelector<HTMLElement>('[data-bare]')!.hidden = there;
    for (const bring of refresh) bring();
  }
  return {
    open() {
      draw(page ??= build());
      page.panel.scrollTop = 0;
      page.panel.classList.add('show');
    },
    /** After any change of the design: an open page follows it. */
    sync() { if (page?.panel.classList.contains('show')) draw(page); },
  };
}
