import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import { cableHoleProblem } from '../../domain/make/cable-hole-check';
import { CABLE_BOARDS, CABLE_CHOICES, type CableBoard, type CableChoice, cableBoardsIn, cableChoiceBoards, cableChoiceOf } from '../../domain/wardrobe/cable-hole';
import { cableBore, grommetSizes, offersCableHole } from '../../domain/wardrobe/cable-hole-rules';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { openFloorsOf } from '../../domain/wardrobe/open-floor';
import { offersOpenFloor } from '../../domain/wardrobe/open-floor-rules';
import { choiceRow, syncChoiceRow } from './choice-row';
import { pickerPreview } from './picker-preview';
import type { BindSectionCardsPorts } from './section-cards.ports';

/** What Fittings adds to a section that is not a fitting: a hole for cables through its top or its back (cable-hole.ts), and
 * room for the knees, the section open to the floor (open-floor.ts). */
export const SECTION_CARDS = { 'cable-hole': 'Cable hole', 'knee-space': 'Knee space' } as const;
export type SectionCard = keyof typeof SECTION_CARDS;
type Section = EditorDesign & { readonly sel: number };

const LABELS: Readonly<Record<CableChoice, string>> = { none: 'None', top: 'In top', back: 'In back', both: 'Both' };
/** A piece whose top is no higher than this has things standing on it, with cables: its cards come right after the first
 * fittings, on a taller one after them all. Centimetres. */
const LOW_TOP = 110;

/** A card as Fittings shows it, among the fittings' own. */
export const sectionCardButton = ({ card, on }: { readonly card: SectionCard; readonly on: boolean }) =>
  `<button type="button" data-section-card="${card}" data-product-category="section" aria-pressed="${on}"${on ? ' class="on"' : ''}`
  + ` title="${SECTION_CARDS[card]}">${pickerPreview(card, () => '')}<span>${SECTION_CARDS[card]}</span></button>`;

/** The cards as a studio offers them for the chosen section. */
export function createSectionCards({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createSectionCards');
  const boardsFor = (design: Section) => CABLE_BOARDS.filter(board => offersCableHole(studioCtx, design, { bay: design.sel, in: board }));

  /** The section's cards, those it can be built with: `on` where it has it. */
  function sectionCards(design: Section): { readonly card: SectionCard; readonly on: boolean }[] {
    const holes = cableBoardsIn(design, design.sel).length > 0;
    return [...(holes || boardsFor(design).length ? [{ card: 'cable-hole' as const, on: holes }] : []),
      ...(offersOpenFloor(studioCtx, design, design.sel) ? [{ card: 'knee-space' as const, on: openFloorsOf(design).has(design.sel) }] : [])];
  }
  /** Where the cards stand among `fittings` cards of what suits the piece. */
  const placeOfCards = (design: Section, fittings: number) => design.h <= LOW_TOP ? Math.min(2, fittings) : fittings;
  /** The board a new hole goes in: the first that has room for it, else the first, whose refusal then says why. */
  const boardForHole = (design: Section): CableBoard | undefined => {
    const boards = boardsFor(design);
    return boards.find(board => !cableHoleProblem(studioCtx, design, { bay: design.sel, in: board })) ?? boards[0];
  };

  /** Shows the chosen section's cards as it stands, and under them its cable hole's own choices once it has one: the board
   * it is in, and how wide the piece's holes are. */
  function syncSectionCards(dom: BindSectionCardsPorts['dom'], design: Section) {
    const browser = dom.$('#pop2').querySelector<HTMLElement>('.mobile-add-browser'), cards = sectionCards(design);
    for (const b of browser?.querySelectorAll<HTMLElement>('[data-section-card]') ?? []) {
      const on = cards.some(one => one.card === b.dataset.sectionCard && one.on);
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    }
    const row = browser?.querySelector<HTMLElement>('[data-cable-hole-row]'), size = browser?.querySelector<HTMLElement>('[data-cable-size-row]');
    if (!row || !size) return;
    const now = cableChoiceOf(cableBoardsIn(design, design.sel)), boards = boardsFor(design), across = cableBore(studioCtx, design);
    const choices = now === 'none' ? [] : CABLE_CHOICES.filter(choice => choice === now || cableChoiceBoards(choice).every(board => boards.includes(board)));
    syncChoiceRow(row, 'cable-hole', choices, LABELS, now);
    const sizes = now === 'none' ? [] : grommetSizes(studioCtx);
    syncChoiceRow(size, 'cable-size', sizes.map(one => one.id), Object.fromEntries(sizes.map(one => [one.id, `${one.boreMm} mm`])), sizes.find(one => one.boreMm === across)?.id ?? '');
  }
  return { sectionCards, placeOfCards, boardForHole, syncSectionCards };
}

/** A card adds what it shows to the chosen section, or takes it out where the section has it; the rows under the cards set
 * the cable hole. One press, one undo step; what cannot be is refused by the command, with the reason. */
export function bindSectionCards({ dom, model, commands, inspector, lifetime }: BindSectionCardsPorts, { boardForHole }: Pick<ReturnType<typeof createSectionCards>, 'boardForHole'>) {
  const panel = dom.$('#pop2');
  panel.querySelector('.mobile-add-products')!.insertAdjacentHTML('afterend', `<div class="section-options">${choiceRow('cable-hole', 'Cable hole')}${choiceRow('cable-size', 'Hole size')}</div>`);
  const press: Readonly<Record<SectionCard, (design: Section) => boolean>> = {
    'cable-hole': design => {
      const board = boardForHole(design);
      return commands.setCableHoles(design.sel, cableBoardsIn(design, design.sel).length || !board ? [] : [board]);
    },
    'knee-space': design => commands.setBayFloor(design.sel, !openFloorsOf(design).has(design.sel)),
  };
  lifetime.listen(panel, 'click', (event: Event) => {
    const data = (event.target as HTMLElement).closest<HTMLElement>('[data-section-card],[data-cable-hole],[data-cable-size]')?.dataset, design = model.activeCabinet().state;
    if (!data) return;
    const done = data.sectionCard ? press[data.sectionCard as SectionCard](design)
      : data.cableHole ? commands.setCableHoles(design.sel, cableChoiceBoards(data.cableHole as CableChoice)) : commands.setCableGrommet(data.cableSize!);
    if (done) inspector.update(true);
  });
}
