import { FRONT_STYLES, type FrontStyleDef, madeIn } from '../../catalogue/domain/wardrobe/front-style-items';
import type { BoardDecorSKU } from '../../catalogue/domain/materials/decor-types';
import { DEFAULT_FRONT } from '../domain/wardrobe/front-styles';
import { styleFits, type FrontLeaf } from '../domain/wardrobe/front-geometries';
import { frontStyleArt } from './front-style-art';
import { lengthWithUnit } from '../../kit/presentation/length-unit-state';
import { esc } from './leaf-popover-cards';

interface StyleContext {
  current: BoardDecorSKU;
  shapes: readonly FrontLeaf[];
}

/** A style changes only geometry. The Finish picker owns the choice of board. */
export function styleBlockReason(style: FrontStyleDef, { current, shapes }: StyleContext) {
  if (shapes.length && !shapes.some(leaf => styleFits(style, leaf))) return 'Doesn’t fit';
  if (!madeIn(style, current)) return finishNeeded(style);
}
/** What a style is made in, in a few words, where the fronts' finish is another: a board that can be routed or framed. */
function finishNeeded({ decors }: Pick<FrontStyleDef, 'decors'>) {
  const plain = decors.includes('unicolor_matte'), wood = decors.includes('wood_melamine'), veneer = decors.includes('natural_veneer');
  return plain && wood ? 'Needs a plain or wood finish' : plain && veneer ? 'Needs matte colour or real wood' : 'Needs another finish';
}

// Studio renders sit over the vector drawing. A missing WebP or an offline editor keeps the drawing.
export function panelPhoto(kind: string | undefined) {
  if (!kind) return '';
  const panel = kind === 'solid' ? 'door-' + DEFAULT_FRONT.style : 'panel-' + kind;
  return photo(panel);
}

/** What each type of doors is, in a few words. */
const TYPE_NOTES: Readonly<Record<string, string>> = { none: 'Open shelves', hinged: 'Open on hinges', glass: 'In a frame', sliding: 'Need no room in front' };
const TYPE_NAMES: Readonly<Record<string, string>> = { none: 'None', hinged: 'Hinged', glass: 'Glass', sliding: 'Sliding' };
/** What a door type's card shows: its photo and its name, and beside the room what it is. */
export const typeCard = (kind: string) => `<span class="door-art bar-pic">${photo('panel-' + kind)}</span><span>${TYPE_NAMES[kind] ?? ''}</span><small class="bar-only" data-type-note>${TYPE_NOTES[kind] ?? ''}</small>`;
/** The doors a piece has are said on their type's card: how many, and how wide where they are alike, cm; without any, what the
 * piece `needs` to take them. */
export function sayDoors(card: HTMLElement, kind: string, widths: readonly number[] | undefined, needs?: string) {
  const [first, ...others] = widths ?? [], alike = first !== undefined && others.every(width => Math.abs(width - first) < .1);
  const note = card.querySelector('[data-type-note]')!, says = first === undefined ? needs ?? TYPE_NOTES[kind] ?? '' : alike ? `${widths!.length} doors, ${lengthWithUnit(first)} each` : `${widths!.length} doors`;
  if (note.textContent !== says) note.textContent = says;
}

function photo(name: string) {
  return `<span class="door-photo" aria-hidden="true" style="background-image:url('/assets/picker/fronts/${encodeURIComponent(name)}.webp')"></span>`;
}

/** The Style row of one front (a door leaf's, a drawer's): the offered styles, and its own first when it is no longer
 * offered (D3). `flat`: the finish it is in cannot take the style, so it shows as a plain board. */
export function styleRow(offered: readonly FrontStyleDef[], own: FrontStyleDef, active: string, context: StyleContext | undefined, flat: boolean) {
  const styles = offered.some(s => s.key === active) ? offered : [own, ...offered];
  return '<div class="door-hang bar-head"><span>Style</span></div>'
    + `<div class="door-grid door-styles bar-cards" role="group" aria-label="Style">${styles.map(s => styleCard(s, s.name, 'style-key', active, context)).join('')}</div>`
    + `<p class="door-style-note"${flat ? '' : ' hidden'}>Showing a flat front. Choose a style with a compatible finish.</p>`;
}

export function styleCard(style: FrontStyleDef, label: string, key: 'front-style' | 'style-key', active?: string, context?: StyleContext) {
  const blocked = context && styleBlockReason(style, context);
  const on = active === style.key && !blocked;
  const image = FRONT_STYLES.some(s => s.key === style.key) ? photo('door-' + style.key) : '';
  return `<button type="button" class="bar-card${on ? ' on' : ''}" data-${key}="${esc(style.key)}" aria-pressed="${on}"`
    + (blocked ? ' disabled' : '') + '>'
    + `<span class="door-art bar-pic"><svg viewBox="0 0 46 44" fill="none" stroke="#67584a" stroke-width=".55" aria-hidden="true">${frontStyleArt(style)}</svg>${image}</span>`
    + `<span>${esc(label)}</span><small>${blocked ?? ''}</small>${style.note ? `<small class="bar-only" data-style-note>${esc(style.note)}</small>` : ''}</button>`;
}
