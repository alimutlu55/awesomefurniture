import { createLegOffer, type LegOffer } from '../application/commands/leg-offer';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import { frameSilhouette, LEG_FORMS, legSilhouette, type LegFormKey } from '../../catalogue/domain/hardware/leg-shapes';
import type { LegFinishKey } from '../../design/domain/hardware/leg-finishes';
import { designKey } from '../../design/domain/design-settings';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import type { LegsChange } from '../domain/wardrobe/legs-change';
import { framed, groupHeading } from '../../kit/presentation/section-parts';
import { choiceRow, markBlockedChoices, syncChoiceRow } from '../../kit/presentation/choice-row';
import { currentLengthUnit, lengthWithUnit } from '../../kit/presentation/length-unit-state';

/** Legs & top's rows for the legs the chosen piece stands on (furniture/application/commands/leg-offer.ts), under how it stands
 * (legs-top-panel.ts): their style by its picture, their height, and a wooden one's colour. Hidden for a piece not on legs. */
export const legRows = () => '<div class="leg-styles bar-group" role="group" aria-label="Leg style" data-leg-style-row hidden>' + groupHeading('Legs') + '<div class="leg-cards bar-cards three"></div></div>'
  + choiceRow('leg-height', 'Height') + choiceRow('leg-finish', 'Colour', 'leg-colours');

/** The change a press on one of the rows' buttons asks for, or null for any other button. */
export function legsEditOf(button: HTMLElement): LegsChange | null {
  const { legStyle, legHeight, legFinish } = button.dataset;
  return legStyle ? { style: legStyle } : legHeight ? { heightMm: Number(legHeight) } : legFinish ? { finish: legFinish as LegFinishKey } : null;
}

const HEIGHT = 150, WIDE = 11, FRAME = 9.4;
const round = (v: number) => Number(v.toFixed(2));
/** A leg's picture: the corner of a piece standing on it, from the lines its 3D and its drawings are made of. */
export function legArt(key: LegFormKey): string {
  const form = LEG_FORMS[key], tall = HEIGHT / 10, parts = form.tubeMm ? frameSilhouette(form, HEIGHT, FRAME) : legSilhouette(form, HEIGHT, 1);
  const path = (part: (typeof parts)[number]) => 'M' + part.map(p => `${round(p.x)} ${round(tall - p.y)}`).join('L') + 'Z';
  const shapes = parts.map(part => `<path class="leg-shape" d="${path(part)}"/>`).join('');
  return `<svg viewBox="${-WIDE / 2} -2.2 ${WIDE} ${tall + 2.6}" aria-hidden="true"><path class="leg-piece" d="M${-WIDE / 2} -2.2H${WIDE / 2}V0H${-WIDE / 2}Z"/>${shapes}</svg>`;
}

/** A piece's legs, as Legs & top offers them under the studio's items. */
export function createLegFields({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createLegFields');
  const { legOffer } = createLegOffer({ studioCtx });
  let read = '', offer: LegOffer | undefined;

  /** Shows the rows for the chosen piece. What it offers is worked out again only when the piece changed. */
  function syncLegFields(root: HTMLElement, design: EditorDesign) {
    const key = designKey(design);
    if (key !== read || !offer) { read = key; offer = legOffer(design); }
    const { styles, heights, finishes } = offer, row = root.querySelector<HTMLElement>('[data-leg-style-row]')!, cards = row.querySelector<HTMLElement>('.leg-cards')!, shown = styles.map(s => s.key).join();
    row.hidden = !styles.length;
    if (cards.dataset.choices !== shown) {
      cards.dataset.choices = shown;
      cards.innerHTML = styles.map(s => `<button type="button" class="bar-card" data-leg-style="${s.key}">${framed(legArt(s.form))}<span></span></button>`).join('');
      cards.querySelectorAll('button>span').forEach((label, i) => { label.textContent = styles[i]!.label; });
    }
    cards.querySelectorAll<HTMLButtonElement>('button').forEach((button, i) => { const on = !!styles[i]?.chosen; button.classList.toggle('on', on); button.setAttribute('aria-pressed', String(on)); });
    const height = root.querySelector<HTMLElement>('[data-leg-height-row]')!, colour = root.querySelector<HTMLElement>('[data-leg-finish-row]')!;
    syncChoiceRow(height, 'leg-height', heights.map(h => String(h.mm)), Object.fromEntries(heights.map(h => [h.mm, lengthWithUnit(h.mm / 10)])), String(heights.find(h => h.chosen)?.mm), currentLengthUnit());
    markBlockedChoices(height, 'leg-height', Object.fromEntries(heights.flatMap(h => h.blocked ? [[h.mm, h.blocked]] : [])));
    syncChoiceRow(colour, 'leg-finish', finishes.map(f => f.key), Object.fromEntries(finishes.map(f => [f.key, `<i style="background:${f.colour}"></i>${f.label}`])), finishes.find(f => f.chosen)?.key ?? '');
  }
  return { syncLegFields };
}
