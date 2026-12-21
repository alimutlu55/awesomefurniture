import type { BoardDecorSKU } from '../../domain/materials/decor-types';
import { DEFAULT_FRONT, FRONT_STYLES, madeIn, type FrontStyleDef } from '../../domain/wardrobe/front-styles';
import { styleFits, type FrontLeaf } from '../../domain/wardrobe/front-geometries';
import { frontStyleArt } from './front-style-art';
import { esc } from './leaf-popover-cards';

/** Keep the current board whenever possible. A routed detail in a wood-look finish pairs with real veneer,
 * otherwise use the closest offered colour. Only pairings shown on the card are submitted by the picker. */
export function finishForStyle(style: FrontStyleDef, current: BoardDecorSKU, offered: readonly BoardDecorSKU[]) {
  if (madeIn(style, current)) return current;
  const rgb = (colour: string) => [1, 3, 5].map(i => parseInt(colour.slice(i, i + 2), 16));
  const target = rgb(current.pbr.baseHex);
  const compatible = offered.filter(board => board.allowedZones.includes('fronts') && board.category !== 'glass_mirror' && madeIn(style, board));
  const veneer = current.category === 'wood_melamine' ? compatible.filter(b => b.category === 'natural_veneer') : [];
  let nearest: BoardDecorSKU | undefined, best = Infinity;
  for (const board of veneer.length ? veneer : compatible) {
    const distance = rgb(board.pbr.baseHex).reduce((sum, c, i) => sum + (c - target[i]!) ** 2, 0);
    if (distance < best) { nearest = board; best = distance; }
  }
  return nearest;
}

export interface StyleContext {
  current: BoardDecorSKU;
  boards: readonly BoardDecorSKU[];
  shapes: readonly FrontLeaf[];
}

export function styleChoice(style: FrontStyleDef, context: StyleContext) {
  const { current, boards, shapes } = context;
  if (shapes.length && !shapes.some(leaf => styleFits(style, leaf))) return { blocked: 'Doesn’t fit' };
  const board = finishForStyle(style, current, boards);
  if (!board) return { blocked: 'No matching finish' };
  return board.id === current.id ? {} : { pair: board };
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
  const { pair, blocked } = context ? styleChoice(style, context) : {};
  const on = active === style.key && !pair && !blocked;
  const image = FRONT_STYLES.some(s => s.key === style.key) ? photo('door-' + style.key) : '';
  const hint = pair ? `+ ${esc(pair.name)}` : blocked;
  return `<button type="button" class="${on ? 'on' : ''}" data-${key}="${esc(style.key)}" aria-pressed="${on}"`
    + (pair ? ` data-style-finish="${esc(pair.id)}"` : '') + (blocked ? ' disabled' : '') + '>'
    + `<span class="door-art"><svg viewBox="0 0 46 44" fill="none" stroke="#67584a" stroke-width=".55" aria-hidden="true">${frontStyleArt(style)}</svg>${image}</span>`
    + `<span>${esc(label)}</span><small>${hint ?? ''}</small></button>`;
}
