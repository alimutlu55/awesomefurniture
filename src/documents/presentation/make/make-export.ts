import { thinAxis } from '../../../furniture/domain/boards/board-measures';
import { type AssemblyPlan, assemblyPlan } from '../../../build/domain/assembly-plan';
import { METHODS } from '../../../furniture/domain/construction/methods';
import { partOperations } from '../../../build/domain/part-operations';
import { partRoute } from '../../../build/domain/contour-parts';
import { formedProduction } from '../../../build/domain/formed-parts';
import { flatOutline } from '../../../build/domain/make-assembly';
import type { CutLayout } from '../../../build/domain/make-cut-layout';
import { overallOf } from '../../../build/domain/overall-of';
import { cutOnSite, cutWithBand, type MakePart, type MakePiece } from '../../../build/domain/make-parts';
import { box, type Mark, type Pt, shape, words } from '../paper-marks';
import type { PdfLetters } from '../pdf-letters';
import { marksToPdf, type PdfImage } from '../pdf-writer';
import { PAPER } from '../sheet-layout';
import { duration, createAssemblyPlanText } from './assembly-plan-text';
import { createMakePanelTabs } from './make-panel-tabs';
import { sheetNotes } from '../../../catalogue/domain/hardware/piece-variants';
import { createMakeStepsPdf } from './make-steps-pdf';
import type { StepPicture } from './make-pictures';
import { drawnBanding, drillingSummary, holeSize, partDrilling } from './make-sheet';
import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';
import { hardwareWords } from './hardware-words';
import { translate, translateInSense } from '../../../kit/presentation/i18n/language';

/**
 * What Make saves: the piece's drawings as an A3 PDF (every part lying flat with its holes measured, the stock sheets
 * with the parts on them, the hardware to buy and the order it goes together) and its cut list as CSV, the columns a
 * panel saw or a cutting optimiser takes. Paper millimetres, y down, through the drawing set's own PDF writer.
 */
export interface ExportInfo {
  readonly title: string;
  readonly material: (decorId: string) => string;
  readonly band: number | 'catalog';
  readonly cut: CutLayout;
  /** The assembly plan to print; made from the piece when absent (then it knows no ceiling). */
  readonly plan?: AssemblyPlan | undefined;
  /** Each step's pictures, taken from the film (make-pictures.ts); without them the steps are words only. */
  readonly pictures?: readonly StepPicture[];
  /** PDF Producer metadata (studio name). */
  readonly producer: string;
  /** The letters a Polish or Turkish file carries (pdf-letters.ts). */
  readonly letters?: PdfLetters | undefined;
}

const mm = (cm: number) => String(Number((cm*10).toPrecision(12)));
/** The lists' last column where a part of the piece is still cut on site: what is cut away there. */
const onSiteHead = (piece: MakePiece) => piece.parts.some(cutOnSite) ? ['On site'] : [];
const onSiteCell = (piece: MakePiece, part: MakePart) => piece.parts.some(cutOnSite) ? [translate(cutOnSite(part) ?? '')] : [];
const csvCell = (v: string | number) => /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);
/** A list as CSV: its columns named in the page's language, then its rows. */
const csvOf = (head: readonly string[], rows: readonly (readonly (string | number)[])[]) =>
  [head.map(translate), ...rows].map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';

/** Make's cut list and PDF, under the studio's items. */
export function createMakeExport({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createMakeExport');
  const { stepPages } = createMakeStepsPdf({ studioCtx });
  const { hardwareDisplay } = createMakePanelTabs({ studioCtx });
  const { stepLines } = createAssemblyPlanText({ studioCtx });

  /** The cut list: one line a part, sizes in millimetres; the cut size has the edge banding taken off. A piece with rounded
   * parts adds how each part is cut (saw or CNC) and, for a formed corner, how it is made: its length is its developed
   * length, cut flat before it is formed (D10). A piece with a shaped edge adds how that edge is cut, one with filler strips
   * what is cut away from them on site. */
  function cutListCsv(piece: MakePiece, material: (decorId: string) => string, bandMm: number | 'catalog'): string {
    const rounded = piece.parts.some(p => partRoute(p.boards[0]!) === 'cnc' || p.boards[0]!.form), shaped = piece.parts.some(p => p.boards[0]!.profile);
    const head = ['Part', 'Name', 'Qty', 'Length mm', 'Width mm', 'Thickness mm', 'Material', 'Edge banding', 'Cut length mm', 'Cut width mm', 'Grain', 'Holes', 'Local machining mm',
      ...(rounded ? ['Route', 'Formed'] : []), ...(shaped ? ['Edge shape'] : []), ...onSiteHead(piece)];
    const rows = piece.parts.map(p => {
      const cut = cutWithBand(studioCtx, p, bandMm), holes = drillingSummary(partDrilling(piece, p)).reduce((s, h) => s + h.qty, 0), b = p.boards[0]!;
      const formed = b.form ? formedProduction(studioCtx, b, piece.piece.design)?.label ?? '' : '';
      return [p.n, translateInSense(p.name, 'board'), p.boards.length, mm(p.cut.length), mm(p.cut.width), mm(p.cut.thickness), translate(material(p.decorId)), p.edges, mm(cut.length), mm(cut.width), translate('length'), holes, JSON.stringify(partOperations(piece, p)),
        ...(rounded ? [translate(b.form ? 'formed' : partRoute(b)), translate(formed)] : []), ...(shaped ? [translate(b.profile?.note ?? '')] : []), ...onSiteCell(piece, p)];
    });
    return csvOf(head, rows);
  }

  /** One part lying flat in a cell: its face, banded edges heavy, holes (a dashed ring on the face under it), grooves,
   * its length and width, and every hole's distance from the corner. */
  function partCell(piece: MakePiece, part: MakePart, info: ExportInfo, x0: number, y0: number, cw: number, ch: number): Mark[] {
    const out: Mark[] = [], L = part.cut.length, W = part.cut.width, drill = partDrilling(piece, part), cut = cutWithBand(studioCtx, part, info.band);
    out.push(words(P(x0, y0 + 5), `${part.n}  ${translateInSense(part.name, 'board')}  ×${part.boards.length}`, 'caption'),
      words(P(x0, y0 + 10), [`${mm(L)} × ${mm(W)} × ${mm(part.cut.thickness)}`, translate(info.material(part.decorId)), part.edges, translate(`cut ${mm(cut.length)} × ${mm(cut.width)}`)].join('  ·  '), 'small'));
    const s = Math.min((cw - 22) / L, (ch - 34) / W), fx = x0 + 14, fy = y0 + 20 + W * s, X = (u: number) => fx + u * s, Y = (v: number) => fy - v * s;
    const b = part.boards[0]!, outlined = b.outline && thinAxis(b) === 'z';
    if (outlined) {
      out.push(shape(flatOutline(b).map(p => P(X(p.x), Y(p.y))), 'outline', true, 'white'));
    } else out.push(box(X(0), Y(W), X(L), Y(0), 'outline', 'white'));
    // Banding: the physical edges as this drawing is turned (`v1` front/top at Y(W), `v0` rear/bottom at Y(0), ends `u0`/`u1`).
    const banding = drawnBanding(part, drill);
    if (banding.v1) out.push(line(P(X(0), Y(W)), P(X(L), Y(W)), 'frame'));
    if (banding.v0) out.push(line(P(X(0), Y(0)), P(X(L), Y(0)), 'frame'));
    if (banding.u1) out.push(line(P(X(L), Y(0)), P(X(L), Y(W)), 'frame'));
    if (banding.u0) out.push(line(P(X(0), Y(0)), P(X(0), Y(W)), 'frame'));
    for (const g of drill.grooves) out.push(box(X(g.u0), Y(g.v1), X(g.u1), Y(g.v0), 'hidden'));
    const us = new Set<number>(), vs = new Set<number>();
    for (const h of drill.holes) {
      if (h.face !== '+' && h.face !== '-') continue;
      if (h.slot && h.slot.dir !== 't') {
        const half = h.slot.length / 20 * s, r = Math.max(.5, h.d / 20 * s), c = P(X(h.u / 10), Y(h.v / 10));
        const w = h.slot.dir === 'u' ? half : r, hgt = h.slot.dir === 'v' ? half : r;
        out.push(box(c.x - w, c.y - hgt, c.x + w, c.y + hgt, h.face === '-' ? 'hidden' : 'ring'));
        us.add(h.u); vs.add(h.v);
        continue;
      }
      out.push({ kind: 'circle', c: P(X(h.u / 10), Y(h.v / 10)), r: Math.max(.5, h.d / 20 * s), pen: h.face === '-' ? 'hidden' : 'ring', fill: h.depth === 0 && h.face === '+' ? 'black' : 'white' });
      us.add(h.u); vs.add(h.v);
    }
    let last = -Infinity;
    for (const u of [...us].sort((a, c) => a - c)) { const x = X(u / 10); if (x - last < 2.6) continue; last = x; out.push(line(P(x, Y(W) - 1), P(x, Y(W) - 2.5), 'dim'), words(P(x + .8, Y(W) - 3), String(u), 'key', 'start', -90)); }
    last = Infinity;
    for (const v of [...vs].sort((a, c) => a - c)) { const y = Y(v / 10); if (last - y < 2.6) continue; last = y; out.push(line(P(X(0) - 1, y), P(X(0) - 2.5, y), 'dim'), words(P(X(0) - 3, y + .8), String(v), 'key', 'end')); }
    // Overall sizes: length under, width to the right.
    out.push(line(P(X(0), fy + 4), P(X(L), fy + 4), 'dim'), words(P((X(0) + X(L)) / 2, fy + 3), mm(L), 'figure', 'middle'),
      line(P(X(L) + 4, Y(W)), P(X(L) + 4, Y(0)), 'dim'), words(P(X(L) + 3, (Y(W) + Y(0)) / 2), mm(W), 'figure', 'middle', -90));
    const summary = drillingSummary(drill).map(h => `${translate(holeSize(h, '×', ' through'))} ×${h.qty}`).join('   ');
    if (summary) out.push(words(P(x0, fy + 10), summary, 'small'));
    const says = cutOnSite(part);
    if (says) out.push(words(P(x0, fy + (summary ? 14.5 : 10)), translate(says), 'small'));
    else if (b.profile) out.push(words(P(x0, fy + (summary ? 14 : 10)), translate(b.profile.note), 'small'));
    return out;
  }

  /** The assembly plan written out, two columns to a page: how it is built, the tools and what to do in the room first, then every step with each
   * board going in, the joints that fix it with their set-out, the hardware and what to check. */
  function assemblyPages(plan: AssemblyPlan): { heading: string; marks: Mark[] }[] {
    const lines: { text: string; style: 'caption' | 'list' | 'small'; indent: number; gap: number }[] = [];
    const add = (text: string, style: 'caption' | 'list' | 'small', indent: number, gap = 0) => wrapChars(text, style === 'small' ? 150 - indent * 2 : 120 - indent * 2)
      .forEach((t, k) => lines.push({ text: t, style, indent: indent + (k ? 1 : 0), gap: k ? 0 : gap }));
    add(['Before you start', plan.people === 1 ? '1 person' : plan.people + ' people', `about ${duration(plan.minutes)}`].map(translate).join('  ·  '), 'caption', 0);
    add(translate(plan.method.text), 'list', 0, 1);
    for (const tool of plan.tools) add('– ' + translate(tool), 'small', 1);
    for (const before of plan.before) { add(translate(before.title), 'caption', 0, 3); add(translate(before.text), 'list', 1, 1); }
    for (const step of plan.steps) for (const l of stepLines(step)) add(l.text, l.level === 0 ? 'caption' : l.level === 1 ? 'list' : 'small', l.level === 2 ? 3 : l.level, l.level === 0 ? 3 : l.level === 1 ? 1 : 0);
    const pitch = 4.2, top = M + 9, room = PH - M - TITLE - 6 - top, width = (PW - 2 * M - 16) / 2, out: { heading: string; marks: Mark[] }[] = [];
    let marks: Mark[] = [], column = 0, y = 0;
    for (const l of lines) {
      if (y + l.gap + pitch > room) { column++; y = 0; if (column > 1) { out.push({ heading: 'Assembly', marks }); marks = []; column = 0; } }
      y += y ? l.gap : 0;
      marks.push(words(P(M + 4 + column * (width + 8) + l.indent * 3, top + y), l.text, l.style));
      y += pitch;
    }
    if (marks.length) out.push({ heading: 'Assembly', marks });
    return out;
  }

  /** The drawings: parts six to a page, the stock sheets two to a page, the hardware, the steps two to a page, then the
   * assembly plan written out with every joint's set-out. */
  function makePdf(piece: MakePiece, info: ExportInfo): Uint8Array {
    const pages: { heading: string; marks: Mark[]; images?: PdfImage[] }[] = [], cols = 3, rows = 2, cw = (PW - 2 * M - 8) / cols, ch = (PH - 2 * M - TITLE - 8) / rows;
    for (let k = 0; k < piece.parts.length; k += cols * rows) {
      const marks = piece.parts.slice(k, k + cols * rows).flatMap((part, i) => partCell(piece, part, info, M + 4 + (i % cols) * cw, M + 4 + Math.floor(i / cols) * ch, cw - 6, ch - 4));
      pages.push({ heading: 'Parts', marks });
    }
    // Each sheet drawn by its own size (`sheet.stock`), across the same column width.
    const sw = (PW - 2 * M - 16) / 2, scale = (sheet: CutLayout['sheets'][number]) => sw / sheet.stock.length;
    for (let k = 0; k < info.cut.sheets.length; k += 2) {
      const marks: Mark[] = [], page = info.cut.sheets.slice(k, k + 2);
      page.forEach((sheet, i) => {
        const x0 = M + 4 + i * (sw + 8), y0 = M + 16, s = scale(sheet);
        marks.push(words(P(x0, y0 - 4), `${translate(info.material(sheet.decorId))} · ${sheet.thickness} mm · ${sheet.stock.length} × ${sheet.stock.width} · ${Math.round(sheet.used * 100)}%`, 'caption'),
          box(x0, y0, x0 + sw, y0 + sheet.stock.width * s, 'outline', 'laminated'));
        for (const p of sheet.parts) {
          const x = x0 + p.x * s, y = y0 + p.y * s;
          marks.push(box(x, y, x + p.l * s, y + p.w * s, 'thin', 'white'));
          if (p.l * s > 8 && p.w * s > 5) marks.push(words(P(x + p.l * s / 2, y + p.w * s / 2), String(p.n), 'tag', 'middle', 0, true));
          if (p.l * s > 30 && p.w * s > 12) marks.push(words(P(x + p.l * s / 2, y + p.w * s / 2 + 4), `${p.l} × ${p.w}`, 'key', 'middle', 0, true));
        }
      });
      if (k + 2 >= info.cut.sheets.length) {
        // Under the tallest sheet on the page.
        const y = M + 24 + Math.max(...page.map(sheet => sheet.stock.width * scale(sheet)));
        info.cut.band.forEach((b, i) => marks.push(words(P(M + 4, y + 6 * i), `${translate('Edge banding')} · ${translate(info.material(b.decorId))}${b.boardMm ? ` · ${b.boardMm} mm` : ''}: ${b.metres} m`, 'note')));
        if (info.cut.oversize.length) marks.push(words(P(M + 4, y + 6 * info.cut.band.length), translate(`Longer than a sheet: ${[...new Set(info.cut.oversize)].join(', ')}`), 'check'));
      }
      pages.push({ heading: 'Cut layout', marks });
    }
    const marks: Mark[] = [words(P(M + 4, M + 10), translate('Hardware'), 'heading')];
    piece.buy.forEach((b, i) => marks.push(words(P(M + 4, M + 18 + i * 5.5), hardwareWords(hardwareDisplay(b)), 'list'),
      words(P(M + 150, M + 18 + i * 5.5), '×' + b.qty, 'listMark', 'end')));
    sheetNotes(studioCtx, piece.buy).forEach((note, i) => marks.push(words(P(M + 4, M + 22 + (piece.buy.length + i) * 5.5), translate(note), 'note')));
    const joints = METHODS.method('joints', piece.construction.joints).label, back = METHODS.method('back', piece.construction.back).label.toLowerCase();
    marks.push(words(P(M + 4, PH - M - TITLE - 6), translate(`Joints: ${joints} · back: ${back} · holes in mm from the part's lower left corner, face up; dashed: from the face under it.`), 'small'));
    pages.push({ heading: 'Hardware', marks });
    // The steps, as the manual prints them: a drawing and the words for each.
    pages.push(...stepPages(piece, { x: M + 2, y: M + 2, w: PW - 2 * M - 4, h: PH - 2 * M - TITLE - 4 }, info.pictures));
    // Then the plan written out: each part's way in, each joint's set-out, what to check (assembly-plan.ts).
    pages.push(...assemblyPages(info.plan ?? assemblyPlan(piece)));
    return marksToPdf(pages.map((p, i) => [...frame(info, piece, i + 1, pages.length, p.heading), ...p.marks]), { w: PW, h: PH }, translate(info.title + ' - make'),
      info.producer, pages.map(p => p.images), info.letters);
  }
  return { cutListCsv, makePdf };
}

/**
 * The parts list: what Make shows on screen, one line a part, finished sizes in millimetres. Free, with no account: people
 * open Make to see how a piece is made and, before this, left with nothing (analytics, November 2026). What a workshop
 * cuts and drills from (sizes after banding, holes, machining) stays in the cut list and drawings, the paid set.
 */
export function partsListCsv(piece: MakePiece, material: (decorId: string) => string): string {
  const head = ['Part', 'Name', 'Qty', 'Length mm', 'Width mm', 'Thickness mm', 'Material', ...onSiteHead(piece)];
  const rows = piece.parts.map(p => [p.n, translateInSense(p.name, 'board'), p.boards.length, mm(p.cut.length), mm(p.cut.width), mm(p.cut.thickness), translate(material(p.decorId)), ...onSiteCell(piece, p)]);
  return csvOf(head, rows);
}

const { w: PW, h: PH } = PAPER, M = 12, TITLE = 14;
const P = (x: number, y: number): Pt => ({ x, y });
const line = (a: Pt, b: Pt, pen: Parameters<typeof shape>[1] = 'thin') => shape([a, b], pen);

/** The frame and title strip every page has. */
function frame(info: ExportInfo, piece: MakePiece, page: number, pages: number, heading: string): Mark[] {
  const y = PH - M - TITLE, { w, h, d } = overallOf(piece);
  return [box(M, M, PW - M, PH - M, 'frame'), line(P(M, y), P(PW - M, y), 'outline'),
    words(P(M + 4, y + 9), translate(info.title), 'project'), words(P(150, y + 9), translate(heading), 'heading'),
    words(P(270, y + 9), `${mm(w)} × ${mm(h)} × ${mm(d)} mm`, 'value'), words(P(PW - M - 4, y + 9), `${page} / ${pages}`, 'value', 'end')];
}

/** Text broken into lines no longer than `width` characters, at spaces. */
function wrapChars(text: string, width: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    if (line && line.length + 1 + word.length > width) { out.push(line); line = word; } else line = line ? line + ' ' + word : word;
  }
  return line ? [...out, line] : out;
}
