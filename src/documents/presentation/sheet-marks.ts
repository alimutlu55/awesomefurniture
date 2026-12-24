import type { Item, Sheet } from '../../basics/domain/drawings/drawing';
import { textWidth } from './helvetica-metrics';
import { annotationLayout, type AnnotationOffsets } from './annotation-layout';
import { type Box, dimensionCorridor, dimensionMarks } from './dimension-marks';
import { ARROW, LIST_ROW, PAPER, TITLE, type Paper, drawingArea, layoutSheet } from './sheet-layout';
import { tableMarks, wrapText } from './table-marks';
import { type Mark, type Pen, type Pt, box, marksToSvg, shape, words } from './paper-marks';
import { translate } from '../../kit/presentation/i18n/language';

/** What the title block says about the whole set; `revision` is the model revision the set was made from. */
export interface SheetSetInfo { readonly project: string; readonly date: string; readonly total: number; readonly revision?: string }

/** A note's box on paper with its text moved `shift` along its own up direction. */
function noteBox(text: readonly string[], small: boolean, c: Pt, angle: number, shift: number): Box {
  const size = small ? 2.4 : 3, w = Math.max(...text.map(l => l.length)) * size * .52, th = -angle * Math.PI / 180;
  const local = [[-w / 2, -size * .8 - shift], [w / 2, -size * .8 - shift], [w / 2, size * .3 + (text.length - 1) * 3.6 - shift], [-w / 2, size * .3 + (text.length - 1) * 3.6 - shift]];
  const pts = local.map(([x, y]) => ({ x: c.x + x! * Math.cos(th) - y! * Math.sin(th), y: c.y + x! * Math.sin(th) + y! * Math.cos(th) }));
  return { x0: Math.min(...pts.map(p => p.x)), x1: Math.max(...pts.map(p => p.x)), y0: Math.min(...pts.map(p => p.y)), y1: Math.max(...pts.map(p => p.y)) };
}
const hits = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
/** Shifts tried for a note that lands on a mark or a figure, nearest first. Paper millimetres. */
const SHIFTS = [0, 3.6, -3.6, 7.2, -7.2, 10.8, -10.8, 14.4];

function item(i: Item, paper: Paper, taken: Box[]): Mark[] {
  switch (i.kind) {
    case 'line': return [shape(i.points.map(paper), i.stroke as Pen, !!i.closed, i.fill)];
    case 'dims': return dimensionMarks(i, paper, taken);
    case 'tag': {
      const c = paper(i.at), radius = Math.max(3.4, textWidth(i.text, 2.9, true) / 2 + .8);
      taken.push({ x0: c.x - radius, x1: c.x + radius, y0: c.y - radius, y1: c.y + radius });
      return [{ kind: 'circle', c, r: radius, pen: 'ring', fill: 'white' }, words(c, i.text, 'tag', 'middle', 0, true)];
    }
    case 'arrow': {
      const c = paper(i.at), d = { x: i.dir.x, y: -i.dir.y }, tip = { x: c.x + d.x * ARROW, y: c.y + d.y * ARROW };
      const barb = (turn: number) => ({ x: tip.x - (d.x * Math.cos(turn) - d.y * Math.sin(turn)) * 1.8, y: tip.y - (d.x * Math.sin(turn) + d.y * Math.cos(turn)) * 1.8 });
      return [shape([c, tip], 'outline'), shape([barb(.45), tip, barb(-.45)], 'outline')];
    }
    case 'note': {
      // Moved along its own up direction until it is clear of the marks, figures and notes already placed.
      const c = paper(i.at), angle = i.angle ?? 0, small = !!i.small, th = -angle * Math.PI / 180;
      const shift = SHIFTS.find(k => !taken.some(t => hits(t, noteBox(i.lines, small, c, angle, k)))) ?? 0;
      taken.push(noteBox(i.lines, small, c, angle, shift));
      const at = { x: c.x + Math.sin(th) * shift, y: c.y - Math.cos(th) * shift };
      return i.lines.map((l, k) => words({ x: at.x - 3.6 * k * Math.sin(th), y: at.y + 3.6 * k * Math.cos(th) }, l, small ? 'small' : 'note', i.align, -angle));
    }
    case 'view-mark': {
      const c = paper(i.at), d = { x: i.dir.x, y: -i.dir.y }, s = { x: -d.y, y: d.x }, tip = { x: c.x + d.x * 7, y: c.y + d.y * 7 };
      const b1 = { x: c.x + d.x * 3 + s.x * 3, y: c.y + d.y * 3 + s.y * 3 }, b2 = { x: c.x + d.x * 3 - s.x * 3, y: c.y + d.y * 3 - s.y * 3 };
      taken.push({ x0: c.x - 4, x1: c.x + 4, y0: c.y - 4, y1: c.y + 4 });
      return [shape([tip, b1, b2], 'none', true, 'black'), { kind: 'circle', c, r: 3.6, pen: 'ring', fill: 'white' }, words(c, i.text, 'mark', 'middle', 0, true)];
    }
  }
}

/** The title block (bottom right) and, to its left, the list of the pieces on the sheet. */
function titleBlock(sheet: Sheet, scale: string, info: SheetSetInfo, strip: number): Mark[] {
  const x = PAPER.w - PAPER.edge - TITLE.w, y = PAPER.h - PAPER.edge - strip, w = TITLE.w, top = PAPER.h - PAPER.edge - TITLE.h;
  const rule = (x0: number, y0: number, x1: number, y1: number) => shape([{ x: x0, y: y0 }, { x: x1, y: y1 }], 'rule');
  const cell = (cx: number, cy: number, key: string, value: string) => [words({ x: cx + 1.5, y: cy + 3 }, translate(key), 'key'), words({ x: cx + 1.5, y: cy + 8 }, value, 'value')];
  const out: Mark[] = [box(x, y, x + w, y + strip, 'heavy'), words({ x: x + 1.5, y: top + 3 }, translate('Project'), 'key'), words({ x: x + 1.5, y: top + 9 }, info.project, 'project'),
    rule(x, top + 11, x + w, top + 11), ...cell(x, top + 11, 'Drawing', sheet.title), ...cell(x + 110, top + 11, 'Sheet', translate(sheet.number + ' of ' + info.total)),
    rule(x, top + 22, x + w, top + 22), ...cell(x, top + 22, 'Scale', scale), ...cell(x + 40, top + 22, 'Units', translate('millimetres')),
    ...cell(x + 110, top + 22, info.revision ? 'Date · revision' : 'Date', info.date + (info.revision ? ' · ' + info.revision : '')),
    rule(x + 108, top + 11, x + 108, top + 33), rule(x + 38, top + 22, x + 38, top + 33)];
  const lx = PAPER.left, lw = x - lx;
  out.push(box(lx, y, lx + lw, y + strip, 'heavy'), words({ x: lx + 2, y: y + 4 }, translate('Dimensions in mm · verify on site · see Furniture schedule and Review issues'), 'key'));
  const summary = sheet.pieces.map(p => p.mark).join(', ');
  const lines = summary.match(/.{1,95}(?:, |$)/g) ?? (summary ? [summary] : []);
  lines.slice(0, 2).forEach((l, i) => out.push(words({ x: lx + 2, y: y + 10 + i * 4 }, l, 'list')));
  const checks = sheet.checks.slice(0, 2);
  checks.forEach((c, k) => out.push(words({ x: lx + 2, y: y + 21 + k * LIST_ROW }, c.length > 110 ? c.slice(0, 107) + '...' : c, 'check')));
  if (sheet.checks.length > 2) out.push(words({ x: lx + 2, y: y + 31 }, translate((sheet.checks.length - 2) + ' further checks: see Review issues'), 'small'));
  return out;
}

/** Width of the red release stamp at a sheet's top right; the lines under the heading end before it. */
const STAMP = 104;
/** One sheet as marks on A3 paper: frame, the title and scale, the views (lines first, then figures and marks, then the
 * notes placed clear of them, each view titled under it), a schedule, the list of pieces and the title block. */
export function sheetPresentation(sheet: Sheet, info: SheetSetInfo, offsets: AnnotationOffsets = {}) {
  const { scale, placed } = layoutSheet(sheet), area = drawingArea(sheet), ratio = sheet.table ? '—' : '1:' + scale;
  const out: Mark[] = [box(0, 0, PAPER.w, PAPER.h, 'none', 'white'), box(PAPER.left, PAPER.edge, PAPER.w - PAPER.edge, PAPER.h - PAPER.edge, 'frame'),
    words({ x: area.x, y: PAPER.edge + 8 }, sheet.number + '  ' + sheet.title, 'heading')];
  if (!sheet.table) out.push(words({ x: area.x + 4 + sheet.title.length * 2.6 + 6, y: PAPER.edge + 8 }, ratio, 'scale'));
  const taken: Box[] = [], allGeometry: Mark[] = [], groups: { key: string; marks: Mark[]; at: Pt }[] = [];
  const beside = PAPER.w - PAPER.edge - 3 - STAMP - 4 - area.x;
  sheet.legend?.slice(0, 2).flatMap(l => wrapText(l, beside, 2.4)).forEach((l, k) => out.push(words({ x: area.x, y: PAPER.edge + 13 + k * 3.3 }, l, 'small')));
  for (const { view, paper } of placed) {
    for (const i of view.items.filter(i => i.kind === 'line' || i.kind === 'arrow')) allGeometry.push(...item(i, paper, []));
    const dims = view.items.filter((i): i is Extract<Item, { kind: 'dims' }> => i.kind === 'dims');
    const corridors = dims.map(d => ({ d, box: dimensionCorridor(d, paper) }));
    for (const d of dims) {
      const otherCorridors = corridors.filter(c => Math.abs(c.d.dir.x * d.dir.x + c.d.dir.y * d.dir.y) < .99).map(c => c.box);
      allGeometry.push(...dimensionMarks(d, paper, taken, otherCorridors));
    }
    for (const i of view.items.filter(i => i.kind === 'tag' || i.kind === 'view-mark' || i.kind === 'note')) {
      const key = sheet.title + '/' + view.title + '/' + (i.kind === 'tag' ? 'tag:' + i.text : i.kind === 'view-mark' ? 'view:' + i.text : 'note:' + i.lines.join(' '));
      groups.push({ key, marks: item(i, paper, []), at: paper(i.at) });
    }
  }
  const dimensionBoxes = taken.map(b => ({ ...b }));
  out.push(...allGeometry);
  const annotations = annotationLayout(allGeometry, taken, { x0: area.x, x1: area.x + area.w, y0: area.y, y1: area.y + area.h }, offsets);
  for (const group of groups.sort((a, b) => Number(b.key.includes('/tag:')) - Number(a.key.includes('/tag:'))))
    out.push(...annotations.place(group.key, group.marks, group.at));
  if (placed.length > 1) for (const { view, box: b } of placed) out.push(words({ x: (b.x0 + b.x1) / 2, y: b.y1 + 6 }, view.title + '  1:' + scale, 'caption', 'middle'));
  if (sheet.table) out.push(...tableMarks(sheet.table, { x: area.x, y: area.y, w: area.w }));
  out.push(...titleBlock(sheet, ratio, info, area.strip));
  if (annotations.warnings.length) out.push(words({ x: area.x, y: area.y + area.h - 1 }, translate('Annotation review required: ' + annotations.warnings.length + ' · use enlarged detail or adjust labels'), 'check'));
  return { marks: out, anchors: annotations.anchors, warnings: annotations.warnings, geometry: allGeometry, dimensionBoxes };
}
export const sheetMarks = (sheet: Sheet, info: SheetSetInfo, offsets: AnnotationOffsets = {}) => sheetPresentation(sheet, info, offsets).marks;

/** The release stamp at the top right of a sheet: a quiet line when the set may be used for manufacture, a red
 * NOT FOR MANUFACTURE box with the number of blocking findings when it may not. */
export function releaseStamp(release: { readonly ready: boolean; readonly revision: string; readonly blocking: number }): Mark[] {
  const x1 = PAPER.w - PAPER.edge - 3, y0 = PAPER.edge + 3;
  if (release.ready) return [words({ x: x1, y: y0 + 4 }, translate('For manufacture · revision ' + release.revision), 'key', 'end')];
  return [box(x1 - STAMP, y0, x1, y0 + 15, 'stamp', 'white'), words({ x: x1 - STAMP / 2, y: y0 + 6.5 }, translate('NOT FOR MANUFACTURE'), 'stamp', 'middle'),
    words({ x: x1 - STAMP / 2, y: y0 + 12 }, translate(release.blocking + (release.blocking === 1 ? ' blocking finding' : ' blocking findings') + ' · see Manufacturing check'), 'check', 'middle')];
}

/** One sheet as a self-contained A3 SVG drawn in paper millimetres, to show on screen. */
export const sheetSvg = (sheet: Sheet, info: SheetSetInfo, offsets: AnnotationOffsets = {}) => marksToSvg(sheetMarks(sheet, info, offsets), { w: PAPER.w, h: PAPER.h }, String(sheet.number), sheet.title);
