import { createProductPage, type ProductGroup } from '../../kit/presentation/product-page';
import { framed, heroCard } from '../../kit/presentation/section-parts';
import { panelPhoto } from '../../furniture/presentation/front-style-cards';
import type { createRoomPage } from '../../layout/presentation/room-page';

export interface AddPagesPorts {
  readonly document: Document;
  /** The Add sheet, which holds them. */
  readonly sheet: HTMLElement;
  /** What goes in the chosen place of the chosen piece, and whether that place is full. */
  fittings(): { readonly groups: readonly ProductGroup[]; readonly full: boolean };
  /** Whether Auto design can plan the chosen piece, and its start. */
  plans(): boolean;
  plan(): void;
  /** Absent: the business offers no room. */
  readonly room?: ReturnType<typeof createRoomPage> | undefined;
}
interface AddPage { readonly host: HTMLElement; render(): void; start(): void }

/** What the Add sheet shows beside the room for what it adds to: the inside of a piece (Fittings) or the room (Room).
 * Add furniture has a page of its own (furniture-catalog.ts), and a phone's sheet its own cards. */
export function createAddPages({ document, sheet, fittings, plans, plan, room }: AddPagesPorts) {
  let inside: AddPage | undefined, shown: AddPage | undefined;
  /** The page of Fittings, made when it is first opened. */
  function fittingsPage(): AddPage {
    const start = document.createElement('div');
    start.innerHTML = heroCard({ art: framed(panelPhoto('none')), title: 'Plan it for me', text: 'Say what you own and get an inside that holds it', tag: 'AUTO DESIGN', action: { attributes: 'data-plan-inside', icon: 'spark', label: 'Start' } });
    start.querySelector<HTMLElement>('[data-plan-inside]')!.onclick = plan;
    const page = createProductPage({ document, id: 'fittings-filter', search: 'Search fittings…', over: [start] });
    return { host: page.host, start: page.start, render() {
      const { groups, full } = fittings();
      start.hidden = !plans();
      page.show(groups, full ? 'It is full. Press a fitting in the room to change it or take it out.' : undefined);
    } };
  }
  const pageOf = (context: string | undefined): AddPage | undefined => context === undefined ? inside ??= fittingsPage() : context === 'studio' || context === 'wall' ? room : undefined;
  return {
    /** Shows the page for `context`, from its beginning; none where it has no page, or the sheet lies over the room. */
    open(context: string | undefined) {
      const page = sheet.closest('[data-left-bar]') ? pageOf(context) : undefined;
      if (shown !== page) { shown?.host.remove(); if (page) sheet.append(page.host); shown = page; }
      sheet.toggleAttribute('data-page', !!page);
      page?.render();
      page?.start();
    },
    /** The open page as the design is now. */
    sync() { shown?.render(); },
  };
}
