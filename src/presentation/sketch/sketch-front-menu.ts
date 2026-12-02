import type { SketchCell, SketchRect } from '../../domain/sketch/sketch';
import { fillRange } from '../../domain/sketch/sketch-rules';
import { FRONT_OVERLAYS, FRONT_STYLES } from '../../domain/wardrobe/front-styles';
import { esc, measureNumber, unitSuffix } from '../editor/editor-format.js';

/**
 * The menu a slanted drag (or a tap on a space) opens, as Flatma's does: how the piece's fronts are hung and made, then
 * this space's door (hinged left or right, a pair, glazed or mirrored), its drawers (only the counts that fit), and what
 * stands inside. Markup and the change each button asks for; the sheet applies it.
 */
export type FrontChoice =
  | { readonly kind: 'cell'; readonly cell: Partial<SketchCell>; readonly close: boolean }
  | { readonly kind: 'fronts'; readonly style?: string; readonly overlay?: string }
  | { readonly kind: 'close' };

const ICON = {
  left: '<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="1"/><path d="M16 10v4"/><path d="M5 3l6 9-6 9" class="hinge"/></svg>',
  right: '<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="1"/><path d="M8 10v4"/><path d="M19 3l-6 9 6 9" class="hinge"/></svg>',
  pair: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="1"/><path d="M12 3v18M10 10v4M14 10v4"/></svg>',
  open: '<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="1" stroke-dasharray="3 2"/></svg>',
  drawers: (k: number) => `<svg viewBox="0 0 24 24">${Array.from({ length: k }, (_, i) => {
    const h = 18 / k, y = 3 + i * h;
    return `<rect x="4" y="${y}" width="16" height="${h}" rx=".5"/><path d="M10 ${y + Math.min(2.5, h / 3)}h4"/>`;
  }).join('')}</svg>`,
};

/** Which doors the rules let this space take: one leaf across it, or a pair (each within the leaf limit). */
export interface DoorFits { readonly single: boolean; readonly pair: boolean }

export function frontMenuMarkup(cell: SketchCell, rect: SketchRect, fronts: { style?: string | undefined; overlay?: string | undefined }, fits: DoorFits): string {
  const w = rect.x1 - rect.x0, h = rect.y1 - rect.y0, on = (v: boolean) => ` aria-pressed="${v}"`;
  const style = fronts.style ?? FRONT_STYLES[0].key, overlay = fronts.overlay ?? FRONT_OVERLAYS[0].key;
  const styleDef = FRONT_STYLES.find(s => s.key === style) ?? FRONT_STYLES[0];
  const door = cell.front !== 'open', drawers = fillRange('drawers', h), shelves = fillRange('shelves', h);
  const tab = (attr: string, key: string, label: string, pressed: boolean, disabled = false) =>
    `<button type="button" ${attr}="${key}"${on(pressed)}${disabled ? ' disabled' : ''}>${esc(label)}</button>`;
  const tile = (attrs: string, icon: string, label: string, pressed: boolean, why = '') =>
    `<button type="button" class="skm-tile" ${attrs}${on(pressed)} title="${esc(why || label)}"${why ? ' disabled' : ''}>${icon}<span>${esc(label)}</span></button>`;
  const wide = 'Too wide for one door: use a pair', wider = 'Too wide for a pair: draw an upright first';
  const drawerTiles = drawers ? Array.from({ length: Math.min(drawers[1], 6) - drawers[0] + 1 }, (_, i) => drawers[0] + i)
    .map(k => tile(`data-drawers="${k}"`, ICON.drawers(Math.min(k, 6)), String(k), cell.front === 'open' && cell.fill === 'drawers' && cell.count === k)).join('')
    : '<small class="skm-none">Too low for drawers</small>';
  const count = (cell.fill === 'shelves' || cell.fill === 'drawers') && cell.count !== undefined
    ? `<span class="skm-step"><button type="button" data-count="-1" aria-label="Fewer">−</button><output>${cell.count}</output><button type="button" data-count="1" aria-label="More">+</button></span>` : '';
  return `<header class="skm-head"><b>${measureNumber(Math.round(w * 10) / 10)} × ${measureNumber(Math.round(h * 10) / 10)} ${unitSuffix().trim()}</b>`
    + `<button type="button" class="skm-x" data-menu-close aria-label="Close">×</button></header>`
    + `<div class="skm-tabs" role="group" aria-label="Hung">${FRONT_OVERLAYS.map(o => tab('data-overlay', o.key, o.name, overlay === o.key, !(styleDef.overlays as readonly string[]).includes(o.key))).join('')}</div>`
    + `<div class="skm-tabs" role="group" aria-label="Fronts">${FRONT_STYLES.map(s => tab('data-style', s.key, s.name, style === s.key)).join('')}</div>`
    + `<div class="skm-tabs" role="group" aria-label="Door made of">${tab('data-glass', '', 'Board', door && !cell.glass, !door)}${tab('data-glass', 'glass', 'Glass', cell.glass === 'glass', !door)}`
    + `${tab('data-glass', 'mirror', 'Mirror', cell.glass === 'mirror', !door)}</div>`
    + `<div class="skm-row"><span class="skm-label">Door</span>`
    + tile('data-front="door" data-hinge="left"', ICON.left, 'Left', cell.front === 'door' && (cell.hinge ?? 'left') === 'left', fits.single ? '' : wide)
    + tile('data-front="door" data-hinge="right"', ICON.right, 'Right', cell.front === 'door' && cell.hinge === 'right', fits.single ? '' : wide)
    + tile('data-front="pair"', ICON.pair, 'Pair', cell.front === 'pair', fits.pair ? '' : wider) + tile('data-front="open"', ICON.open, 'Open', cell.front === 'open')
    + (fits.pair ? '' : `<small class="skm-none">${wider}.</small>`) + '</div>'
    + `<div class="skm-row"><span class="skm-label">Drawers</span>${drawerTiles}</div>`
    + `<div class="skm-row"><span class="skm-label">Inside</span>${tab('data-fill', 'empty', 'Empty', cell.fill === 'empty')}`
    + tab('data-fill', 'shelves', 'Shelves', cell.fill === 'shelves', !shelves) + tab('data-fill', 'rail', 'Rail', cell.fill === 'rail')
    + tab('data-fill', 'drawers', 'Inner drawers', door && cell.fill === 'drawers', !drawers || !door) + count + '</div>'
    + `<footer class="skm-foot"><button type="button" data-menu-close>Done</button></footer>`;
}

/** What a click in the menu asks for, given the space as it is. */
export function frontMenuChoice(target: HTMLElement, cell: SketchCell): FrontChoice | null {
  const at = <K extends string>(attr: string) => target.closest<HTMLElement>(`[${attr}]`)?.getAttribute(attr) as K | null | undefined;
  if (target.closest('[data-menu-close]')) return { kind: 'close' };
  const style = at('data-style'), overlay = at('data-overlay');
  if (style) return { kind: 'fronts', style };
  if (overlay) return { kind: 'fronts', overlay };
  const glass = at('data-glass');
  if (glass !== undefined && glass !== null) return { kind: 'cell', cell: { glass: glass === 'glass' || glass === 'mirror' ? glass : undefined }, close: false };
  const front = at<'door' | 'pair' | 'open'>('data-front');
  if (front) return { kind: 'cell', cell: { front, ...(front === 'door' ? { hinge: at<'left' | 'right'>('data-hinge') ?? 'left' } : {}), ...(front === 'open' ? { glass: undefined } : {}) }, close: true };
  const drawers = at('data-drawers');
  if (drawers) return { kind: 'cell', cell: { front: 'open', fill: 'drawers', count: Number(drawers), glass: undefined }, close: true };
  const fill = at<SketchCell['fill']>('data-fill');
  if (fill) return { kind: 'cell', cell: { fill, count: undefined }, close: false };
  const step = at('data-count');
  if (step && cell.count !== undefined) return { kind: 'cell', cell: { count: cell.count + Number(step) }, close: false };
  return null;
}
