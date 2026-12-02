import type { SketchCell, SketchRect } from '../../domain/sketch/sketch';
import { fillRange } from '../../domain/sketch/sketch-rules';
import { FRONT_OVERLAYS, FRONT_STYLES } from '../../domain/wardrobe/front-styles';
import { esc, measureNumber, unitSuffix } from '../editor/editor-format.js';

/**
 * The panel for the space picked (a drag corner to corner over it, or a tap): how it closes (no door, one door hinged on
 * either side, a pair, its panel of board, glass or mirror), drawer fronts, what stands inside, and the style every front
 * of the piece shares. Only what the rules allow is offered. Markup and the change each control asks for; the sheet
 * applies it.
 */
export type FrontChoice =
  | { readonly kind: 'cell'; readonly cell: Partial<SketchCell> }
  | { readonly kind: 'fronts'; readonly style?: string; readonly overlay?: string }
  | { readonly kind: 'close' };

/** Which doors the rules let this space take: one leaf across it, or a pair (each within the leaf limit). */
export interface DoorFits { readonly single: boolean; readonly pair: boolean }

const cm = (v: number) => measureNumber(Math.round(v * 10) / 10);

export function frontMenuMarkup(cell: SketchCell, rect: SketchRect, fronts: { style?: string | undefined; overlay?: string | undefined }, fits: DoorFits): string {
  const h = rect.y1 - rect.y0, on = (v: boolean) => ` aria-pressed="${v}"`, door = cell.front !== 'open';
  const style = fronts.style ?? FRONT_STYLES[0].key, overlay = fronts.overlay ?? FRONT_OVERLAYS[0].key;
  const styleDef = FRONT_STYLES.find(s => s.key === style) ?? FRONT_STYLES[0];
  const drawers = fillRange('drawers', h), shelves = fillRange('shelves', h);
  const seg = (attrs: string, label: string, pressed: boolean, why = '') =>
    `<button type="button" ${attrs}${on(pressed)}${why ? ` disabled title="${esc(why)}"` : ''}>${esc(label)}</button>`;
  const option = (key: string, label: string, selected: boolean, disabled = false) =>
    `<option value="${key}"${selected ? ' selected' : ''}${disabled ? ' disabled' : ''}>${esc(label)}</option>`;
  const oneDoor = fits.single ? '' : 'One door cannot span this space: choose a pair', twoDoors = fits.pair ? '' : 'Too wide for a pair: add an upright first';
  const counts = drawers ? Array.from({ length: Math.min(drawers[1], drawers[0] + 4) - drawers[0] + 1 }, (_, i) => drawers[0] + i) : [];
  const stepper = (cell.fill === 'shelves' || cell.fill === 'drawers') && cell.count !== undefined
    ? `<span class="skm-step"><button type="button" data-count="-1" aria-label="Fewer">−</button><output>${cell.count}</output><button type="button" data-count="1" aria-label="More">+</button></span>` : '';
  return `<header class="skm-head"><span><small>This space</small><b>${cm(rect.x1 - rect.x0)} × ${cm(h)}${unitSuffix()}</b></span>`
    + `<button type="button" class="skm-x" data-menu-close aria-label="Close">×</button></header>`
    + `<section><h4>Closes with</h4><div class="skm-seg">${seg('data-front="open"', 'Nothing', cell.front === 'open')}`
    + seg('data-front="door" data-hinge="left"', 'Door, hinge left', cell.front === 'door' && (cell.hinge ?? 'left') === 'left', oneDoor)
    + seg('data-front="door" data-hinge="right"', 'Door, hinge right', cell.front === 'door' && cell.hinge === 'right', oneDoor)
    + seg('data-front="pair"', 'Pair of doors', cell.front === 'pair', twoDoors) + '</div>'
    + (twoDoors ? `<p class="skm-note">${twoDoors}.</p>` : '')
    + `<label class="skm-field">Door panel<select data-glass${door ? '' : ' disabled'}>${option('', 'Board, as the piece', !cell.glass)}`
    + `${option('glass', 'Glass', cell.glass === 'glass')}${option('mirror', 'Mirror', cell.glass === 'mirror')}</select></label></section>`
    + `<section><h4>Drawer fronts</h4><div class="skm-chips">${counts.length ? counts.map(k =>
      seg(`data-drawers="${k}"`, `${k} drawers`, cell.front === 'open' && cell.fill === 'drawers' && cell.count === k)).join('') : '<p class="skm-note">Too low for drawers.</p>'}</div></section>`
    + `<section><h4>Inside</h4><div class="skm-seg">${seg('data-fill="empty"', 'Empty', cell.fill === 'empty')}`
    + seg('data-fill="shelves"', 'Shelves', cell.fill === 'shelves', shelves ? '' : 'Too low for a shelf') + seg('data-fill="rail"', 'Rail', cell.fill === 'rail')
    + seg('data-fill="drawers"', 'Inner drawers', door && cell.fill === 'drawers', !drawers ? 'Too low for drawers' : door ? '' : 'Inner drawers sit behind a door') + `</div>${stepper}</section>`
    + `<section class="skm-all"><h4>Every front of the piece</h4><div class="skm-row">`
    + `<label class="skm-field">Style<select data-fronts="style">${FRONT_STYLES.map(s => option(s.key, s.name, s.key === style)).join('')}</select></label>`
    + `<label class="skm-field">Fitted<select data-fronts="overlay">${FRONT_OVERLAYS.map(o => option(o.key, o.name, o.key === overlay, !(styleDef.overlays as readonly string[]).includes(o.key))).join('')}</select></label>`
    + `</div></section>`;
}

/** What a click in the panel asks for, given the space as it is. */
export function frontMenuChoice(target: HTMLElement, cell: SketchCell): FrontChoice | null {
  const at = <K extends string>(attr: string) => target.closest<HTMLElement>(`[${attr}]`)?.getAttribute(attr) as K | null | undefined;
  if (target.closest('[data-menu-close]')) return { kind: 'close' };
  const front = at<'door' | 'pair' | 'open'>('data-front');
  if (front) return { kind: 'cell', cell: { front, ...(front === 'door' ? { hinge: at<'left' | 'right'>('data-hinge') ?? 'left' } : {}), ...(front === 'open' ? { glass: undefined } : {}) } };
  const drawers = at('data-drawers');
  if (drawers) return { kind: 'cell', cell: { front: 'open', fill: 'drawers', count: Number(drawers), glass: undefined } };
  const fill = at<SketchCell['fill']>('data-fill');
  if (fill) return { kind: 'cell', cell: { fill, count: undefined } };
  const step = at('data-count');
  if (step && cell.count !== undefined) return { kind: 'cell', cell: { count: cell.count + Number(step) } };
  return null;
}

/** What a dropdown in the panel asks for: the door's panel, or the style every front shares. */
export function frontMenuChange(target: HTMLSelectElement): FrontChoice | null {
  if (target.hasAttribute('data-glass')) return { kind: 'cell', cell: { glass: target.value === 'glass' || target.value === 'mirror' ? target.value : undefined } };
  const which = target.dataset.fronts;
  if (which === 'style') return { kind: 'fronts', style: target.value };
  if (which === 'overlay') return { kind: 'fronts', overlay: target.value };
  return null;
}
