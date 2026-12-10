import type { SketchCell, SketchRect } from '../../domain/sketch/sketch';
import { boardName, itemName, takeOut, type QuickFills } from '../../domain/sketch/sketch-fittings';
import { esc, measureNumber, unitSuffix } from '../editor/editor-format.js';

/**
 * The small panel beside what is picked, and only that: for a space, what is in front of it and what is inside; for a
 * board, the clear gap either side and Remove. Markup and the change each control asks for; the sheet applies it.
 */
export type SpaceChoice =
  | { readonly kind: 'cell'; readonly cell: Partial<SketchCell> }
  | { readonly kind: 'remove' }
  | { readonly kind: 'more' }
  | { readonly kind: 'fitting'; readonly fitting: string }
  | { readonly kind: 'close' };

const cm = (v: number) => measureNumber(Math.round(v * 10) / 10);
const ICON = {
  open: '<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="1" stroke-dasharray="3 2"/></svg>',
  left: '<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="1"/><path d="M16 10v4"/><path d="M19 3 5 12l14 9" class="swing"/></svg>',
  right: '<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="1"/><path d="M8 10v4"/><path d="M5 3l14 9-14 9" class="swing"/></svg>',
  pair: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="1"/><path d="M12 3v18M10 10v4M14 10v4"/></svg>',
  empty: '<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="1"/></svg>',
  shelves: '<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="1"/><path d="M4 9h16M4 15h16"/></svg>',
  rail: '<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="1"/><path d="M6 7h12M12 7v2l-4 3h8l-4-3"/></svg>',
  drawers: '<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="1"/><path d="M4 9h16M4 15h16M10 6h4M10 12h4M10 18h4"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="6" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="18" cy="12" r="1.2"/></svg>',
};

/** A space picked: in front of it (open, a door either way, two doors; board, glass or mirror) and inside it: the quick
 * fills, and More, which opens every other fitting the piece takes (`choices`) to put in; then what it keeps, each to take
 * out. */
/** `fills`: the quick fills the business offers here (sketch-fittings.ts `quickFills`). */
export function spaceMenuMarkup(cell: SketchCell, rect: SketchRect, problem: string | undefined, choices: readonly { kind: string; name: string; icon: string }[], more: boolean,
  fills: QuickFills): string {
  const on = (v: boolean) => ` aria-pressed="${v}"`, door = cell.front !== 'open';
  const tile = (attrs: string, icon: string, label: string, pressed: boolean) =>
    `<button type="button" class="skp-tile" ${attrs}${on(pressed)}>${icon}<span>${esc(label)}</span></button>`;
  /** A quick fill the business offers (sketch-fittings.ts `quickFills`), or the one the space already has. */
  const fill = (key: 'shelves' | 'drawers' | 'rail', icon: string, label: string) =>
    fills[key] || cell.fill === key ? tile(`data-fill="${key}"`, icon, label, cell.fill === key) : '';
  const count = (cell.fill === 'shelves' || cell.fill === 'drawers') && cell.count !== undefined
    ? `<span class="skp-count"><button type="button" data-count="-1" aria-label="Fewer">−</button><output>${cell.count}</output>`
      + `<button type="button" data-count="1" aria-label="More">+</button></span>` : '';
  return `<header class="skp-head"><b>${cm(rect.x1 - rect.x0)} × ${cm(rect.y1 - rect.y0)}${unitSuffix()}</b>`
    + `<button type="button" class="skp-x" data-close aria-label="Close">×</button></header>`
    + (problem ? `<p class="skp-problem" role="alert">${esc(problem)}</p>` : '')
    + `<p class="skp-label">In front</p><div class="skp-tiles">`
    + tile('data-front="open"', ICON.open, 'Open', cell.front === 'open')
    + tile('data-front="door" data-hinge="left"', ICON.left, 'Door', cell.front === 'door' && (cell.hinge ?? 'left') === 'left')
    + tile('data-front="door" data-hinge="right"', ICON.right, 'Door', cell.front === 'door' && cell.hinge === 'right')
    + tile('data-front="pair"', ICON.pair, 'Two doors', cell.front === 'pair') + '</div>'
    + (door ? `<div class="skp-chips">${(['', 'glass', 'mirror'] as const).map(g =>
      `<button type="button" data-glass="${g}"${on((cell.glass ?? '') === g)}>${g ? (g === 'glass' ? 'Glass' : 'Mirror') : 'Board'}</button>`).join('')}</div>` : '')
    + `<p class="skp-label">Inside</p><div class="skp-tiles">`
    + tile('data-fill="empty"', ICON.empty, 'Empty', cell.fill === 'empty') + fill('shelves', ICON.shelves, 'Shelves')
    + fill('rail', ICON.rail, 'Hanging') + fill('drawers', ICON.drawers, 'Drawers')
    + (choices.length ? tile(`data-more aria-expanded="${more}"`, ICON.more, more ? 'Less' : 'More', false) : '')
    + (more ? choices.map(c => tile(`data-fitting="${esc(c.kind)}"`, `<svg viewBox="0 0 24 24"><path d="${esc(c.icon)}"/></svg>`, c.name,
      cell.fill === 'fittings' && !!cell.items?.some(it => it.k === c.kind))).join('') : '')
    + `</div>${count}` + keptMarkup(cell);
}

/** The fittings a space keeps, bottom first, each with its height, then the boards it keeps with their lengths, each with a
 * button to take it out. */
function keptMarkup(cell: SketchCell): string {
  if (cell.fill !== 'fittings') return '';
  const row = (ref: string, name: string, size: number) => `<li><span>${esc(name)}</span><small>${cm(size)}${unitSuffix()}</small>`
    + `<button type="button" data-take-out="${ref}" aria-label="Take out ${esc(name)}">×</button></li>`;
  const rows = [...(cell.items ?? []).map((it, k) => row('i' + k, itemName(it), it.h)),
    ...(cell.boards ?? []).map((b, k) => { const { name, length } = boardName(b); return row('b' + k, name, length); })];
  return rows.length ? `<ul class="skp-items">${rows.join('')}</ul>` : '';
}

/** A board picked: the clear gap on each side, typed to move it, and Remove. */
export function boardMenuMarkup(axis: 'v' | 'h', gaps: { before: number | null; after: number | null }): string {
  const field = (side: 'before' | 'after', label: string, v: number | null) => v === null ? ''
    : `<label class="skp-field">${label}<input type="number" inputmode="decimal" step="0.1" min="0" data-gap="${side}" value="${v}"></label>`;
  const [before, after] = axis === 'v' ? ['Space left', 'Space right'] : ['Space below', 'Space above'];
  return `<header class="skp-head"><b>${axis === 'v' ? 'Upright' : 'Shelf'}</b><button type="button" class="skp-x" data-close aria-label="Close">×</button></header>`
    + `<div class="skp-fields">${field('before', before, gaps.before)}${field('after', after, gaps.after)}</div>`
    + `<button type="button" class="skp-remove" data-remove>Remove</button>`;
}

/** What a click in the panel asks for, given the space as it is. */
export function spaceChoice(target: HTMLElement, cell: SketchCell | undefined): SpaceChoice | null {
  const at = <K extends string>(attr: string) => target.closest<HTMLElement>(`[${attr}]`)?.getAttribute(attr) as K | null | undefined;
  if (target.closest('[data-close]')) return { kind: 'close' };
  if (target.closest('[data-remove]')) return { kind: 'remove' };
  if (target.closest('[data-more]')) return { kind: 'more' };
  const put = at('data-fitting');
  if (put) return { kind: 'fitting', fitting: put };
  if (!cell) return null;
  const out = at('data-take-out');
  if (out) return { kind: 'cell', cell: takeOut(cell, out) };
  const front = at<'door' | 'pair' | 'open'>('data-front');
  if (front) return { kind: 'cell', cell: { front, ...(front === 'door' ? { hinge: at<'left' | 'right'>('data-hinge') ?? 'left' } : {}), ...(front === 'open' ? { glass: undefined } : {}) } };
  const glass = at('data-glass');
  if (glass !== null && glass !== undefined) return { kind: 'cell', cell: { glass: glass === 'glass' || glass === 'mirror' ? glass : undefined } };
  const fill = at<SketchCell['fill']>('data-fill');
  if (fill) return { kind: 'cell', cell: { fill, count: undefined, items: undefined, boards: undefined } };
  const step = at('data-count');
  if (step && cell.count !== undefined) return { kind: 'cell', cell: { count: cell.count + Number(step) } };
  return null;
}
