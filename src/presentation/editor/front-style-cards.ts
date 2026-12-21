import type { BoardDecorSKU } from '../../domain/materials/decor-types';
import { DEFAULT_FRONT, FRONT_STYLES, madeIn, type FrontStyleDef } from '../../domain/wardrobe/front-styles';
import { styleFits, type FrontLeaf } from '../../domain/wardrobe/front-geometries';
import { frontStyleArt } from './front-style-art';
import { esc } from './leaf-popover-cards';

interface StyleContext {
  current: BoardDecorSKU;
  shapes: readonly FrontLeaf[];
}

/** A style changes only geometry. The Finish picker owns the choice of board. */
export function styleBlockReason(style: FrontStyleDef, { current, shapes }: StyleContext) {
  if (shapes.length && !shapes.some(leaf => styleFits(style, leaf))) return 'Doesn’t fit';
  if (!madeIn(style, current)) return 'Not in this finish';
}

// Studio renders sit over the vector drawing. A missing WebP or an offline editor keeps the drawing.
export function panelPhoto(kind: string | undefined) {
  if (!kind) return '';
  const panel = kind === 'solid' ? 'door-' + DEFAULT_FRONT.style : 'panel-' + kind;
  return photo(panel);
}

function photo(name: string) {
  return `<span class="door-photo" aria-hidden="true" style="background-image:url('/assets/picker/fronts/${encodeURIComponent(name)}.webp')"></span>`;
}

export function styleCard(style: FrontStyleDef, label: string, key: 'front-style' | 'style-key', active?: string, context?: StyleContext) {
  const blocked = context && styleBlockReason(style, context);
  const on = active === style.key && !blocked;
  const image = FRONT_STYLES.some(s => s.key === style.key) ? photo('door-' + style.key) : '';
  return `<button type="button" class="${on ? 'on' : ''}" data-${key}="${esc(style.key)}" aria-pressed="${on}"`
    + (blocked ? ' disabled' : '') + '>'
    + `<span class="door-art"><svg viewBox="0 0 46 44" fill="none" stroke="#67584a" stroke-width=".55" aria-hidden="true">${frontStyleArt(style)}</svg>${image}</span>`
    + `<span>${esc(label)}</span><small>${blocked ?? ''}</small></button>`;
}
