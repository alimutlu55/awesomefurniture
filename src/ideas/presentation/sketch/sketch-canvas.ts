import type { SketchCell, SketchRect } from '../../../design/domain/sketch/sketch';
import type { SketchDrawing, SketchGuide, SketchPanel } from '../../domain/sketch/sketch-panels';
import { boardOf, drawingBottom } from '../../domain/sketch/sketch-panels';
import type { Recognition, RecognizedCell } from '../../domain/sketch/sketch-recognize';
import { itemName } from '../../../furniture/domain/sketch/sketch-fittings';
import { FILL_KIND } from '../../../furniture/domain/sketch/sketch-rules';
import { isRail, isShelf, railLine } from '../../domain/sketch/sketch-objects';
import type { SketchItem } from '../../../design/domain/sketch/sketch';
import { esc, measureNumber } from '../../../kit/presentation/editor-format.js';
import { isFrameBoard } from './sketch-desk';

/**
 * The sketch sheet's drawing, as a joiner draws an elevation: a grid, the boards as drawn, each space's
 * front (doors with their swing lines and pulls, drawer fronts), what stands inside open spaces, and the sizes. World centimetres, y up;
 * the SVG's own y is flipped. `px` is centimetres per screen pixel, so lines and text keep their size on screen.
 */
export interface SketchScene {
  readonly drawing: SketchDrawing;
  readonly seen: Recognition;
  readonly px: number;
  /** The visible area, for the grid. */
  readonly view: SketchRect;
  readonly picked?: { panel?: string | undefined; cell?: string | undefined } | undefined;
  /** The fitting (or the shelf a space spreads) picked, where it stands; a fitting has its edges to drag. */
  readonly thing?: { readonly rect: SketchRect; readonly edges: boolean } | undefined;
  /** A board being drawn or an area being marked, its guides, and spaces with problems. */
  readonly preview?: { panel?: SketchPanel | undefined; area?: SketchRect | undefined; guides?: readonly SketchGuide[] | undefined; bad?: boolean | undefined;
    /** Where the stroke being drawn would put its board. */
    faint?: boolean | undefined;
    /** A fitting held: where it would stand, with the clear height under and over it. */
    ghost?: { readonly item: SketchItem; readonly rect: SketchRect; readonly gaps?: { readonly below: number; readonly above: number } | undefined; readonly bad?: boolean | undefined } | undefined } | undefined;
  /** The boards its fittings are closed with when it is built (sketch-built.ts). */
  readonly built?: readonly SketchRect[] | undefined;
  readonly badCells?: ReadonlySet<string> | undefined;
  readonly hideFronts?: boolean | undefined;
  /** A small picture (the catalogue's cards): no grid or sizes. */
  readonly thumb?: boolean | undefined;
}

const n = (v: number) => Math.round(v * 100) / 100;
const len = (cm: number) => measureNumber(Math.round(cm * 10) / 10);
const rectSvg = (r: SketchRect, cls: string, extra = '') =>
  `<rect class="${cls}" x="${n(r.x0)}" y="${n(-r.y1)}" width="${n(Math.max(0, r.x1 - r.x0))}" height="${n(Math.max(0, r.y1 - r.y0))}"${extra}/>`;
const panelRect = (p: SketchPanel, t: number): SketchRect => p.axis === 'v'
  ? { x0: p.at - t / 2, x1: p.at + t / 2, y0: p.from, y1: p.to } : { x0: p.from, x1: p.to, y0: p.at - t / 2, y1: p.at + t / 2 };

export function sketchCanvasMarkup(s: SketchScene): string {
  const { px, seen } = s, t = boardOf(s.drawing), foot = footOf(s, t);
  return [
    s.thumb ? '' : grid(s.view, px),
    spaces(s, t),
    builtMarkup(s),
    plinth(foot, px),
    s.drawing.panels.map(p => boardMarkup(s, p, foot, t)).join(''),
    s.hideFronts ? '' : allFronts(seen, px),
    s.thumb ? '' : sizes(s),
    handles(s),
    s.thing && !s.preview?.ghost ? pickedThing(s.thing, px) : '',
    s.preview ? previewMarkup(s.drawing, s.preview, px, t) : '',
  ].join('');
}

/** The spaces: a hit area each, lit when picked or wrong, and what stands in it where it can be seen. */
function spaces({ seen, picked, badCells, hideFronts, px }: SketchScene, t: number): string {
  return seen.cells.map(c => {
    const bad = badCells?.has(c.path) || (c.parent !== undefined && badCells?.has(c.parent)), shut = c.cell.front !== 'open';
    const cls = 'skc-cell' + (picked?.cell === c.path ? ' is-picked' : '') + (bad ? ' is-bad' : '');
    return rectSvg(c.rect, cls, ` data-cell="${c.path}"`) + (!shut || hideFronts ? inside(c.cell, c.room, px, shut, t) : '');
  }).join('');
}

/** The boards nobody drew, each where the space it is in can be seen into. */
function builtMarkup({ built, seen, hideFronts }: SketchScene): string {
  return (built ?? []).map(b => {
    const x = (b.x0 + b.x1) / 2, y = (b.y0 + b.y1) / 2, space = seen.cells.find(c => x > c.rect.x0 && x < c.rect.x1 && y > c.rect.y0 && y < c.rect.y1);
    if (!space) return '';
    const shut = space.cell.front !== 'open';
    return !shut || hideFronts ? rectSvg(b, 'skc-shelf' + (shut ? ' is-behind' : '')) : '';
  }).join('');
}

/** How the piece stands. A section open to the floor has no base and no plinth, and the uprights beside it stand on the floor. */
interface Foot {
  readonly base?: SketchPanel | undefined;
  /** The sections open to the floor. */
  readonly gaps: readonly SketchRect[];
  /** The stretches of the base left between them. */
  readonly laid: readonly { readonly x0: number; readonly x1: number }[];
  /** The bottom of the piece, and the underside of its base over it. */
  readonly floor: number;
  readonly under: number;
}
function footOf({ drawing, seen }: SketchScene, t: number): Foot {
  const base = seen.box ? drawing.panels.find(p => seen.roles.get(p.id) === 'base') : undefined;
  const gaps = seen.cells.filter(c => c.cell.floor === 'open' && c.parent === undefined).map(c => c.rect), floor = seen.box?.y0 ?? 0;
  return { base, gaps, laid: base ? floored(base, gaps) : [], floor, under: base ? base.at - t / 2 : floor };
}

/** The stretches of the base left between the sections open to the floor. */
function floored(base: SketchPanel, gaps: readonly SketchRect[]): { x0: number; x1: number }[] {
  const out: { x0: number; x1: number }[] = [];
  let x = base.from;
  for (const g of [...gaps].sort((a, b) => a.x0 - b.x0)) { if (g.x0 - x > .2) out.push({ x0: x, x1: g.x0 }); x = g.x1; }
  if (base.to - x > .2) out.push({ x0: x, x1: base.to });
  return out;
}

/** The plinth under the base, set back between the sides: a box drawn closed stays a box. */
const plinth = ({ laid, floor, under }: Foot, px: number): string =>
  under - floor > .5 ? laid.map(run => rectSvg({ ...run, y0: floor, y1: under }, 'skc-plinth', ` stroke-width="${n(px)}"`)).join('') : '';

/** A board as drawn: the base in its stretches, any other whole, and one that is not part of the piece marked. */
function boardMarkup({ seen, picked, px }: SketchScene, p: SketchPanel, foot: Foot, t: number): string {
  const role = seen.roles.get(p.id), whole = panelRect(p, t);
  const cls = 'skc-panel' + (role === 'loose' ? ' is-bad' : role === 'outside' ? ' is-outside' : '') + (picked?.panel === p.id ? ' is-picked' : '');
  const rects = p === foot.base ? foot.laid.map(run => ({ ...whole, ...run })) : [role === 'inner' && besideGap(p, foot.gaps, t) ? { ...whole, y0: foot.floor } : whole];
  return rects.map(r => rectSvg(r, cls, ` data-panel="${p.id}" stroke-width="${n(px)}"`)).join('');
}
/** Whether an upright stands at the side of a section open to the floor. */
const besideGap = (p: SketchPanel, gaps: readonly SketchRect[], t: number) => p.axis === 'v'
  && gaps.some(g => Math.abs(p.from - g.y0) < .2 && (Math.abs(p.at + t / 2 - g.x0) < .2 || Math.abs(p.at - t / 2 - g.x1) < .2));

/** The fronts. A space's own drawer fronts stand in its room (under a rounded corner, below the curve); a door closes the
 * whole bay, and is drawn once. */
function allFronts({ cells }: Recognition, px: number): string {
  const out: string[] = [], closedLeaves = new Set<string>();
  for (const c of cells) {
    if (c.cell.front === 'open') { out.push(fronts(c.cell, c.room, px)); continue; }
    const leafKey = c.cell.shared ?? c.parent ?? c.path;
    if (closedLeaves.has(leafKey)) continue;
    closedLeaves.add(leafKey);
    out.push(fronts(c.cell, doorRect(c, cells), px));
  }
  return out.join('');
}
/** What a space's door closes. One door over several spaces is drawn as the one door it is. */
function doorRect(c: RecognizedCell, cells: readonly RecognizedCell[]): SketchRect {
  const over = c.cell.shared ? cells.filter(o => o.cell.shared === c.cell.shared).map(o => o.leafRect ?? o.rect) : [c.leafRect ?? c.rect];
  return { x0: Math.min(...over.map(r => r.x0)), x1: Math.max(...over.map(r => r.x1)), y0: Math.min(...over.map(r => r.y0)), y1: Math.max(...over.map(r => r.y1)) };
}

/** A picked board's ends: handles to drag it longer or shorter. */
function handles({ drawing, seen, picked, px }: SketchScene): string {
  const board = picked?.panel ? drawing.panels.find(p => p.id === picked.panel && !isFrameBoard(seen, p.id)) : undefined;
  if (!board) return '';
  return [board.from, board.to].map(v => {
    const [x, y] = board.axis === 'v' ? [board.at, v] : [v, board.at];
    return `<circle class="skc-handle" cx="${n(x)}" cy="${n(-y)}" r="${n(7 * px)}" stroke-width="${n(2 * px)}"/>`;
  }).join('');
}

type Preview = NonNullable<SketchScene['preview']>;
/** What is drawn over the piece while a hand draws, marks or holds something. */
function previewMarkup(drawing: SketchDrawing, preview: Preview, px: number, t: number): string {
  const { guides, panel, ghost: held, area } = preview;
  return (guides ?? []).map(g => guide(g, px)).join('') + (panel ? boardDrawn(drawing, panel, preview, px, t) : '') + (held ? ghost(held, px) : '') + (area ? areaMarked(area, px) : '');
}
/** The line a board caught, dashed. */
function guide(g: SketchGuide, px: number): string {
  const d = g.axis === 'v' ? `M${n(g.v)} ${n(-g.from)}V${n(-g.to)}` : `M${n(g.from)} ${n(-g.v)}H${n(g.to)}`;
  return `<path class="skc-guide" d="${d}" stroke-width="${n(px)}" stroke-dasharray="${n(5 * px)} ${n(4 * px)}"/>`;
}
/** A board being drawn or moved: its length, and how far it stands from its neighbours where it can be. */
function boardDrawn(drawing: SketchDrawing, p: SketchPanel, { bad, faint }: Preview, px: number, t: number): string {
  const along = p.to - p.from, cls = 'skc-panel is-drawing' + (bad ? ' is-bad' : '') + (faint ? ' is-faint' : '');
  const length = p.axis === 'v' ? label(p.at + 10 * px, p.from + along * .75, len(along), px, 'start', true) : label(p.from + along * .75, p.at + 8 * px, len(along), px, 'middle');
  return rectSvg(panelRect(p, t), cls, ` stroke-width="${n(px)}"`) + length + (bad ? '' : neighbourGaps(drawing, p, px, t));
}
/** An area being marked, with its size. */
const areaMarked = (a: SketchRect, px: number): string =>
  rectSvg(a, 'skc-area', ` stroke-width="${n(1.5 * px)}" stroke-dasharray="${n(5 * px)} ${n(3 * px)}"`)
  + label((a.x0 + a.x1) / 2, (a.y0 + a.y1) / 2 - 5 * px, `${len(a.x1 - a.x0)} × ${len(a.y1 - a.y0)}`, px, 'middle');

function grid(v: SketchRect, px: number): string {
  // Lines every 10 cm, stronger every 50 cm; fewer when zoomed far out.
  const step = px > 1.2 ? 50 : 10, major = step * 5, out: string[] = [];
  for (let x = Math.floor(v.x0 / step) * step; x <= v.x1; x += step) out.push(`<path class="${x % major ? 'skc-grid' : 'skc-grid is-major'}" d="M${x} ${n(-v.y1)}V${n(-v.y0)}"/>`);
  for (let y = Math.floor(v.y0 / step) * step; y <= v.y1; y += step) out.push(`<path class="${y % major ? 'skc-grid' : 'skc-grid is-major'}" d="M${n(v.x0)} ${-y}H${n(v.x1)}"/>`);
  return `<g stroke-width="${n(px)}">${out.join('')}</g>`;
}

function label(x: number, y: number, text: string, px: number, anchor: 'start' | 'middle' | 'end', upright = false): string {
  const t = upright ? ` transform="rotate(-90 ${n(x)} ${n(-y)})"` : '';
  return `<text class="skc-label" x="${n(x)}" y="${n(-y)}" font-size="${n(11 * px)}" text-anchor="${upright ? 'middle' : anchor}"${t}>${text}</text>`;
}

/** A dimension line from a to b along an axis at `at`, its size written by it. */
function dim(axis: 'h' | 'v', a: number, b: number, at: number, px: number, cls = 'skc-dim'): string {
  const tick = 3 * px, mid = (a + b) / 2;
  if (axis === 'h') return `<path class="${cls}" stroke-width="${n(px)}" d="M${n(a)} ${n(-at)}H${n(b)}M${n(a)} ${n(-at - tick)}v${n(2 * tick)}M${n(b)} ${n(-at - tick)}v${n(2 * tick)}"/>`
    + label(mid, at - 13 * px, len(b - a), px, 'middle');
  return `<path class="${cls}" stroke-width="${n(px)}" d="M${n(at)} ${n(-a)}V${n(-b)}M${n(at - tick)} ${n(-a)}h${n(2 * tick)}M${n(at - tick)} ${n(-b)}h${n(2 * tick)}"/>`
    + label(at - 8 * px, mid, len(b - a), px, 'middle', true);
}

/** The piece's sizes: its overall width and height, and the clear width of each bay. */
function sizes(s: SketchScene): string {
  const box = s.seen.box, px = s.px, out: string[] = [];
  if (!box) return '';
  out.push(dim('h', box.x0, box.x1, box.y0 - 34 * px, px), dim('v', box.y0, box.y1, box.x0 - 28 * px, px));
  const bays = s.seen.cells.length > 1 ? [...new Map(s.seen.cells.filter(c => c.rect.y0 <= (s.seen.cells[0]?.rect.y0 ?? 0) + .5)
    .map(c => [c.rect.x0, c.rect])).values()] : [];
  if (bays.length > 1) for (const r of bays) out.push(dim('h', r.x0, r.x1, box.y0 - 16 * px, px, 'skc-dim is-light'));
  return out.join('');
}

/** A fitting picked: lit, with a bar on its top and bottom edge to make it taller or lower. */
function pickedThing({ rect: r, edges }: NonNullable<SketchScene['thing']>, px: number): string {
  const mid = (r.x0 + r.x1) / 2, w = Math.min(34 * px, (r.x1 - r.x0) * .4), h = 6 * px;
  const bar = (y: number) => `<rect class="skc-edge" x="${n(mid - w / 2)}" y="${n(-y - h / 2)}" width="${n(w)}" height="${n(h)}" rx="${n(h / 2)}" stroke-width="${n(1.5 * px)}"/>`;
  return rectSvg(r, 'skc-picked', ` stroke-width="${n(2 * px)}"`) + (edges ? bar(r.y1) + bar(r.y0) : '');
}

/** A fitting held, drawn where it would stand: its height, and how far it is from what is under and over it. */
function ghost({ item, rect: r, gaps, bad }: NonNullable<Preview['ghost']>, px: number): string {
  const x = r.x0 + Math.min(22 * px, (r.x1 - r.x0) * .2), live = (a: number, b: number) => b - a > .5 ? dim('v', a, b, x, px, 'skc-dim is-live') : '';
  return rectSvg(r, 'skc-held' + (bad ? ' is-bad' : ''), ` stroke-width="${n(2 * px)}"`) + fittingMark(item, r, px, bad ? ' is-bad' : '', false)
    + (bad || !gaps ? '' : live(r.y0, r.y1) + live(r.y0 - gaps.below, r.y0) + live(r.y1, r.y1 + gaps.above));
}

/** While a board is drawn or moved: how far it stands from the board before it and after it (an upright from the ones on
 * its left and right, a shelf from the ones below and above, or the bottom of the sides). */
function neighbourGaps(d: SketchDrawing, p: SketchPanel, px: number, t: number): string {
  const mid = (p.from + p.to) / 2, before = d.panels.filter(o => o.axis === p.axis && o.at < p.at - t && mid >= o.from - 1 && mid <= o.to + 1)
    .sort((a, b) => b.at - a.at)[0];
  const after = d.panels.filter(o => o.axis === p.axis && o.at > p.at + t && mid >= o.from - 1 && mid <= o.to + 1).sort((a, b) => a.at - b.at)[0], axis = p.axis === 'v' ? 'h' : 'v';
  const over = after && after.at - p.at - t > .5 ? dim(axis, p.at + t / 2, after.at - t / 2, mid, px, 'skc-dim is-live') : '';
  const from = before ? before.at + t / 2 : p.axis === 'h' && d.panels.some(o => o.axis === 'v') ? drawingBottom(d) : null;
  return over + (from === null || p.at - t / 2 - from < .5 ? '' : dim(axis, from, p.at - t / 2, mid, px, 'skc-dim is-live'));
}

/** What an open space holds (or, with the fronts hidden, a closed one): shelves, drawer boxes, a rail, or the fittings
 * it keeps, each where it is. */
function inside(cell: SketchCell, r: SketchRect, px: number, behind: boolean, t: number): string {
  const h = r.y1 - r.y0, k = Math.max(1, cell.count ?? 1), cls = behind ? ' is-behind' : '';
  if (cell.fill === 'fittings') return (cell.boards ?? []).map(b => keptBoard(b, r, px, t)).join('') + (cell.items ?? []).map(it => kept(it, r, px, cls, t)).join('');
  if (cell.fill === 'shelves') {
    const gap = (h - k * t) / (k + 1);
    return Array.from({ length: k }, (_, i) => rectSvg({ ...r, y0: r.y0 + (i + 1) * gap + i * t, y1: r.y0 + (i + 1) * gap + (i + 1) * t }, 'skc-shelf' + cls)).join('');
  }
  if (cell.fill === 'drawers' && behind) {
    const each = h / k;
    return Array.from({ length: k }, (_, i) => rectSvg({ x0: r.x0 + 1, x1: r.x1 - 1, y0: r.y0 + i * each + .6, y1: r.y0 + (i + 1) * each - .6 }, 'skc-box' + cls,
      ` stroke-width="${n(px)}" stroke-dasharray="${n(4 * px)} ${n(3 * px)}"`)).join('');
  }
  return cell.fill === 'rail' ? rail(r, px, cls) : '';
}

/** A rail as a rod with a hanger on it. */
function rail(r: SketchRect, px: number, cls: string): string {
  const y = railLine(r), cx = (r.x0 + r.x1) / 2, hw = Math.min((r.x1 - r.x0) * .3, 18);
  return `<path class="skc-rail${cls}" stroke-width="${n(2.5 * px)}" d="M${n(r.x0 + 1.5)} ${n(-y)}H${n(r.x1 - 1.5)}"/>`
    + `<path class="skc-hanger${cls}" stroke-width="${n(1.2 * px)}" d="M${n(cx)} ${n(-y)}v3l${n(hw)} 7h${n(-2 * hw)}l${n(hw)} -7"/>`;
}

/** One drawer front with its pull. */
function drawerFront(r: SketchRect, px: number, cls = ''): string {
  const g = .5, y0 = r.y0 + g, y1 = r.y1 - g, pull = Math.min((r.x1 - r.x0) * .18, 10);
  return rectSvg({ x0: r.x0 + g, x1: r.x1 - g, y0, y1 }, 'skc-front' + cls, ` stroke-width="${n(1.2 * px)}"`)
    + `<path class="skc-pull" stroke-width="${n(2.2 * px)}" d="M${n((r.x0 + r.x1) / 2 - pull / 2)} ${n(-(y1 - Math.min(4, (y1 - y0) * .22)))}h${n(pull)}"/>`;
}

/** A board kept in a space as the editor has it, drawn like any board. */
function keptBoard(b: NonNullable<SketchCell['boards']>[number], r: SketchRect, px: number, t: number): string {
  const box = b.orientation === 'horizontal'
    ? { x0: r.x0 + (b.x0 ?? 0), x1: r.x0 + (b.x1 ?? r.x1 - r.x0), y0: r.y0 + (b.y ?? 0) - t / 2, y1: r.y0 + (b.y ?? 0) + t / 2 }
    : { x0: r.x0 + (b.x ?? 0) - t / 2, x1: r.x0 + (b.x ?? 0) + t / 2, y0: r.y0 + (b.y0 ?? 0), y1: r.y0 + (b.want ?? b.y1 ?? r.y1 - r.y0) };
  return rectSvg(box, 'skc-panel is-kept', ` stroke-width="${n(px)}"`);
}

/** One kept fitting: a shelf as its board, a rail as a rod with a hanger, anything else as its outline with its name. */
function kept(it: NonNullable<SketchCell['items']>[number], r: SketchRect, px: number, cls: string, t: number): string {
  const x0 = r.x0 + (it.x ?? 0), x1 = it.w === undefined ? r.x1 : Math.min(r.x1, x0 + it.w), y0 = r.y0 + it.y, y1 = Math.min(r.y1, y0 + it.h);
  if (isShelf({ k: it.k, w: undefined })) return rectSvg({ x0, x1, y0, y1: Math.min(y1, y0 + t) }, 'skc-shelf' + cls);
  return fittingMark(it, { x0, x1, y0, y1 }, px, cls, cls !== '');
}
/** A fitting where it stands: a rail, a drawer with its front (behind a door, its box), anything else its outline and name. */
function fittingMark(it: Pick<SketchItem, 'k'>, { x0, x1, y0, y1 }: SketchRect, px: number, cls: string, behind: boolean): string {
  if (isRail(it)) return rail({ x0, x1, y0, y1 }, px, cls);
  if (it.k === FILL_KIND.drawers && !behind) return drawerFront({ x0, x1, y0, y1 }, px, cls);
  const box = rectSvg({ x0: x0 + .6, x1: x1 - .6, y0: y0 + .6, y1: y1 - .6 }, 'skc-box' + cls, ` stroke-width="${n(px)}" stroke-dasharray="${n(4 * px)} ${n(3 * px)}"`);
  return box + nameIn(itemName(it), { x0, x1, y0, y1 }, px, cls);
}

/** A fitting's name in its outline: on one line, on two where the space is narrow, left out where neither fits. */
function nameIn(name: string, { x0, x1, y0, y1 }: SketchRect, px: number, cls: string): string {
  const words = name.split(' '), w = (x1 - x0) / px - 6, h = (y1 - y0) / px, fits = (lines: string[]) => h > 4 + 12 * lines.length && lines.every(l => l.length * 5.7 <= w);
  const lines = [[name], [words.slice(0, -1).join(' '), words.at(-1)!]].find(fits);
  if (!lines) return '';
  const x = n((x0 + x1) / 2), top = -(y0 + y1) / 2 + (4 - 6 * (lines.length - 1)) * px;
  return `<text class="skc-label is-fitting${cls}" font-size="${n(10 * px)}" text-anchor="middle">${lines.map((l, i) => `<tspan x="${x}" y="${n(top + 12 * i * px)}">${esc(l)}</tspan>`).join('')}</text>`;
}

/** A space's front: drawer fronts each with a pull, or door leaves with a pull by the free edge; glass and mirror tinted. */
function fronts(cell: SketchCell, r: SketchRect, px: number): string {
  const g = .5, out: string[] = [], tint = cell.glass ? ' is-' + cell.glass : '';
  if (cell.front === 'open' && cell.fill === 'drawers') {
    const k = Math.max(1, cell.count ?? 1), each = (r.y1 - r.y0) / k;
    for (let i = 0; i < k; i++) out.push(drawerFront({ ...r, y0: r.y0 + i * each, y1: r.y0 + (i + 1) * each }, px));
    return out.join('');
  }
  if (cell.front === 'open') return '';
  const leaves = cell.front === 'pair' ? 2 : 1, w = (r.x1 - r.x0) / leaves;
  for (let i = 0; i < leaves; i++) {
    const x0 = r.x0 + i * w + g, x1 = r.x0 + (i + 1) * w - g, hinge = leaves === 2 ? (i === 0 ? 'left' : 'right') : cell.hinge ?? 'left';
    const free = hinge === 'left' ? x1 - Math.min(3, w * .08) : x0 + Math.min(3, w * .08), ph = Math.min((r.y1 - r.y0) * .14, 14), my = (r.y0 + r.y1) / 2;
    // A joiner's elevation: the swing lines run from the free edge's corners to the middle of the hinge side.
    const hx = hinge === 'left' ? x0 : x1, fx = hinge === 'left' ? x1 : x0;
    out.push(rectSvg({ x0, x1, y0: r.y0 + g, y1: r.y1 - g }, 'skc-front' + tint, ` stroke-width="${n(1.2 * px)}"`),
      `<path class="skc-swing" stroke-width="${n(px)}" stroke-dasharray="${n(6 * px)} ${n(4 * px)}" d="M${n(fx)} ${n(-(r.y1 - g))}L${n(hx)} ${n(-my)}L${n(fx)} ${n(-(r.y0 + g))}"/>`,
      `<path class="skc-pull" stroke-width="${n(2.2 * px)}" d="M${n(free)} ${n(-(my + ph / 2))}v${n(ph)}"/>`);
  }
  return out.join('');
}
