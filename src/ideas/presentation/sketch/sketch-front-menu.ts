import type { SketchCell, SketchRect } from '../../../design/domain/sketch/sketch';
import { boardName, itemName, takeOut, type QuickFills } from '../../../furniture/domain/sketch/sketch-fittings';
import { esc, measureNumber, unitSuffix } from '../../../kit/presentation/editor-format.js';

/**
 * The small panel beside what is picked, and only that: for a space, what is in front of it and what is inside; for a
 * fitting, its height and the space under and over it; for a board, the clear gap either side; and for both Duplicate and
 * Remove. Markup and the change each control asks for; sketch-picked.ts makes it.
 */
export type SpaceChoice =
  | { readonly kind: 'cell'; readonly cell: Partial<SketchCell> }
  | { readonly kind: 'remove' }
  /** One more of it. */
  | { readonly kind: 'copy' }
  /** The space a fitting stands in. */
  | { readonly kind: 'space' }
  /** A door of its own for each space one door closes. */
  | { readonly kind: 'apart' }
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
};

/** A space picked: in front of it (open, a door either way, two doors; board, glass or mirror) and inside it: filled evenly
 * at once (`fills`: the quick fills the business offers here, sketch-fittings.ts `quickFills`), and what it keeps, each to
 * take out. `behind`: how many spaces its one door closes. */
export function spaceMenuMarkup(cell: SketchCell, rect: SketchRect, problem: string | undefined, fills: QuickFills, behind: number, fits: (patch: Partial<SketchCell>, apart?: boolean) => boolean = () => true): string {
  const on = (v: boolean) => ` aria-pressed="${v}"`, door = cell.front !== 'open';
  const tile = (attrs: string, icon: string, label: string, pressed: boolean) =>
    `<button type="button" class="skp-tile" data-i18n-sense="space" ${attrs}${on(pressed)}>${icon}<span>${esc(label)}</span></button>`;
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
    + (fits({ front: 'door', hinge: 'left' }) ? tile('data-front="door" data-hinge="left"', ICON.left, 'Door', cell.front === 'door' && (cell.hinge ?? 'left') === 'left') : '')
    + (fits({ front: 'door', hinge: 'right' }) ? tile('data-front="door" data-hinge="right"', ICON.right, 'Door', cell.front === 'door' && cell.hinge === 'right') : '')
    + (fits({ front: 'pair' }) ? tile('data-front="pair"', ICON.pair, 'Two doors', cell.front === 'pair') : '') + '</div>'
    + (door ? `<div class="skp-chips">${(['', 'glass', 'mirror'] as const).filter(g => fits({ glass: g || undefined })).map(g =>
      `<button type="button" data-glass="${g}"${on((cell.glass ?? '') === g)}>${g ? (g === 'glass' ? 'Glass' : 'Mirror') : 'Board'}</button>`).join('')}</div>` : '')
    + (door && behind > 1 && fits({}, true) ? `<p class="skp-note">One door over ${behind} spaces. <button type="button" class="skp-link" data-apart>A door each</button></p>` : '')
    + `<p class="skp-label">Fill it evenly</p><div class="skp-tiles">`
    + tile('data-fill="empty"', ICON.empty, 'Empty', cell.fill === 'empty') + fill('shelves', ICON.shelves, 'Shelves')
    + fill('rail', ICON.rail, 'Hanging') + fill('drawers', ICON.drawers, 'Drawers')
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

const head = (name: string) => `<header class="skp-head"><b data-i18n-sense="board">${esc(name)}</b><button type="button" class="skp-x" data-close aria-label="Close">×</button></header>`;
/** A size to type. `short`: its name in a phone's bar, where the row has little room; it is read out in full. */
const field = (attrs: string, label: string, v: number | null, short = label) => v === null ? ''
  : `<label class="skp-field"><span class="sk-long">${label}</span><span class="sk-short" aria-hidden="true">${short}</span><input aria-label="${label}" type="number" inputmode="decimal" step="0.1" min="0" ${attrs} value="${v}"></label>`;
/** The clear space on one side of a thing. */
const gap = (attrs: string, side: string, v: number | null) => field(attrs, `Space ${side.toLowerCase()}`, v, side);
const buttons = (copy: boolean) => `<div class="skp-chips">${copy ? '<button type="button" data-copy>Duplicate</button>' : ''}<button type="button" class="skp-remove" data-remove>Remove</button></div>`;

/** A board picked: the clear gap on each side, typed to move it, Duplicate (for one inside the piece) and Remove. */
export function boardMenuMarkup(axis: 'v' | 'h', role: string | undefined, gaps: { before: number | null; after: number | null }): string {
  const [before, after] = axis === 'v' ? ['Left', 'Right'] : ['Below', 'Above'];
  const name = role === 'side' ? 'Side' : role === 'top' ? 'Top' : role === 'base' ? 'Base' : axis === 'v' ? 'Upright' : 'Shelf';
  return head(name) + `<div class="skp-fields">${gap('data-gap="before"', before!, gaps.before)}${gap('data-gap="after"', after!, gaps.after)}</div>` + buttons(role === 'inner');
}
/** A fitting picked: its height, and the clear space under and over it, each typed; Duplicate, Remove, and its space. */
export function fittingMenuMarkup(name: string, height: number, gaps: { below: number; above: number }): string {
  return head(name) + `<div class="skp-fields">${field('data-fit="height"', 'Height', height)}${gap('data-fit="below"', 'Below', gaps.below)}${gap('data-fit="above"', 'Above', gaps.above)}</div>`
    + buttons(true) + '<button type="button" class="skp-link" data-space>Doors and the whole space</button>';
}

/** What a click in the panel asks for, given the space as it is. */
export function spaceChoice(target: HTMLElement, cell: SketchCell | undefined): SpaceChoice | null {
  const at = <K extends string>(attr: string) => target.closest<HTMLElement>(`[${attr}]`)?.getAttribute(attr) as K | null | undefined;
  if (target.closest('[data-close]')) return { kind: 'close' };
  if (target.closest('[data-remove]')) return { kind: 'remove' };
  if (target.closest('[data-copy]')) return { kind: 'copy' };
  if (target.closest('[data-space]')) return { kind: 'space' };
  if (target.closest('[data-apart]')) return { kind: 'apart' };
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
