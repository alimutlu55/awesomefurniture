import type { SketchCell, SketchRect } from '../../domain/sketch/sketch';
import type { SketchDrawing, SketchGuide, SketchPanel } from '../../domain/sketch/sketch-panels';
import { boardOf, drawingBottom } from '../../domain/sketch/sketch-panels';
import type { Recognition } from '../../domain/sketch/sketch-recognize';
import { itemName } from '../../domain/sketch/sketch-fittings';
import { hasTrait } from '../../domain/wardrobe/fittings';
import { esc, measureNumber } from '../editor/editor-format.js';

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
  /** A board being drawn or an area being marked, its guides, and spaces with problems. */
  readonly preview?: { panel?: SketchPanel | undefined; area?: SketchRect | undefined; guides?: readonly SketchGuide[] | undefined; bad?: boolean | undefined } | undefined;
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
  const { px, view, seen } = s, t = boardOf(s.drawing), out: string[] = [];
  if (!s.thumb) {
    out.push(grid(view, px));
  }
  // The spaces: a hit area each, lit when picked or wrong.
  for (const c of seen.cells) {
    const bad = s.badCells?.has(c.path) || (c.parent !== undefined && s.badCells?.has(c.parent));
    const cls = 'skc-cell' + (s.picked?.cell === c.path ? ' is-picked' : '') + (bad ? ' is-bad' : '');
    out.push(rectSvg(c.rect, cls, ` data-cell="${c.path}"`));
    if (c.cell.front === 'open' || s.hideFronts) out.push(inside(c.cell, c.room, px, c.cell.front !== 'open', t));
  }
  // The plinth under the base, set back between the sides: a box drawn closed stays a box.
  const base = seen.box && s.drawing.panels.find(p => seen.roles.get(p.id) === 'base');
  if (seen.box && base && base.at - t / 2 - seen.box.y0 > .5) out.push(rectSvg({ x0: base.from, x1: base.to, y0: seen.box.y0, y1: base.at - t / 2 }, 'skc-plinth', ` stroke-width="${n(px)}"`));
  for (const p of s.drawing.panels) {
    const role = seen.roles.get(p.id), cls = 'skc-panel' + (role === 'loose' ? ' is-bad' : role === 'outside' ? ' is-outside' : '') + (s.picked?.panel === p.id ? ' is-picked' : '');
    out.push(rectSvg(panelRect(p, t), cls, ` data-panel="${p.id}" stroke-width="${n(px)}"`));
  }
  // A space's own drawer fronts stand in its room (under a rounded corner, below the curve); a door closes the whole bay.
  if (!s.hideFronts) {
    const closedLeaves = new Set<string>();
    for (const c of seen.cells) {
      if (c.cell.front === 'open') { out.push(fronts(c.cell, c.room, px)); continue; }
      const leafKey = c.parent ?? c.path;
      if (closedLeaves.has(leafKey)) continue;
      closedLeaves.add(leafKey);
      out.push(fronts(c.cell, c.leafRect ?? c.rect, px));
    }
  }
  if (!s.thumb) out.push(sizes(s));
  // A picked board's ends: handles to drag it longer or shorter.
  const pickedBoard = s.picked?.panel ? s.drawing.panels.find(p => p.id === s.picked!.panel) : undefined;
  if (pickedBoard) for (const v of [pickedBoard.from, pickedBoard.to]) {
    const [x, y] = pickedBoard.axis === 'v' ? [pickedBoard.at, v] : [v, pickedBoard.at];
    out.push(`<circle class="skc-handle" cx="${n(x)}" cy="${n(-y)}" r="${n(7 * px)}" stroke-width="${n(2 * px)}"/>`);
  }
  const pv = s.preview;
  if (pv?.guides) for (const g of pv.guides) {
    const d = g.axis === 'v' ? `M${n(g.v)} ${n(-g.from)}V${n(-g.to)}` : `M${n(g.from)} ${n(-g.v)}H${n(g.to)}`;
    out.push(`<path class="skc-guide" d="${d}" stroke-width="${n(px)}" stroke-dasharray="${n(5 * px)} ${n(4 * px)}"/>`);
  }
  if (pv?.panel) {
    const p = pv.panel, r = panelRect(p, t), along = p.to - p.from;
    out.push(rectSvg(r, 'skc-panel is-drawing' + (pv.bad ? ' is-bad' : ''), ` stroke-width="${n(px)}"`));
    out.push(p.axis === 'v'
      ? label(p.at + 10 * px, (p.from + p.to) / 2, len(along), px, 'start', true)
      : label((p.from + p.to) / 2, p.at + 8 * px, len(along), px, 'middle'));
    out.push(neighbourGap(s.drawing, p, px, t));
  }
  if (pv?.area) {
    const a = pv.area;
    out.push(rectSvg(a, 'skc-area', ` stroke-width="${n(1.5 * px)}" stroke-dasharray="${n(5 * px)} ${n(3 * px)}"`));
    out.push(label((a.x0 + a.x1) / 2, (a.y0 + a.y1) / 2 - 5 * px, `${len(a.x1 - a.x0)} × ${len(a.y1 - a.y0)}`, px, 'middle'));
  }
  return out.join('');
}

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

/** While a board is drawn: how far it stands from the board before it (an upright from the one on its left, a shelf above
 * the one below or the bottom of the sides). */
function neighbourGap(d: SketchDrawing, p: SketchPanel, px: number, t: number): string {
  const mid = (p.from + p.to) / 2, before = d.panels.filter(o => o.axis === p.axis && o.at < p.at - t && mid >= o.from - 1 && mid <= o.to + 1)
    .sort((a, b) => b.at - a.at)[0];
  const from = before ? before.at + t / 2 : p.axis === 'h' && d.panels.some(o => o.axis === 'v') ? drawingBottom(d) : null;
  if (from === null || p.at - t / 2 - from < .5) return '';
  return p.axis === 'v' ? dim('h', from, p.at - t / 2, mid, px, 'skc-dim is-live') : dim('v', from, p.at - t / 2, mid, px, 'skc-dim is-live');
}

/** What an open space holds (or, with the fronts hidden, a closed one): shelves, drawer boxes, a rail, or the fittings
 * it keeps, each where it is. */
function inside(cell: SketchCell, r: SketchRect, px: number, behind: boolean, t: number): string {
  const w = r.x1 - r.x0, h = r.y1 - r.y0, k = Math.max(1, cell.count ?? 1), cls = behind ? ' is-behind' : '';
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
  if (cell.fill === 'rail') {
    const y = r.y1 - Math.min(5, h * .06), cx = (r.x0 + r.x1) / 2, hw = Math.min(w * .3, 18);
    return `<path class="skc-rail${cls}" stroke-width="${n(2.5 * px)}" d="M${n(r.x0 + 1.5)} ${n(-y)}H${n(r.x1 - 1.5)}"/>`
      + `<path class="skc-hanger${cls}" stroke-width="${n(1.2 * px)}" d="M${n(cx)} ${n(-y)}v3l${n(hw)} 7h${n(-2 * hw)}l${n(hw)} -7"/>`;
  }
  return '';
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
  if (it.k === 'shelf') return rectSvg({ x0, x1, y0, y1: Math.min(y1, y0 + t) }, 'skc-shelf' + cls);
  if (hasTrait(it.k, 'fixedRail')) return inside({ fill: 'rail', front: 'open' }, { x0, x1, y0, y1 }, px, cls !== '', t);
  const box = rectSvg({ x0: x0 + .6, x1: x1 - .6, y0: y0 + .6, y1: y1 - .6 }, 'skc-box' + cls, ` stroke-width="${n(px)}" stroke-dasharray="${n(4 * px)} ${n(3 * px)}"`);
  const room = (y1 - y0) / px > 16 && (x1 - x0) / px > 50;
  return box + (room ? `<text class="skc-label is-fitting${cls}" x="${n((x0 + x1) / 2)}" y="${n(-(y0 + y1) / 2 + 4 * px)}" font-size="${n(10 * px)}" `
    + `text-anchor="middle">${esc(itemName(it))}</text>` : '');
}

/** A space's front: drawer fronts each with a pull, or door leaves with a pull by the free edge; glass and mirror tinted. */
function fronts(cell: SketchCell, r: SketchRect, px: number): string {
  const g = .5, out: string[] = [], tint = cell.glass ? ' is-' + cell.glass : '';
  if (cell.front === 'open' && cell.fill === 'drawers') {
    const k = Math.max(1, cell.count ?? 1), each = (r.y1 - r.y0) / k;
    for (let i = 0; i < k; i++) {
      const y0 = r.y0 + i * each + g, y1 = r.y0 + (i + 1) * each - g, pull = Math.min((r.x1 - r.x0) * .18, 10);
      out.push(rectSvg({ x0: r.x0 + g, x1: r.x1 - g, y0, y1 }, 'skc-front', ` stroke-width="${n(1.2 * px)}"`),
        `<path class="skc-pull" stroke-width="${n(2.2 * px)}" d="M${n((r.x0 + r.x1) / 2 - pull / 2)} ${n(-(y1 - Math.min(4, (y1 - y0) * .22)))}h${n(pull)}"/>`);
    }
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
