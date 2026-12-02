import { PANEL } from '../../domain/wardrobe/catalog.js';
import { DOOR_LIMITS } from '../../domain/wardrobe/door-layout';
import { SKETCH_BOARD, layoutSketch, sketchInterior, type Sketch, type SketchPath, type SketchRect } from '../../domain/sketch/sketch';
import type { SketchProblem } from '../../domain/sketch/sketch-rules';
import { measureNumber, unitSuffix } from '../editor/editor-format.js';

/**
 * The sketch as an SVG elevation, face on: the carcass and its plinth, the boards drawn, what each space holds, its
 * doors as a joiner draws them (the lines meet at the hinge side), and each space's clear size. Centimetres, y up:
 * the drawing's own y is flipped (`-y`). Pure markup: the sheet (sketch-sheet.ts) owns the gestures.
 */
export interface SketchView {
  readonly sketch: Sketch;
  readonly problems: readonly SketchProblem[];
  readonly picked: SketchPath | null;
  readonly pickedBoard: SketchPath | null;
  /** The stroke being drawn, in interior centimetres. */
  readonly stroke: readonly { x: number; y: number }[];
  /** Where a board would go: its axis, centre line and the space it crosses. */
  readonly guide: { axis: 'v' | 'h'; at: number; rect: SketchRect } | null;
  /** Centimetres per screen pixel, for line widths and text that keep their size on screen. */
  readonly px: number;
}

/** The drawing's frame around the carcass: room below and left for the overall sizes. */
export function sketchBox(s: Sketch) {
  const margin = Math.max(s.w, s.h) * .09 + 8;
  return { x: -margin, y: -s.h - margin * .5, w: s.w + margin * 1.5, h: s.h + margin * 1.6 };
}

const num = (v: number) => Math.round(v * 100) / 100;
const fmt = (cm: number) => measureNumber(Math.round(cm * 10) / 10) + unitSuffix();

export function sketchMarkup(v: SketchView): string {
  const { sketch: s, px } = v, { floor } = sketchInterior(s), ox = PANEL, oy = floor + PANEL;
  const X = (x: number) => num(ox + x), Y = (y: number) => num(-(oy + y));
  const rect = (r: SketchRect, cls: string, extra = '') =>
    `<rect class="${cls}" x="${X(r.x0)}" y="${Y(r.y1)}" width="${num(r.x1 - r.x0)}" height="${num(r.y1 - r.y0)}"${extra}/>`;
  const { cells, boards } = layoutSketch(s), bad = new Set(v.problems.map(p => p.path));
  const out: string[] = [];
  // The carcass: sides, top, base board on its plinth.
  out.push(`<g class="sk-carcass"><rect x="0" y="${-s.h}" width="${s.w}" height="${s.h - floor}"/>`
    + `<rect class="sk-plinth" x="${PANEL}" y="${-floor}" width="${num(s.w - 2 * PANEL)}" height="${floor}"/></g>`);
  for (const c of cells) {
    const cls = 'sk-cell' + (v.picked === c.path ? ' is-picked' : '') + (bad.has(c.path) ? ' is-bad' : '');
    out.push(rect(c.rect, cls, ` data-sketch-cell="${c.path}"`));
    out.push(contents(c.cell, c.rect, X, Y, px));
  }
  for (const b of boards) {
    const t = SKETCH_BOARD / 2, r = b.split.axis === 'v'
      ? { ...b.rect, x0: b.split.at - t, x1: b.split.at + t } : { ...b.rect, y0: b.split.at - t, y1: b.split.at + t };
    out.push(rect(r, 'sk-board' + (v.pickedBoard === b.path ? ' is-picked' : ''), ` data-sketch-board="${b.path}"`));
  }
  for (const c of cells) out.push(front(c.cell, c.rect, X, Y, px));
  // Each space's clear size, where it has room to be read.
  const font = 11 * px;
  for (const c of cells) {
    const w = c.rect.x1 - c.rect.x0, h = c.rect.y1 - c.rect.y0;
    if (w / px < 54 || h / px < 26) continue;
    out.push(`<text class="sk-size" x="${X((c.rect.x0 + c.rect.x1) / 2)}" y="${num(Y(c.rect.y0) - 4 * px)}" font-size="${num(font)}" text-anchor="middle">${fmt(w)} × ${fmt(h)}</text>`);
  }
  // Overall sizes: the width below, the height to the left.
  const gap = 14 * px, big = 13 * px;
  out.push(`<g class="sk-dim"><path d="M0 ${num(gap)}H${s.w}M0 ${num(gap - 4 * px)}v${num(8 * px)}M${s.w} ${num(gap - 4 * px)}v${num(8 * px)}"/>`
    + `<text x="${num(s.w / 2)}" y="${num(gap + big + 2 * px)}" font-size="${num(big)}" text-anchor="middle">${fmt(s.w)}</text>`
    + `<path d="M${num(-gap)} 0V${-s.h}M${num(-gap - 4 * px)} 0h${num(8 * px)}M${num(-gap - 4 * px)} ${-s.h}h${num(8 * px)}"/>`
    + `<text x="${num(-gap - 5 * px)}" y="${num(-s.h / 2)}" font-size="${num(big)}" text-anchor="middle" transform="rotate(-90 ${num(-gap - 5 * px)} ${num(-s.h / 2)})">${fmt(s.h)}</text></g>`);
  if (v.guide) {
    const g = v.guide, d = g.axis === 'v' ? `M${X(g.at)} ${Y(g.rect.y0)}V${Y(g.rect.y1)}` : `M${X(g.rect.x0)} ${Y(g.at)}H${X(g.rect.x1)}`;
    out.push(`<path class="sk-guide" d="${d}" stroke-width="${num(2 * px)}" stroke-dasharray="${num(6 * px)} ${num(4 * px)}"/>`);
  }
  if (v.stroke.length > 1) {
    out.push(`<polyline class="sk-stroke" stroke-width="${num(3 * px)}" points="${v.stroke.map(p => `${X(p.x)},${Y(p.y)}`).join(' ')}"/>`);
  }
  return out.join('');
}

type Axis = (v: number) => number;

/** What a space holds, drawn inside it. */
function contents(cell: Sketch['root'] & { fill: string; count?: number | undefined }, r: SketchRect, X: Axis, Y: Axis, px: number): string {
  const w = r.x1 - r.x0, h = r.y1 - r.y0, n = Math.max(1, cell.count ?? 1);
  if (cell.fill === 'shelves') {
    const gap = (h - n * SKETCH_BOARD) / (n + 1);
    return Array.from({ length: n }, (_, k) => {
      const y = r.y0 + (k + 1) * gap + k * SKETCH_BOARD;
      return `<rect class="sk-shelf" x="${X(r.x0)}" y="${Y(y + SKETCH_BOARD)}" width="${num(w)}" height="${SKETCH_BOARD}"/>`;
    }).join('');
  }
  if (cell.fill === 'drawers') {
    const each = h / n, inset = Math.min(1.2, w * .03);
    return Array.from({ length: n }, (_, k) => {
      const y0 = r.y0 + k * each, mid = Y(y0 + each / 2), pull = Math.min(w * .3, 16);
      return `<rect class="sk-drawer" x="${num(X(r.x0) + inset)}" y="${num(Y(y0 + each) + inset)}" width="${num(w - 2 * inset)}" height="${num(each - 2 * inset)}" rx="${num(2 * px)}"/>`
        + `<path class="sk-pull" stroke-width="${num(2.5 * px)}" d="M${num(X(r.x0 + w / 2 - pull / 2))} ${mid}h${num(pull)}"/>`;
    }).join('');
  }
  if (cell.fill === 'rail') {
    const y = r.y1 - Math.min(6, h * .08), cx = (r.x0 + r.x1) / 2, hang = Math.min(h * .55, 90), hw = Math.min(w * .32, 22);
    return `<path class="sk-rail" stroke-width="${num(3 * px)}" d="M${X(r.x0 + 2)} ${Y(y)}H${X(r.x1 - 2)}"/>`
      + `<path class="sk-hanger" stroke-width="${num(1.6 * px)}" d="M${X(cx)} ${Y(y)}v${num(4)}l${num(hw)} ${num(9)}h${num(-2 * hw)}l${num(hw)} ${num(-9)}M${X(cx - hw * .8)} ${num(Y(y) + 13)}`
      + `l${num(-3)} ${num(hang)}h${num(2 * hw * .8 + 6)}l${num(-3)} ${num(-hang)}"/>`;
  }
  return '';
}

/** A space's doors: the leaves over it, the lines of each meeting at its hinge side. */
function front(cell: Sketch['root'] & { front: string; hinge?: string | undefined }, r: SketchRect, X: Axis, Y: Axis, px: number): string {
  if (cell.front === 'open') return '';
  const leaves = cell.front === 'pair' ? 2 : 1, w = (r.x1 - r.x0) / leaves, out: string[] = [];
  for (let k = 0; k < leaves; k++) {
    const x0 = r.x0 + k * w, x1 = x0 + w, hinge = leaves === 2 ? (k === 0 ? 'left' : 'right') : cell.hinge ?? 'left';
    const tooWide = w > DOOR_LIMITS.width;
    const [hx, fx] = hinge === 'left' ? [x0, x1] : [x1, x0], my = (r.y0 + r.y1) / 2;
    out.push(`<rect class="sk-leaf${tooWide ? ' is-bad' : ''}" x="${num(X(x0) + .4)}" y="${num(Y(r.y1) + .4)}" width="${num(w - .8)}" height="${num(r.y1 - r.y0 - .8)}"/>`
      + `<path class="sk-swing" stroke-width="${num(1.2 * px)}" d="M${X(fx)} ${Y(r.y1)}L${X(hx)} ${Y(my)}L${X(fx)} ${Y(r.y0)}"/>`);
  }
  return out.join('');
}
