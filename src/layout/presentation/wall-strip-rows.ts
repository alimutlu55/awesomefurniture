import { STRIP_SIDES, type StripSide } from '../../design/domain/wardrobe/wall-strips';
import type { WallStripOffer } from '../application/commands/wall-strip-commands';
import { STRIP_WALLS } from '../application/projects/strips-follow';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import { fieldChoices } from '../../catalogue/domain/construction/field-choices';
import { stripWidthKeyOf } from '../../furniture/domain/construction/strip-parameters';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { WALL_STRIP_MM, stripProblem } from '../../furniture/domain/wardrobe/wall-strips';
import { lengthWithUnit } from '../../kit/presentation/length-unit-state';
import { bindSizeNumber } from '../../kit/presentation/size-control';
import { groupHeading, row } from '../../kit/presentation/section-parts';
import { syncValueButtons } from '../../kit/presentation/value-buttons';

export interface WallStripRowsPorts {
  readonly studioCtx: StudioContext;
  readonly document: Pick<Document, 'createElement'>;
  readonly lifetime: Parameters<typeof bindSizeNumber>[0]['lifetime'];
  offers(): readonly WallStripOffer[];
  /** How far the walls beside it and the ceiling are (cm). */
  around(): Partial<Record<StripSide, number>>;
  /** Puts a strip on, sets its width (cm) or takes it off (null): one undo step, or refused with the reason. */
  set(side: StripSide, width?: number | null): boolean;
  /** Shows the rows again: a field whose number was refused goes back to the width the strip has. */
  render(): void;
}

const cm = (mm: number) => mm / 10;
const NONE_NEAR = 'To add a strip, move the piece close to a wall or the ceiling.';

/** Beside the room the strips stand under two rows, which say what there is and open out. */
interface Group { readonly id: string; readonly icon: string; readonly title: string; readonly sides: readonly StripSide[]; on(widths: Partial<Record<StripSide, string>>): string; away(length: string): string; readonly none: string }
const GROUPS: readonly Group[] = [
  { id: 'sides', icon: 'grip-across', title: 'Strips at the sides', sides: ['left', 'right'], none: 'None. No wall beside it.', away: length => `None. The wall is ${length} away.`,
    on: ({ left, right }) => left && right ? `${left} on the left, ${right} on the right` : left ? `${left} on the left` : `${right} on the right` },
  { id: 'top', icon: 'grip-upright', title: 'Strip at the ceiling', sides: ['top'], none: 'None. No level ceiling right above.', away: length => `None. ${length} free above.`, on: ({ top }) => `${top} up to the ceiling` },
];

/** One side: its wall, the strip's width while it is on, and the switch. */
const line = (side: StripSide) => `<div class="strip-row bar-setting" data-strip="${side}" hidden><span>${STRIP_WALLS[side]}</span>`
  + `<label class="strip-width bar-number"><input type="number" inputmode="decimal" step="0.1" min="${cm(WALL_STRIP_MM.min)}" max="${cm(WALL_STRIP_MM.max)}" aria-label="Filler strip width: ${STRIP_WALLS[side]}"><small>cm</small></label>`
  + '<div class="door-hang-seg" hidden></div>'
  + `<button type="button" class="strip-switch" role="switch" aria-checked="false" aria-label="Filler strip: ${STRIP_WALLS[side]}"><i></i></button></div>`;

/**
 * Legs & top's Sides: the filler strips of the chosen piece (wall-strips.ts). A switch for each wall beside it and for the
 * ceiling, where one is within reach or has a strip, and the strip's width while it is on. Where none is, what a strip is for
 * and how to get one, or why the piece takes none.
 */
export function createWallStripRows({ studioCtx, document, lifetime, offers, around, set, render }: WallStripRowsPorts) {
  requireStudioCtx(studioCtx, 'createWallStripRows');
  const root = document.createElement('div');
  root.className = 'wall-strips';
  root.setAttribute('role', 'group'); root.setAttribute('aria-label', 'Filler strips');
  root.innerHTML = '<b class="sheet-only">Filler strips</b><p class="small-note sheet-only" data-strips-none hidden></p>' + groupHeading('Closes the gaps')
    + GROUPS.map(({ id, icon, title, none, sides }) => `<div class="strip-group" data-strips="${id}"><div class="bar-only">${row({ attributes: 'data-strips-open aria-expanded="false"', icon, title, note: none })}<p class="small-note" hidden></p></div>${sides.map(line).join('')}</div>`).join('');
  const groups = GROUPS.map(group => {
    const host = root.querySelector<HTMLElement>(`[data-strips="${group.id}"]`)!, open = host.querySelector<HTMLElement>('[data-strips-open]')!;
    lifetime.listen(open, 'click', () => { open.setAttribute('aria-expanded', String(host.toggleAttribute('data-open'))); });
    return { ...group, says: open.querySelector('small')!, why: host.querySelector<HTMLElement>('p')! };
  });
  const lines = STRIP_SIDES.map(side => {
    const line = root.querySelector<HTMLElement>(`[data-strip="${side}"]`)!, input = line.querySelector('input')!, toggle = line.querySelector<HTMLButtonElement>('.strip-switch')!;
    lifetime.listen(toggle, 'click', () => { set(side, toggle.getAttribute('aria-checked') === 'true' ? null : undefined); });
    bindSizeNumber({ input, lifetime, commit: width => { if (Number.isFinite(width) && !set(side, width)) render(); }, finished: render });
    lifetime.listen(line, 'click', (event: Event) => {
      const width = (event.target as HTMLElement).closest<HTMLElement>('[data-strip-width]')?.dataset.stripWidth;
      if (width) set(side, Number(width));
    });
    return { side, line, input, toggle };
  });

  function sync(design: EditorDesign) {
    const here = offers(), there = around(), note = root.querySelector<HTMLElement>('[data-strips-none]')!;
    /** Why none of these sides takes a strip, or how to get one there. */
    const why = (sides: readonly StripSide[]) => { const refused = sides.map(side => stripProblem(design, side)); return refused.every(one => one !== null) ? refused[0]! : NONE_NEAR; };
    note.hidden = here.length > 0;
    note.textContent = why(STRIP_SIDES);
    for (const group of groups) {
      const mine = here.filter(({ side }) => group.sides.includes(side)), on = mine.flatMap(({ side, width }) => width === undefined ? [] : [[side, lengthWithUnit(width)]]);
      const away = group.sides.flatMap(side => there[side] ?? []);
      group.says.textContent = on.length ? group.on(Object.fromEntries(on)) : away.length ? group.away(lengthWithUnit(Math.min(...away))) : group.none;
      group.why.hidden = mine.length > 0;
      group.why.textContent = why(group.sides);
    }
    for (const { side, line, input, toggle } of lines) {
      const offer = here.find(o => o.side === side), width = offer?.width;
      line.hidden = !offer;
      toggle.setAttribute('aria-checked', String(width !== undefined));
      const field = line.querySelector<HTMLElement>('.strip-width')!, buttons = line.querySelector<HTMLElement>('.door-hang-seg')!;
      field.hidden = buttons.hidden = true;
      if (width === undefined) continue;
      const choices = fieldChoices(studioCtx.limits.limitFor(studioCtx, stripWidthKeyOf(side), design), Math.round(width * 10));
      field.hidden = choices.kind === 'list'; buttons.hidden = !field.hidden;
      if (choices.kind === 'list') {
        const values = choices.values.map(cm);
        syncValueButtons(line, { ...choices, values, labels: values.map(lengthWithUnit) }, width, 'strip-width');
        continue;
      }
      input.min = String(cm(choices.min)); input.max = String(cm(choices.max)); input.disabled = choices.disabled; input.title = choices.title;
      if ((root.getRootNode() as Document | ShadowRoot).activeElement !== input) input.value = String(width);
    }
  }
  return { root, sync };
}
