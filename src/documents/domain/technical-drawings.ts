import { cornerJointFindings } from '../../checks/domain/drawings/corner-joint-findings';
import type { DrawingInput, PlacedPiece } from '../../furniture/domain/placed-piece';
import { continuousStudio } from '../../room/domain/continuous-studio';
import { ventilationDetails } from '../../build/domain/drawings/ventilation-details';
import { serviceDrawings } from './service-drawings';
import { DRAWING_PRESETS, type DrawingOptions } from './view-policy';
import { constructionIssues, alignmentIssues } from '../../checks/domain/drawings/drawing-issues';
import { mm, type PieceRow, type Sheet } from '../../basics/domain/drawings/drawing';
import { derivingOnce } from '../../kit/domain/drawings/derive-once';
import { pieceName, placedOnce, wallGeometry } from '../../layout/domain/room-pieces';
import { planClearances } from './plan-clearances';
import { planView, planPieceShown } from './plan-view';
import { pieceElevation, wallElevation } from './wall-elevation';
import { designChecks } from '../../checks/domain/drawings/checks';
import { unitDetailLegend, unitDetailViews } from './unit-detail';
import { cuttingList } from '../../build/domain/drawings/cutting-list';
import { hardwareList } from '../../build/domain/drawings/hardware-list';
import { applianceDetailSheets } from './appliance-details';
import { applianceReview, applianceSchedule } from './appliance-setout';
import { constructionDetails } from './construction-details';
import { doorSheets } from '../../build/domain/drawings/door-sheet';
import { materialSchedule } from './material-schedule';
import { cornerDetails } from './corner-details';
import { installedCorners } from '../../build/domain/drawings/corner-joints';

import { overallSize } from '../../furniture/domain/drawings/overall-size';
import type { StudioContext } from '../../catalogue/domain/studio-context';
/** How far in front of the furniture an elevation's mark stands on the plan. Centimetres. */
const MARK_OUT = 75;

/** A piece's row in a sheet's list: mark, what it is, width × height × depth, and where it stands. */
function row(studioCtx: StudioContext, p: PlacedPiece, letters: ReadonlyMap<string, string>): PieceRow {
  const height = p.fixture === 'sink' || p.fixture === 'hob' ? ', on the worktop' : p.y > .5 ? ', underside ' + mm(p.y) : '';
  const where = (p.wall ? 'Wall ' + letters.get(p.wall) : 'Free-standing') + height;
  const { w, h, d } = overallSize(studioCtx, p.design);
  return { mark: p.mark, name: pieceName(studioCtx, p), size: mm(w) + ' × ' + mm(h) + ' × ' + mm(d), where };
}

/**
 * The technical drawings of a design, for a carpenter to build and fit from: the plan of the room with every piece
 * marked and dimensioned to the walls, then an elevation of every room wall (A, B, C…, marked
 * on the plan where it is seen from), then a front elevation of each piece standing free. Millimetres throughout.
 * One pass: the sheets and the lists read each piece's boards and Make, derived once (derive-once.ts).
 */
export function technicalDrawings(studioCtx: StudioContext, input: DrawingInput, options: DrawingOptions = {}): Sheet[] {
  return derivingOnce(() => sheetsOf(studioCtx, input, options));
}

function sheetsOf(studioCtx: StudioContext, input: DrawingInput, options: DrawingOptions): Sheet[] {
  const studio = continuousStudio(input.studio);
  // Placed in the walls run together, as `studio` has them (room-pieces.ts placePieces).
  const pieces = placedOnce(studioCtx, input), letters = new Map<string, string>();
  for (const w of studio?.walls ?? []) {
    if (wallGeometry(studio!, w)) {
      letters.set(w.id, String.fromCharCode(65 + letters.size));
    }
  }
  const preset = options.preset ?? 'layout', config = { ...options, preset };
  const plan = planView(studioCtx, studio, pieces, { ...config, upperPlan: false });
  for (const [id, letter] of letters) {
    const g = wallGeometry(studio!, studio!.walls.find(w => w.id === id)!)!, mine = pieces.filter(p => p.wall === id);
    const lo = mine.length ? Math.min(...mine.map(p => p.lo)) : g.face.start, hi = mine.length ? Math.max(...mine.map(p => p.hi)) : g.face.end;
    const t = (lo + hi) / 2 - g.face.start;
    const out = (mine.length ? Math.max(...mine.map(p => p.off + p.design.d)) : 0) + MARK_OUT;
    const at = { x: g.face.from.x + g.line.ux * t + g.line.nx * out, z: g.face.from.z + g.line.uz * t + g.line.nz * out };
    plan.push({ kind: 'view-mark', at: { x: mm(at.x), y: -mm(at.z) }, dir: { x: -g.line.nx, y: g.line.nz }, text: letter });
  }
  const geometryChecks = [...designChecks(studioCtx, studio, pieces, letters), ...cornerJointFindings(studioCtx, pieces).map(f => f.message)];
  const clearance = planClearances(studioCtx, studio, pieces, options.clearanceProfile);
  const applianceIssues = applianceReview(studioCtx, pieces);
  const issues = [...constructionIssues(geometryChecks, pieces), ...alignmentIssues(studio, pieces), ...clearance.issues, ...applianceIssues];
  const checks = [...new Set([...geometryChecks, ...clearance.checks])], about = (marks: readonly string[]) =>
    checks.filter(c => marks.some(m => c.startsWith(m + ' ') || c.includes(' ' + m + ' ')));
  const purpose = DRAWING_PRESETS.find(p => p.key === preset)!.label;
  const unclosedCorner = installedCorners(studioCtx, pieces).some(j => j.blind && Math.abs(j.bodyGap - j.requiredGap) > .05);
  const legend = ['Solid: visible furniture · light dashes: overhead · FFL: finished floor = 0',
    unclosedCorner ? 'Corner figures show specified allowances. Actual spacing and clashes: see corner details and Manufacturing check.'
      : preset === 'clearances' ? 'Long dashes: opening envelopes · dimensions in mm · verify the selected review profile'
      : applianceIssues.length ? 'Cabinet dimensions at run fronts · upper units on a separate chain · services and appliance setting-out on dedicated sheets'
        : 'Exact construction sizes: individual detail sheets'];
  const sheets: Sheet[] = [{ number: 1, title: 'Plan', purpose, legend, issues, views: [{ title: purpose + ' plan', items: plan }],
    pieces: pieces.filter(p => p.y < 120).map(p => row(studioCtx, p, letters)), checks: preset === 'clearances' ? checks : geometryChecks }];
  if (options.upperPlan !== false && pieces.some(p => p.y >= 120)) sheets.push({ number: 2, title: 'Upper furniture plan', purpose,
    legend: ['Upper units and shared separators · elevations show exact mounting levels · dimensions in mm'], issues,
    views: [{ title: 'Upper furniture plan', items: planView(studioCtx, studio, pieces, { ...config, upperPlan: true }) }],
    pieces: pieces.filter(p => planPieceShown(p, true)).map(p => row(studioCtx, p, letters)), checks: [] });
  for (const [id, letter] of letters) {
    const mine = pieces.filter(p => p.wall === id);
    sheets.push({ number: sheets.length + 1, title: 'Elevation ' + letter, views: [{ title: 'Elevation ' + letter, items: wallElevation(studioCtx, studio!, id, pieces) }],
      legend: [unclosedCorner ? 'Corner figures show specified allowances; see corner details for actual spacing and clashes. FFL = 0.'
        : 'Reference height chains are identified on the view · FFL = 0 · each cabinet has an exact detail sheet',
        'Grey: laminated/other board fronts · light: lacquered MDF · see material schedule for the actual stock and thickness'], issues, purpose,
      pieces: mine.map(p => row(studioCtx, p, letters)), checks: about(mine.map(p => p.mark)) });
  }
  sheets.push(...serviceDrawings(studioCtx, studio, pieces));
  for (const p of pieces.filter(q => q.wall === null && q.id > 0)) {
    sheets.push({ number: sheets.length + 1, title: 'Front elevation ' + p.mark, views: [{ title: 'Front elevation ' + p.mark, items: pieceElevation(studioCtx, p, studio, pieces) }],
      pieces: [row(studioCtx, p, letters)], checks: about([p.mark]) });
  }
  // Shop drawings: each cabinet and wardrobe on its own sheet, to make it from.
  for (const p of pieces.filter(q => !q.fixture)) {
    sheets.push({ number: sheets.length + 1, title: p.mark + '  ' + pieceName(studioCtx, p), legend: unitDetailLegend(studioCtx, p, pieces), views: unitDetailViews(studioCtx, p, pieces),
      pieces: [row(studioCtx, p, letters)], checks: about([p.mark]) });
  }
  // Door sheets: each kind of door leaf with its hinge cups and handle holes, as Make drills them.
  sheets.push(...doorSheets(studioCtx, input, pieces));
  sheets.push(...ventilationDetails(pieces));
  sheets.push(...cornerDetails(studioCtx, pieces));
  sheets.push(...applianceDetailSheets(studioCtx, studio, pieces).map((s, i) => ({ ...s, number: sheets.length + i + 1 })));
  const appliances = applianceSchedule(studioCtx, studio, pieces);
  if (appliances) sheets.push({ number: sheets.length + 1, title: 'Appliance schedule', views: [], pieces: [], checks: [], table: appliances });
  const details = constructionDetails(studioCtx, pieces);
  details.forEach((views, k) => sheets.push({ number: sheets.length + 1, title: 'Construction details' + (details.length > 1 ? ' ' + (k + 1) + ' of ' + details.length : ''), views, pieces: [], checks: [] }));
  // Schedules: the cutting list and the hardware list, each running on over as many sheets as it needs.
  for (const [title, pages] of [['Cutting list', cuttingList(studioCtx, pieces)], ['Hardware list', hardwareList(studioCtx, pieces)]] as const) {
    pages.forEach((table, k) => sheets.push({ number: sheets.length + 1, title: title + (pages.length > 1 ? ' ' + (k + 1) + ' of ' + pages.length : ''), views: [], table, pieces: [], checks: [] }));
  }
  if (pieces.length) sheets.push({ number: sheets.length + 1, title: 'Furniture schedule', pieces: [], checks: [], views: [],
    table: { columns: ['Mark', 'Item', 'W × H × D (mm)', 'Location'], rows: pieces.map(p => { const r = row(studioCtx, p, letters); return [r.mark, r.name, r.size, r.where]; }),
      numeric: [], notes: ['K = kitchen item (cabinet, shelf, sink or hob); W = wardrobe. Identifiers remain stable when furniture moves. Heights and undersides are measured from finished floor.'] } });
  materialSchedule(studioCtx, pieces).forEach((table, i, pages) => sheets.push({ number: sheets.length + 1,
    title: 'Material & Hardware Schedule' + (pages.length > 1 ? ' ' + (i + 1) : ''), views: [], table, pieces: [], checks: [] }));
  if (issues.length) sheets.push({ number: sheets.length + 1, title: 'Review issues', pieces: [], checks: [], views: [],
    table: { columns: ['Type', 'Elements', 'Finding', 'Rule / reference'], numeric: [], notes: ['Review recommendations separately from confirmed geometry conflicts.'],
      rows: issues.map(i => [i.kind, i.marks.join(', '), i.message, i.rule ?? 'Geometry review']) } });
  return sheets.map((s, i) => ({ ...s, number: i + 1, purpose, issues }));
}
