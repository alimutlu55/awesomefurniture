import type { Board } from '../drawings/cabinet-boards';
import type { P } from '../drawings/drawing';
import { CORNER_MAKING } from '../construction/corner-methods';
import { METHODS } from '../construction/methods';
import { param } from '../construction/parameters';
import { pieceMethods } from '../construction/piece-methods';
import type { EditorDesign } from '../wardrobe/editor-design';
import { wardrobeBackThickness } from '../wardrobe/carcass';
import { cornerCurve, cornerLength, cornerLine } from '../wardrobe/shape/corners';

/**
 * A formed corner as the workshop makes it (docs/handoffs/rounded-corners.md, D8): what each rounded method cuts, slots,
 * glues and presses, from the piece's own numbers. Centimetres unless named.
 *
 * - **Kerfed**: one blank of the carcass stock, as long as its outer face (the skin does not stretch), slots cut across
 *   its inner face, a backing sheet glued over them once it is bent.
 * - **Laminated**: layers of the client's flexible stock, each cut to its own length round the curve, glued over a former
 *   whose ribs are the inner line at 1:1, then trimmed to the depth.
 */

/** The piece's rounded corner method, where it has one: its key, label and what it makes. */
export function formedMethod(design: EditorDesign) {
  const key = pieceMethods(design)['corner'];
  if (!key || !METHODS.isMethod('corner', key)) return undefined;
  const method = METHODS.method('corner', key), making = method.parts ? CORNER_MAKING[method.parts] : undefined;
  return making ? { key, label: method.label, parts: method.parts!, making } : undefined;
}

/** How far into the board the line it is cut to length on lies: a kerfed board's skin is its outer face; a laminated or
 * solid one bends about its middle. */
export const neutralInset = (design: EditorDesign, thickness: number): number => formedMethod(design)?.parts === 'kerfed' ? 0 : thickness / 2;

export interface KerfSlot { /** From the blank's end on the side, along it. */ readonly at: number; readonly width: number; readonly depth: number; /** The turn it closes, radians. */ readonly closes: number }
export interface FormedProduction {
  readonly method: string;
  readonly label: string;
  /** The flat blank or blanks, each length (along the curve) × width (the depth) × thickness. */
  readonly blanks: readonly { readonly name: string; readonly length: number; readonly width: number; readonly thickness: number; readonly qty: number }[];
  readonly slots: readonly KerfSlot[];
  /** The curve a former or template is made to, at 1:1, in the piece's front plane. */
  readonly template: readonly P[];
  /** What keeps the data from being complete: empty when a workshop can make it from this. */
  readonly gaps: readonly string[];
}

/** The outer line's turn and length, walked from the side's end: the arc length at each point, the turn up to it. */
function walk(points: readonly { u: number; v: number }[]) {
  const out = [{ s: 0, turn: 0 }];
  for (let k = 1; k < points.length; k++) {
    const a = points[k - 1]!, b = points[k]!, prev = out[k - 1]!;
    const heading = (i: number) => Math.atan2(points[i]!.v - points[i - 1]!.v, points[i]!.u - points[i - 1]!.u);
    out.push({ s: prev.s + Math.hypot(b.u - a.u, b.v - a.v), turn: k > 1 ? prev.turn + Math.abs(heading(k) - heading(k - 1)) : 0 });
  }
  return out;
}

/**
 * The slots of a kerfed corner: a slot `width` wide cut `depth` deep closes through `width / depth` about the skin, so a
 * quarter turn takes (π/2) × depth / width of them, rounded to whole slots that share the quarter turn equally. Each
 * stands where the outer line has turned through the middle of its share: evenly on an arc, closest where a parabola
 * turns tightest. The rule the kerf spacing calculators use; the depth as 80–95% of the board is a rule of thumb.
 */
export function kerfSlots(corner: { r: number; curve: string }, thickness: number, widthMm: number, skinMm: number): KerfSlot[] {
  const width = widthMm / 10, depth = thickness - skinMm / 10, count = Math.max(1, Math.round(Math.PI / 2 * depth / width));
  const share = Math.PI / 2 / count, line = walk(cornerLine(corner, 0, 400)), total = line[line.length - 1]!.turn;
  // The sampled turn falls a hair short of π/2; it is stretched to it.
  const at = (turn: number) => {
    const k = Math.max(1, line.findIndex(p => p.turn * Math.PI / 2 / total >= turn)), a = line[k - 1]!, b = line[k]!;
    const ta = a.turn * Math.PI / 2 / total, tb = b.turn * Math.PI / 2 / total;
    return tb - ta < 1e-12 ? b.s : a.s + (b.s - a.s) * (turn - ta) / (tb - ta);
  };
  return Array.from({ length: count }, (_, i) => ({ at: at((i + .5) * share), width, depth, closes: share }));
}

/** What a formed board's method gives a workshop to make it, from the piece's own numbers. */
export function formedProduction(board: Board, design: EditorDesign): FormedProduction | undefined {
  const form = board.form, method = formedMethod(design);
  if (!form || !method) return undefined;
  const t = board.cut.thickness, depth = board.cut.width, corner = { r: form.r, curve: form.curve };
  const template = inner(board), gaps: string[] = [];
  const leastBend = param(design, method.making.leastBend as never) / 10;
  if (form.innerBend < leastBend - 1e-6) gaps.push(`its inner face turns at ${Math.round(form.innerBend * 10)} mm, tighter than the ${Math.round(leastBend * 10)} mm ${method.label.toLowerCase()} allows`);
  if (method.making.curves && !method.making.curves.includes(form.curve)) gaps.push(`${method.label} makes no ${cornerCurve(form.curve).label.toLowerCase()} corner`);
  if (method.parts === 'kerfed') {
    const slots = kerfSlots(corner, t, param(design, 'kerfWidth'), param(design, 'kerfSkin'));
    const backing = wardrobeBackThickness(design);
    return { method: method.key, label: method.label, slots, template, gaps,
      blanks: [{ name: 'Corner blank', length: cornerLength(corner), width: depth, thickness: t, qty: 1 },
        { name: 'Corner backing', length: cornerLength(corner, t), width: depth, thickness: backing, qty: 1 }] };
  }
  const layer = param(design, 'laminateLayer') / 10, count = Math.max(1, Math.round(t / layer));
  if (Math.abs(count * layer - t) > .05) gaps.push(`${count} layers of ${layer * 10} mm make ${Math.round(count * layer * 10)} mm, not the ${Math.round(t * 10)} mm board`);
  const blanks = Array.from({ length: count }, (_, i) => ({ name: `Corner layer ${i + 1}`, length: cornerLength(corner, (i + .5) * layer), width: depth + 1, thickness: layer, qty: 1 }));
  return { method: method.key, label: method.label, slots: [], template, gaps, blanks };
}

/** The formed board's inner face in the front plane, from its band (its outline: the outer line, then the inner reversed). */
function inner(board: Board): P[] {
  const band = board.outline ?? [], n = band.length / 2;
  return band.slice(n).reverse();
}
