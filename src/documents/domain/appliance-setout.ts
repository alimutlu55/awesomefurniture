import type { PlacedPiece } from '../../furniture/domain/placed-piece';
import { unitAxes } from '../../basics/domain/geometry/turned';
import { local, plan } from '../../basics/domain/drawings/plan-point';
import type { Studio } from '../../design/domain/studio/studio';
import { kitchenSpans, type KitchenSpan } from '../../furniture/domain/kitchen/kitchen-runs';
import { createWardrobeGeometry } from '../../furniture/domain/geometry/wardrobe-geometry.js';
import { fitting, hasTrait } from '../../design/domain/wardrobe/fittings';
import { interiorDepth, interiorFloorOf, wardrobePanelThickness } from '../../furniture/domain/wardrobe/carcass';
import { seatHeight } from '../../furniture/domain/kitchen/kitchen-seats';
import { isKitchen } from '../../design/domain/furniture/furniture-traits';
import { mm, type DrawingIssue, type Item, type Table, note } from '../../basics/domain/drawings/drawing';
import { pieceName, wallGeometry } from '../../layout/domain/room-pieces';
import { applianceReference, cutoutWords, TEMPLATE_DECIDES, worktopHoles } from '../../build/domain/drawings/worktop-holes';

import type { StudioContext } from '../../catalogue/domain/studio-context';
export const worktopFixture = (p: PlacedPiece) => p.fixture === 'sink' || p.fixture === 'hob';
export interface ApplianceAllocation {
  readonly reference: string; readonly name: string; readonly x: number; readonly y: number;
  readonly width: number; readonly height: number; readonly depth: number;
}
/** Modeled fitting allocations, never manufacturer appliance/niche sizes. Centimetres from the cabinet's left/base. */
export function applianceAllocations(studioCtx: StudioContext, p: PlacedPiece): ApplianceAllocation[] {
  if (!isKitchen(p.design) || p.fixture) return [];
  const geometry = createWardrobeGeometry(studioCtx, () => ({ ...p.design, sel: 0, item: -1, divider: -1, space: null }));
  const stock = wardrobePanelThickness(studioCtx, p.design);
  const out: ApplianceAllocation[] = []; let left = stock;
  geometry.widths().forEach((width, bay) => {
    geometry.computeLayout(bay).forEach((pos, index) => {
      const item = p.design.secs[bay]![index]!;
      if (!hasTrait(item.k, 'appliance')) return;
      // Over another fitting the appliance stands on its own fixed shelf (kitchen-seats.ts): the space left starts on it.
      const seat = seatHeight(item.k, pos.y0, interiorFloorOf(studioCtx, p.design), stock);
      out.push({ reference: applianceReference(p, bay, index), name: fitting(item.k)!.zone.label ?? fitting(item.k)!.name,
        x: left + pos.off, y: pos.y0 + seat, width: pos.w, height: pos.y1 - pos.y0 - seat, depth: interiorDepth(studioCtx, p.design) });
    });
    left += width + stock;
  });
  return out;
}
export function fixtureRun(studioCtx: StudioContext, p: PlacedPiece, pieces: readonly PlacedPiece[]) {
  const spans = kitchenSpans(studioCtx, pieces.map(p => ({ ...p, state: p.design }))).filter(s => s.kind === 'worktop');
  const candidates = spans.filter(s => {
    const { u, v } = unitAxes(s.angle), dx = p.x - s.x, dz = p.z - s.z;
    return Math.abs(dx * u.x + dz * u.z) <= s.length / 2 + .05 && Math.abs(dx * v.x + dz * v.z) <= s.depth / 2 + .05
      && Math.abs(p.y - s.y - s.height) < .1;
  });
  const margin = (s: KitchenSpan) => { const g = runOffsets(p, s); return Math.min(g.left, g.right, g.back, g.front); };
  const facing = unitAxes(p.angle).u, alignment = (s: KitchenSpan) => { const { u } = unitAxes(s.angle); return Math.abs(u.x * facing.x + u.z * facing.z); };
  return candidates.sort((a, b) => Number(margin(b) >= -.05) - Number(margin(a) >= -.05)
    || alignment(b) - alignment(a) || margin(b) - margin(a))[0];
}
export function runOffsets(p: PlacedPiece, run: KitchenSpan) {
  const { u, v } = unitAxes(run.angle), dx = p.x - run.x, dz = p.z - run.z;
  const s = dx * u.x + dz * u.z + run.length / 2, t = dx * v.x + dz * v.z + run.depth / 2;
  const axes = unitAxes(p.angle), corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => ({
    x: p.x + axes.u.x * x! * p.design.w / 2 + axes.v.x * z! * p.design.d / 2,
    z: p.z + axes.u.z * x! * p.design.w / 2 + axes.v.z * z! * p.design.d / 2 }));
  const xs = corners.map(q => (q.x - run.x) * u.x + (q.z - run.z) * u.z + run.length / 2);
  const zs = corners.map(q => (q.x - run.x) * v.x + (q.z - run.z) * v.z + run.depth / 2);
  return { s, t, left: Math.min(...xs), right: run.length - Math.max(...xs), back: Math.min(...zs), front: run.depth - Math.max(...zs) };
}
/** True centre coordinates from the left finished end and finished face of the supporting wall. */
export function fixtureDatum(studioCtx: StudioContext, studio: Studio | undefined, p: PlacedPiece, pieces: readonly PlacedPiece[]) {
  if (!studio) return undefined;
  const run = fixtureRun(studioCtx, p, pieces), owner = pieces.find(q => run?.units.includes(q.id));
  const wall = studio.walls.find(w => w.id === (p.wall ?? owner?.wall)), g = wall && wallGeometry(studio, wall);
  if (!g) return undefined;
  const dx = p.x - g.face.from.x, dz = p.z - g.face.from.z;
  const letters = studio.walls.filter(w => wallGeometry(studio, w));
  return { wall: String.fromCharCode(65 + letters.findIndex(w => w.id === wall!.id)),
    along: dx * g.line.ux + dz * g.line.uz, normal: dx * g.line.nx + dz * g.line.nz };
}
export function fixturePosition(studioCtx: StudioContext, studio: Studio | undefined, p: PlacedPiece, pieces: readonly PlacedPiece[]): string[] {
  const datum = fixtureDatum(studioCtx, studio, p, pieces);
  if (datum) return ['CL ' + mm(datum.along) + ' from Wall ' + datum.wall + ' left', 'CL ' + mm(datum.normal) + ' from Wall ' + datum.wall + ' face'];
  const run = fixtureRun(studioCtx, p, pieces);
  if (run) {
    const offsets = runOffsets(p, run), marks = run.units.map(id => pieces.find(q => q.id === id)!.mark);
    return ['Run ' + marks.join('/') + ': CL ' + mm(offsets.s) + ' from left', 'CL ' + mm(offsets.t) + ' from worktop back'];
  }
  return ['Scene CL X ' + mm(p.x) + '; Z ' + mm(p.z), 'Rotation ' + p.angle + ' deg; no worktop datum'];
}
/** One readable callout per fixture or appliance housing; shared by plan and PDF. */
export function appliancePlanNote(studioCtx: StudioContext, studio: Studio | undefined, p: PlacedPiece, pieces: readonly PlacedPiece[]): Item[] {
  const allocations = applianceAllocations(studioCtx, p), fixture = worktopFixture(p);
  if (!fixture && !allocations.length) return [];
  const names = fixture ? pieceName(studioCtx, p) : [...new Set(allocations.map(a => a.name))].join(' / ');
  const size = mm(p.design.w) + ' W × ' + mm(p.design.d) + ' D';
  const lines = [p.mark + ' ' + names + ' · ' + size + (fixture ? ' overall' : ' housing')];
  if (fixture) lines.push(...fixturePosition(studioCtx, studio, p, pieces));
  return [note(local(p, 0, p.design.d / 2 + 28), lines)];
}
export function applianceReview(studioCtx: StudioContext, pieces: readonly PlacedPiece[]): DrawingIssue[] {
  const out: DrawingIssue[] = [];
  for (const p of pieces) {
    const allocations = applianceAllocations(studioCtx, p), fixture = worktopFixture(p);
    if (!fixture && !allocations.length) continue;
    out.push({ id: 'appliance-spec:' + p.id, kind: 'unconfirmed', severity: 'review', marks: [p.mark], at: plan(p.x, p.z),
      message: p.mark + ': confirm manufacturer ' + (fixture ? 'cut-out, corner radii, fixing and edge clearances' : 'appliance size, niche, ventilation and service clearances'),
      rule: 'Current dimensions describe the model; manufacturer installation data is not recorded' });
    if (!fixture) continue;
    const run = fixtureRun(studioCtx, p, pieces);
    if (!run) out.push({ id: 'worktop:' + p.id, kind: 'geometry', severity: 'warning', marks: [p.mark], at: plan(p.x, p.z),
      message: p.mark + ': no supporting worktop at the modeled mounting level', rule: 'Worktop support and placement' });
    else if (Object.entries(runOffsets(p, run)).some(([key, value]) => !['s', 't'].includes(key) && value < -.05))
      out.push({ id: 'worktop-edge:' + p.id, kind: 'geometry', severity: 'warning', marks: [p.mark], at: plan(p.x, p.z),
        message: p.mark + ': overall footprint extends beyond its worktop', rule: 'Overall footprint containment; manufacturer cut-out still unconfirmed' });
  }
  return out;
}
export function applianceSchedule(studioCtx: StudioContext, studio: Studio | undefined, pieces: readonly PlacedPiece[]): Table | undefined {
  const rows: string[][] = [], holes = worktopHoles(studioCtx, pieces);
  // Its hole in the worktop, as the cutting list has it; the maker's template decides.
  const holeOf = (mark: string) => { const cut = holes.find(hole => hole.mark === mark); return cut ? cutoutWords(cut) + ': ' + TEMPLATE_DECIDES + '. ' : ''; };
  for (const p of pieces) {
    if (worktopFixture(p)) {
      const run = fixtureRun(studioCtx, p, pieces), gaps = run && runOffsets(p, run);
      rows.push([p.mark + ' ' + pieceName(studioCtx, p), mm(p.design.w) + ' W × ' + mm(p.design.d) + ' D overall; model H ' + mm(p.design.h),
        fixturePosition(studioCtx, studio, p, pieces).join('; ') + '; mounting FFL ' + mm(p.y),
        gaps ? 'Worktop edge gaps L/R/back/front: ' + [gaps.left, gaps.right, gaps.back, gaps.front].map(mm).join('/') : 'No supporting worktop',
        holeOf(p.mark) + 'UNCONFIRMED: fixings and edge clearances']);
    }
    for (const a of applianceAllocations(studioCtx, p)) rows.push([a.reference + ' ' + a.name,
      mm(a.width) + ' W × ' + mm(a.height) + ' H allocation; carcass clear D ' + mm(a.depth),
      'In ' + p.mark + ': left ' + mm(a.x) + '; bottom FFL ' + mm(p.y + a.y),
      'Housing ' + mm(p.design.w) + ' W × ' + mm(p.design.h) + ' H × ' + mm(p.design.d) + ' D',
      holeOf(a.reference) + 'UNCONFIRMED: actual appliance, niche, ventilation and services']);
  }
  return rows.length ? { columns: ['Reference / item', 'Modeled dimensions (mm)', 'Setting out (mm)', 'Surrounding geometry (mm)', 'Manufacturer installation data'],
    numeric: [], rows, notes: ['CL = centre line. Wall left is the left finished end seen in that wall elevation. FFL = finished floor.',
      'Overall sizes, modeled allocations and worktop edge gaps are not manufacturer niche sizes. Cut-outs are the usual ones for these sizes: do not cut until the maker\'s template confirms them.'] } : undefined;
}
