import { flatFrame, flatHoles, flatOutline, type FlatHole } from '../../domain/make/make-assembly';
import { bandedEdges, cutWithBand, type MakePart, type MakePiece } from '../../domain/make/make-parts';
import { bandingFromCode, type EdgeBandMap } from '../../domain/factory/part-edges';
import type { LengthText } from './make-marks';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';

/** A part's face as it lies flat, in centimetres: length across, width up. A back or front cut to a slope keeps its
 * outline (seen from the front); every other board is its cutting rectangle. */
function faceOutline(part: MakePart): { x: number; y: number }[] {
  return flatOutline(part.boards[0]!);
}
const n2 = (v: number) => v.toFixed(2);
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** A part's banded edges as its flat drawing shows them: one drawn turned over (`partDrilling`) has its two ends changed
 * about with its holes. */
export function drawnBanding(part: MakePart, drilling: SheetDrilling): EdgeBandMap {
  const banding = part.banding ?? bandingFromCode(part.edges), { u0, u1, ...long } = banding;
  return drilling.turned ? { ...long, ...(u1 ? { u0: u1 } : {}), ...(u0 ? { u1: u0 } : {}) } : banding;
}
/** The banded edges of a flat part from its physical `banding` map (u0/u1 along grain ends, v0/v1 across-grain edges):
 *  never sorted by geometric span, so a narrow shelf bands its front edge (`v1`, y = W) rather than its deeper side. */
function bandedSides(part: MakePart, pts: readonly { x: number; y: number }[], drilling = NONE) {
  const banding = drawnBanding(part, drilling);
  const L = Math.max(...pts.map(p => p.x)), Wd = Math.max(...pts.map(p => p.y)), tol = .05;
  const sides = pts.map((p, k) => [p, pts[(k + 1) % pts.length]!] as const);
  const onY = (s: typeof sides[number], y: number) => Math.abs(s[0].y - y) < tol && Math.abs(s[1].y - y) < tol;
  const onX = (s: typeof sides[number], x: number) => Math.abs(s[0].x - x) < tol && Math.abs(s[1].x - x) < tol;
  return sides.filter(s =>
    (banding.v1 && onY(s, Wd)) || (banding.v0 && onY(s, 0)) || (banding.u0 && onX(s, 0)) || (banding.u1 && onX(s, L)));
}

interface Band { readonly u0: number; readonly u1: number; readonly v0: number; readonly v1: number }
/** What is drilled, grooved and slotted in a part, as it lies flat on the sheet: holes in millimetres from its corner (the face
 * with the most blind holes turned up), grooves and the slots cut in from an edge as bands in centimetres, and whether it is
 * drawn turned over for them. */
export interface SheetDrilling { readonly holes: readonly FlatHole[]; readonly grooves: readonly Band[]; readonly slots: readonly Band[]; readonly turned: boolean }
/** The slots in a board's edge on its flat face: part of its outline already (`flatOutline`), measured here. */
function edgeSlots(b: MakePart['boards'][number]): Band[] {
  const { along, across } = flatFrame(b), from = [b.x0, b.y0, b.z0];
  return (b.machining ?? []).filter(m => m.kind === 'slot').map(m => {
    const xs = m.outline.map(p => p.x), ys = m.outline.map(p => p.y), lo = [Math.min(...xs), Math.min(...ys), m.z0], hi = [Math.max(...xs), Math.max(...ys), m.z1];
    return { u0: lo[along]! - from[along]!, u1: hi[along]! - from[along]!, v0: lo[across]! - from[across]!, v1: hi[across]! - from[across]! };
  });
}
export function partDrilling(piece: MakePiece, part: MakePart): SheetDrilling {
  const b = part.boards[0]!, i = part.ids[0]!;
  const flat = flatHoles(b, piece.holes.filter(h => h.board === i)), L = b.cut.length * 10;
  const blind = (face: string) => flat.filter(h => h.face === face && h.depth > 0).length;
  // Turned over end for end, so the long front edge stays at the bottom of the drawing.
  const over = !b.outline && blind('-') > blind('+'), swap = { '+': '-', '-': '+', u0: 'u1', u1: 'u0', v0: 'v0', v1: 'v1' } as const;
  const holes = over ? flat.map(h => ({ ...h, u: Number((L-h.u).toPrecision(12)), face: swap[h.face] })) : flat;
  const { along, across } = flatFrame(b), lo = [b.x0, b.y0, b.z0], len = b.cut.length;
  const grooves = piece.grooves.filter(g => g.board === i).map(g => {
    const u0 = g.lo[along] - lo[along]!, u1 = g.hi[along] - lo[along]!;
    return { u0: over ? len - u1 : u0, u1: over ? len - u0 : u1, v0: g.lo[across] - lo[across]!, v1: g.hi[across] - lo[across]! };
  });
  return { holes, grooves, slots: edgeSlots(b), turned: over };
}
const NONE: SheetDrilling = { holes: [], grooves: [], slots: [], turned: false };

/** One part's sheet in Make, under the studio's items. */
export function createMakeSheet({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createMakeSheet');

  /** A part lying flat, drawn to scale: its face with banded edges and grain, its two edges seen end on, its overall
   * sizes, and a title strip with what to cut. `bandMm` is the edge banding taken off the cut size. */
  function partSheetSvg(part: MakePart, length: LengthText, material: string, bandMm: number | 'catalog', compact = false, drilling = NONE) {
    const pts = faceOutline(part), L = Math.max(...pts.map(p => p.x)), Wd = Math.max(...pts.map(p => p.y)), T = part.cut.thickness;
    // Compact (in a panel): a narrower sheet, so its figures read at the panel's width.
    // Holes are measured from the corner along the top and down the left: room for those figures.
    const drilled = drilling.slots.length > 0 || drilling.holes.some(h => h.face === '+' || h.face === '-'), VW = compact ? 400 : 680, VH = compact ? 230 : 360;
    const x0 = compact ? (drilled ? 48 : 24) : (drilled ? 90 : 70), base = compact ? (drilled ? 160 : 150) : 230;
    const s = Math.min((compact ? (drilled ? 266 : 290) : 460) / L, (compact ? (drilled ? 110 : 115) : 160) / Wd);
    const X = (x: number) => x0 + x * s, Y = (y: number) => base - y * s, w = L * s, h = Wd * s, te = Math.max(T * s, 6);
    const ln = (a: number, b: number, c: number, d: number, cls = 'mk-ps-dim') => `<line class="${cls}" x1="${n2(a)}" y1="${n2(b)}" x2="${n2(c)}" y2="${n2(d)}"/>`;
    const tx = (x: number, y: number, t: string, cls = 'mk-ps-tx', rot = 0) =>
      `<text class="${cls}" x="${n2(x)}" y="${n2(y)}" text-anchor="middle"${rot ? ` transform="rotate(${rot} ${n2(x)} ${n2(y)})"` : ''}>${t}</text>`;
    let g = `<svg class="mk-ps${compact ? ' compact' : ''}" viewBox="0 0 ${VW} ${VH}" role="img" translate="no" aria-label="${esc(part.name)}, ${length(part.cut.length)} by ${length(part.cut.width)} by ${length(T)}">`;
    g += `<polygon class="mk-ps-face" points="${pts.map(p => n2(X(p.x)) + ',' + n2(Y(p.y))).join(' ')}"/>`;
    for (const [a, b] of bandedSides(part, pts, drilling)) g += ln(X(a.x), Y(a.y), X(b.x), Y(b.y), 'mk-ps-band');
    // Slots reach half way in from one edge: the grain, and the slots' size, stand in the half they leave whole.
    const slot = drilling.slots[0], gy = Y(slot ? (slot.v0 > 0 ? slot.v0 : Wd + slot.v1) / 2 : Wd / 2), gx = X(L / 2);
    if (slot && !compact) g += `<text class="mk-ps-ord" x="${n2(x0 + 5)}" y="${n2(gy + 3)}">${drillingSummary(drilling).filter(h => h.edge).map(h => `${holeSize(h)} ×${h.qty}`).join(' ')}</text>`;
    g += `<path class="mk-ps-grain" d="M${n2(gx - 34)} ${n2(gy)}h68m-8 -3.5l8 3.5-8 3.5"/>`;
    // The front edge seen end on, under the face, and beside it the end it is next to: how thick, and whether banded.
    const ey = base + 14, ex = X(L) + 14, longBand = bandedEdges(part.edges).long > 0, shortBand = !!drawnBanding(part, drilling).u1;
    g += `<rect class="mk-ps-edge${longBand ? ' banded' : ''}" x="${n2(x0)}" y="${n2(ey)}" width="${n2(w)}" height="${n2(te)}"/>`;
    g += `<rect class="mk-ps-edge${shortBand ? ' banded' : ''}" x="${n2(ex)}" y="${n2(Y(Wd))}" width="${n2(te)}" height="${n2(h)}"/>`;
    // Over the edges: a hole in one is a tick on it.
    g += drillingSvg(drilling, X, Y, s, L, Wd, te, base, compact);
    g += ln(X(L) + 4, ey, X(L) + 11, ey) + ln(X(L) + 4, ey + te, X(L) + 11, ey + te) + tx(X(L) + 22, ey + te / 2 + 4, length(T));
    // Overall sizes: length under everything, width beside everything; a slope's two heights at its ends.
    const dy = ey + te + 22, dx = ex + te + 18;
    g += ln(x0, ey + te + 4, x0, dy + 4, 'mk-ps-ext') + ln(X(L), ey + te + 4, X(L), dy + 4, 'mk-ps-ext') + ln(x0, dy, X(L), dy)
      + ln(x0 - 3, dy + 3, x0 + 3, dy - 3) + ln(X(L) - 3, dy + 3, X(L) + 3, dy - 3) + tx(x0 + w / 2, dy - 5, length(L), 'mk-ps-tx big');
    g += ln(ex + te + 4, Y(Wd), dx + 4, Y(Wd), 'mk-ps-ext') + ln(ex + te + 4, Y(0), dx + 4, Y(0), 'mk-ps-ext') + ln(dx, Y(Wd), dx, Y(0))
      + ln(dx - 3, Y(Wd) + 3, dx + 3, Y(Wd) - 3) + ln(dx - 3, Y(0) + 3, dx + 3, Y(0) - 3) + tx(dx + 12, Y(Wd / 2), length(Wd), 'mk-ps-tx big', 90);
    if (pts.length !== 4 || pts.some(p => p.x > 0 && p.x < L)) {
      const at = (x: number) => Math.max(...pts.filter(p => Math.abs(p.x - x) < .01).map(p => p.y), 0);
      for (const x of [0, L]) if (at(x) > 0 && Math.abs(at(x) - Wd) > .05) g += tx(X(x) + (x ? -14 : 14), Y(at(x) / 2), length(at(x)), 'mk-ps-tx', -90);
    }
    if (!compact) {
      const cut = cutWithBand(studioCtx, part, bandMm), ty = VH - 34;
      const cells: [string, number][] = [[String(part.n), 30], [esc(part.name), 130], ['×' + part.boards.length, 44],
        [`${length(part.cut.length)} × ${length(part.cut.width)} × ${length(T)}`, 160], [esc(material), 120], [part.edges, 50],
        [`✂ ${length(cut.length)} × ${length(cut.width)}`, 122]];
      let cx = 12;
      g += `<rect class="mk-ps-title" x="12" y="${ty}" width="${VW - 24}" height="24"/>`;
      cells.forEach(([t, wd], i) => { if (i) g += ln(cx, ty, cx, ty + 24, 'mk-ps-rule'); g += tx(cx + wd / 2, ty + 16, t, i ? 'mk-ps-cell' : 'mk-ps-cell b'); cx += wd; });
    }
    return g + '</svg>';
  }
  return { partSheetSvg };
}

/**
 * Holes and grooves on a flat part: on the face turned up, a ring (a dot in it for a blind hole, filled for one right
 * through); on the face under it, a dashed ring; in an edge, a tick on that edge seen end on. Over the face, every
 * distinct hole position measured from the corner along the top and down the side (ordinates, millimetres).
 */
function drillingSvg(d: SheetDrilling, X: (x: number) => number, Y: (y: number) => number, s: number, L: number, Wd: number, te: number, base: number, compact: boolean) {
  let g = '';
  for (const gr of d.grooves) g += `<rect class="mk-ps-groove" x="${n2(X(gr.u0))}" y="${n2(Y(gr.v1))}" width="${n2((gr.u1 - gr.u0) * s)}" height="${n2(Math.max(1.5, (gr.v1 - gr.v0) * s))}"/>`;
  const us = new Set<number>(), vs = new Set<number>();
  for (const h of d.holes) {
    const r = Math.max(1.6, h.d / 20 * s), x = X(h.u / 10), y = Y(h.v / 10);
    if ((h.face === '+' || h.face === '-') && h.slot && h.slot.dir !== 't') {
      // A joint's slot: its mouth, rounded at its ends.
      const run = h.slot.length / 20 * s, w = h.slot.dir === 'u' ? run : r, hgt = h.slot.dir === 'v' ? run : r;
      g += `<rect class="mk-ps-hole${h.face === '-' ? ' under' : ''}" x="${n2(x - w)}" y="${n2(y - hgt)}" width="${n2(2 * w)}" height="${n2(2 * hgt)}" rx="${n2(r)}"/>`;
      us.add(h.u); vs.add(h.v);
    } else if (h.face === '+' || h.face === '-') {
      const cls = h.face === '-' ? 'mk-ps-hole under' : h.depth === 0 ? 'mk-ps-hole through' : 'mk-ps-hole';
      g += `<circle class="${cls}" cx="${n2(x)}" cy="${n2(y)}" r="${n2(r)}"/>`;
      if (h.face === '+' && h.depth > 0 && r > 2.5) g += `<circle class="mk-ps-hole-c" cx="${n2(x)}" cy="${n2(y)}" r=".9"/>`;
      us.add(h.u); vs.add(h.v);
    } else if (h.face === 'v0' || h.face === 'v1') g += `<line class="mk-ps-hole-edge" x1="${n2(x)}" y1="${n2(base + 14)}" x2="${n2(x)}" y2="${n2(base + 14 + te)}"/>`;
    else g += `<line class="mk-ps-hole-edge" x1="${n2(X(L) + 14)}" y1="${n2(y)}" x2="${n2(X(L) + 14 + te)}" y2="${n2(y)}"/>`;
  }
  // A slot by its nearer side and its end: the board's edge is its other end.
  for (const { u0, v0, v1 } of d.slots) { us.add(u0 * 10); vs.add((v0 > 0 ? v0 : v1) * 10); }
  // Ordinates: a short tick and the distance from the corner, skipping any that would touch the one before.
  const fs = compact ? 13 : 9, gap = fs + 2, top = Y(Wd) - 4, left = X(0) - 4;
  let last = -Infinity;
  for (const u of [...us].sort((a, b) => a - b)) {
    const x = X(u / 10);
    if (x - last < gap) continue;
    last = x;
    g += `<line class="mk-ps-ext" x1="${n2(x)}" y1="${n2(top)}" x2="${n2(x)}" y2="${n2(top - 4)}"/><text class="mk-ps-ord" x="${n2(x)}" y="${n2(top - 6)}" transform="rotate(-90 ${n2(x)} ${n2(top - 6)})">${mmText(u)}</text>`;
  }
  last = Infinity;
  for (const v of [...vs].sort((a, b) => a - b)) {
    const y = Y(v / 10);
    if (last - y < gap) continue;
    last = y;
    g += `<line class="mk-ps-ext" x1="${n2(left)}" y1="${n2(y)}" x2="${n2(left + 4)}" y2="${n2(y)}"/><text class="mk-ps-ord end" x="${n2(left - 2)}" y="${n2(y + fs / 3)}">${mmText(v)}</text>`;
  }
  return g;
}
const mmText = (v: number) => String(Math.round(v * 10) / 10);

/** A line of the drilling summary: a hole's diameter (a slot's width, with its length; a pocket's bores, with how many),
 * its depth and how many. `edge`: a slot cut in from the board's edge, right through its thickness. */
interface SummaryLine { d: number; depth: number; qty: number; slot?: number; bores?: number; edge?: boolean }

/** Holes counted by size: diameter (a slot's width, with its length), depth (⟂ right through) and how many, for the line
 * under a part's drawing. */
export function drillingSummary(d: SheetDrilling): SummaryLine[] {
  const lines = new Map<string, SummaryLine>();
  for (const h of d.holes) {
    const key = h.d + '|' + h.depth + '|' + (h.slot?.length ?? '') + '|' + (h.slot?.bores?.length ?? '');
    const line = lines.get(key) ?? { d: h.d, depth: h.depth, qty: 0, ...(h.slot ? { slot: h.slot.length } : {}), ...(h.slot?.bores ? { bores: h.slot.bores.length } : {}) };
    line.qty++; lines.set(key, line);
  }
  for (const { u0, u1, v0, v1 } of d.slots) {
    const [wide, deep] = [u1 - u0, v1 - v0].map(cm => Math.round(cm * 100) / 10) as [number, number], key = `edge|${wide}|${deep}`;
    const line = lines.get(key) ?? { d: wide, depth: 0, qty: 0, slot: deep, edge: true };
    line.qty++; lines.set(key, line);
  }
  return [...lines.values()].sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0) || b.d - a.d || b.depth - a.depth);
}

/** A line of the summary as written: `Ø8 · 12` for a hole, `slot 4 × 65.7 · 12.3` for a joint's slot, `pocket 3 × Ø15 · 11`
 * for a pocket drilled as overlapping bores; `through` follows a hole drilled right through. */
export const holeSize = (h: { d: number; depth: number; slot?: number; bores?: number }, depthSep = ' · ', through = '') =>
  (h.bores ? `pocket ${h.bores} × Ø${h.d}` : h.slot ? `slot ${h.d} × ${Math.round(h.slot * 10) / 10}` : `Ø${h.d}`) + (h.depth ? depthSep + h.depth : through);

/** A part as a small flat shape for the parts strip: to scale, with its banded edges. */
export function partTileSvg(part: MakePart, height = 34) {
  const pts = faceOutline(part), L = Math.max(...pts.map(p => p.x)), Wd = Math.max(...pts.map(p => p.y));
  const s = Math.min(108 / L, (height - 6) / Wd), ox = (120 - L * s) / 2, oy = (height + Wd * s) / 2;
  const P = (p: { x: number; y: number }) => n2(ox + p.x * s) + ',' + n2(oy - p.y * s);
  let g = `<svg viewBox="0 0 120 ${height}" aria-hidden="true"><polygon class="mk-tile-face" points="${pts.map(P).join(' ')}"/>`;
  for (const [a, b] of bandedSides(part, pts)) g += `<line class="mk-tile-band" x1="${P(a).split(',')[0]}" y1="${P(a).split(',')[1]}" x2="${P(b).split(',')[0]}" y2="${P(b).split(',')[1]}"/>`;
  return g + '</svg>';
}
