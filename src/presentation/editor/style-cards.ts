import { styleNoteText } from '../../application/commands/style-changes';
import type { StyleMark } from '../../application/commands/style-commands';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import type { PieceStyle } from '../../domain/furniture/piece-styles';
import { findDecor } from '../../domain/materials/decor-catalog';

export interface StyleCardsPorts {
  readonly studioCtx: StudioContext;
  /** The styles what is chosen may be put in; none: no cards. */
  styles(): readonly PieceStyle[];
  /** The style all of it is in, with what of it was fitted or left. */
  mark(): StyleMark;
  choose(style: string): void;
  /** Whether the panel is open: which style a piece is in is worked out only then. */
  shown(): boolean;
}

/** The first thing in Finish: a card for each finished style, a picture of a sideboard in it (furniture/piece-styles.ts). A tap
 * puts the piece, or every piece picked, in it whole. Under the cards, in a line, what the piece took otherwise. */
export function createStyleCards(document: Document, { studioCtx, styles, mark, choose, shown }: StyleCardsPorts) {
  requireStudioCtx(studioCtx, 'createStyleCards');
  const element = document.createElement('section');
  element.className = 'style-cards'; element.setAttribute('aria-label', 'Style');
  element.innerHTML = '<h4>Style</h4><div class="sc-row"></div><p class="sc-said" role="status" hidden></p>';
  const row = element.querySelector<HTMLElement>('.sc-row')!, said = element.querySelector<HTMLElement>('.sc-said')!;
  let drawn = '';
  function card(style: PieceStyle) {
    const button = document.createElement('button'), picture = document.createElement('i'), name = document.createElement('b'), note = document.createElement('small');
    button.type = 'button'; button.className = 'sc-card'; button.dataset.pieceStyle = style.key;
    if (style.picture) { const image = document.createElement('img'); image.alt = ''; image.decoding = 'async'; image.src = style.picture; picture.append(image); }
    // A business's own style with no picture: its fronts between its body's boards.
    else { const colour = (id: string) => findDecor(studioCtx, id)?.pbr.baseHex ?? ''; picture.style.background = colour(style.fronts); picture.style.borderColor = colour(style.carcass); picture.className = 'plain'; }
    name.textContent = style.name; note.textContent = style.note;
    // A business's own words are not the app's to translate.
    if (style.basedOn) { name.translate = false; if (style.note) note.translate = false; }
    button.append(picture, name, note);
    button.onclick = () => choose(style.key);
    return button;
  }
  function sync() {
    if (!shown()) return;
    const offered = styles(), keys = offered.map(style => style.key).join();
    element.hidden = !offered.length;
    if (keys !== drawn) { drawn = keys; row.replaceChildren(...offered.map(card)); }
    const { style: on, notes } = offered.length ? mark() : { style: null, notes: [] };
    for (const button of row.querySelectorAll<HTMLButtonElement>('[data-piece-style]')) {
      const chosen = button.dataset.pieceStyle === on;
      button.classList.toggle('on', chosen); button.setAttribute('aria-pressed', String(chosen));
    }
    // Each its own piece of text, so each is read in the person's language.
    said.replaceChildren(...notes.map(note => { const part = document.createElement('span'); part.textContent = styleNoteText(note); return part; }));
    said.hidden = !notes.length;
  }
  return { element, sync };
}
