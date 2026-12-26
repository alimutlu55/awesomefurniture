import { modelRevision } from '../../../build/domain/model-revision';
import { cornerJointFindings } from './corner-joint-findings';
import type { DrawingInput, PlacedPiece } from '../../../furniture/domain/placed-piece';
import { pieceBoards } from '../../../furniture/domain/boards/piece-boards';
import { derivingOnce } from '../../../kit/domain/drawings/derive-once';
import type { SlidingRemedy } from '../../../furniture/domain/geometry/wardrobe-rules/sliding-access';
import { makePlacedPiece } from '../../../build/domain/make-parts';
import { installationSolid, localSolid } from '../../../furniture/domain/kitchen/installation-parts';
import { createCabinetGeometry } from '../../../layout/domain/geometry/cabinet-geometry.js';
import { studioObstacles } from '../../../layout/domain/pieces/room-things';
import { piecefronts } from '../../../furniture/domain/drawings/fronts';
import { ventilationGrille } from '../../../furniture/domain/kitchen/ventilation';
import { cornerFaceStrips, cornerFaceWidths } from '../../../furniture/domain/boards/corner-widths';
import { installationKind } from '../../../design/domain/kitchen/kitchen-units';
/**
 * The checks a design must pass before its drawings are issued for manufacture, kept apart from the code that draws
 * them: what the drawings show is checked against the model, not against itself. A critical finding means the set
 * must not be used to cut or order anything; the export then fails closed (the sheets say NOT FOR MANUFACTURE and list
 * why). Warnings are for review and do not block. Plain data; lengths in the model's centimetres, messages in mm.
 */
import type { Studio } from '../../../design/domain/studio/studio';
import { roomHeight } from '../../../design/domain/studio/studio';
import { createWardrobeGeometry } from '../../../furniture/domain/geometry/wardrobe-geometry.js';
import { wardrobePanelThickness } from '../../../furniture/domain/wardrobe/carcass';
import { depthSlopeOf } from '../../../furniture/domain/wardrobe/shape/depth-shape';
import { wallStripsOf } from '../../../furniture/domain/wardrobe/wall-strips';
import { topReach } from '../../../furniture/domain/wardrobe/top-reach';
import { mm, type Table } from '../../../basics/domain/drawings/drawing';
import { pieceTop } from './checks';
import { placedOnce, wallGeometry } from '../../../layout/domain/room-pieces';
import { cuttingList } from '../../../build/domain/drawings/cutting-list';
import { RULES, type Rule } from './manufacturing-rules/index';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
export type FindingArea = 'geometry' | 'assembly' | 'drawing' | 'export';
/** What a rule finds that more partitions clear: a shelf longer than its board spans, a door wider than its leaves may be, a
 * leaf with no side to open on under a slope. */
export type PartitionClears = 'shelf-span' | 'leaf-width' | 'overhead';
export interface ManufacturingFinding {
  readonly id: string;
  readonly severity: 'critical' | 'warning';
  readonly area: FindingArea;
  /** The pieces it is about, by their marks on the drawings. */
  readonly marks: readonly string[];
  readonly message: string;
  readonly rule: string;
  /** For an engineering rule: the limit it holds the design to and what the design measures, in mm. */
  readonly limit?: number;
  readonly measured?: number;
  /** For an engineering rule: the change that clears it, as a short label ("Add a partition"). */
  readonly fix?: string;
  /** More partitions clear it: what they clear, and whether that is the change `fix` names or another beside it (a thicker board). */
  readonly partition?: { readonly clears: PartitionClears; readonly only: boolean };
  /** For an engineering rule: the part it is on, by piece mark and the board's index in `pieceBoards`. */
  readonly at?: { readonly mark: string; readonly board?: number };
  /** A pull-out behind sliding doors that does not open all the way: which one, and the changes that free it, best first
   * (geometry/wardrobe-rules/sliding-access.ts), for the editor to apply. */
  readonly sliding?: { readonly bay: number; readonly item: number; readonly remedies: readonly SlidingRemedy[] };
  /** A door that meets something: the whole degrees it opens first. */
  readonly opens?: number;
  /** The door that opens hung on its other side: its key (front-styles.ts leafKey), and that side. */
  readonly hang?: { readonly leaf: string; readonly side: 'left' | 'right' };
  /** The size (cm) that clears it, where the fix is resizing the piece (a deeper wardrobe for hangers). */
  readonly resize?: { readonly d: number };
  /** The filler strip (cm) that clears it, on the side of the piece it goes on (wardrobe/wall-strips.ts). */
  readonly strip?: { readonly side: 'left' | 'right'; readonly width: number };
}
export interface ManufacturingValidation {
  /** No critical finding: the set may be issued for manufacture. */
  readonly ready: boolean;
  /** The model revision the set was checked against: drawings and lists made from another revision are stale. */
  readonly revision: string;
  readonly findings: readonly ManufacturingFinding[];
}

/** Less than this is a touch, a joint or a rounding difference, not a clash or a mismatch. Centimetres. */
const TOUCH = .05;
/** Within this, two lengths that must add up do (half a millimetre). */
const EXACT = .05;

const finite = (...values: number[]) => values.every(v => Number.isFinite(v));

/** Pieces in the same place, taller than their room, or with a size that is not a real length. */
function geometryFindings(studioCtx: StudioContext, studio: Studio | undefined, pieces: readonly PlacedPiece[]): ManufacturingFinding[] {
  const out: ManufacturingFinding[] = [];
  const walls = createCabinetGeometry(studioCtx, () => [], () => studioObstacles(studioCtx, studio));
  for (const p of pieces) {
    if (p.id < 0 && walls.cabinetCollides(installationSolid(studioCtx, { ...p, state: p.design }))) out.push({
      id: 'panel-room:' + p.mark, severity: 'critical', area: 'geometry', marks: [p.mark],
      message: p.mark + ': the attached end pane intersects the room', rule: 'Reserve the finish panel thickness in the installed run' });
    const { w, h, d } = p.design;
    if (!finite(w, h, d, p.x, p.y, p.z, p.angle) || w <= 0 || h <= 0 || d <= 0)
      out.push({ id: 'size:' + p.mark, severity: 'critical', area: 'geometry', marks: [p.mark], message: p.mark + ' has no valid size or position', rule: 'Every size is a positive length' });
  }
  const poses = new Map(pieces.map(p => [p.id, { ...p, state: p.design }]));
  const solids = new Map(pieces.map(p => [p.id, installationSolid(studioCtx, poses.get(p.id)!)]));
  const fronts = new Map(pieces.map(p => [p.id, pieceBoards(studioCtx, p, pieces).filter(b => b.z0 >= p.design.d - 1e-7)
    .map(b => localSolid(poses.get(p.id)!, b))]));
  pieces.forEach((a, k) => pieces.slice(k + 1).forEach(b => {
    const sa = solids.get(a.id)!, sb = solids.get(b.id)!;
    const frontHit = installationKind(a.design) && fronts.get(b.id)!.some(f => walls.cabinetOverlaps(sa, f))
      || installationKind(b.design) && fronts.get(a.id)!.some(f => walls.cabinetOverlaps(sb, f));
    if (walls.cabinetOverlaps(sa, sb) || frontHit) out.push({ id: 'clash:' + a.mark + ':' + b.mark, severity: 'critical', area: 'geometry', marks: [a.mark, b.mark],
      message: a.mark + ' and ' + b.mark + ' are in the same place', rule: 'No two pieces may intersect; touching is allowed' });
  }));
  for (const p of pieces) {
    const w = p.wall ? studio?.walls.find(x => x.id === p.wall) : undefined, limit = w?.height ?? (studio ? roomHeight(studio) : Infinity);
    const over = pieceTop(studioCtx, p) - limit;
    if (over > TOUCH) out.push({ id: 'tall:' + p.mark, severity: 'critical', area: 'geometry', marks: [p.mark],
      message: p.mark + ' is ' + mm(over) + ' mm taller than the room', rule: 'A piece fits under the ceiling' });
    const g = w && studio && wallGeometry(studio, w);
    if (g) {
      const past = Math.max(g.face.start - p.lo, p.hi - g.face.end);
      if (past > .5) out.push({ id: 'past:' + p.mark, severity: 'warning', area: 'geometry', marks: [p.mark],
        message: p.mark + ' runs ' + mm(past) + ' mm past the end of its wall', rule: 'Confirm an open end or a return' });
    }
  }
  return out;
}

/** Every board a real board inside its piece; a wardrobe's bays and boards adding up to its width; fittings that fit. */
function assemblyFindings(studioCtx: StudioContext, pieces: readonly PlacedPiece[]): ManufacturingFinding[] {
  const out: ManufacturingFinding[] = [];
  for (const p of pieces) {
    if (p.fixture) continue;
    // Its filler strips stand outside it, in the gaps they close, and its own top past its sides as far as it was set to.
    const { side } = topReach(studioCtx, p.design);
    const boards = pieceBoards(studioCtx, p, pieces), { w, h } = p.design, { left = 0, right = 0, top = 0 } = wallStripsOf(p.design);
    const shape = p.design.shape;
    const depthSlope = depthSlopeOf(shape, p.design.d, wardrobePanelThickness(studioCtx, p.design));
    if (depthSlope.kind === 'compound') out.push({ id: 'compound-roof:' + p.mark, severity: 'critical', area: 'assembly', marks: [p.mark],
      message: p.mark + ': compound two-axis roof variation has no complete stock and machining model',
      rule: 'Every roof surface must be represented by the construction before manufacture', limit: 0, measured: Math.round(depthSlope.maxDiffCm * 10) });
    boards.forEach((b, i) => {
      const { length, width, thickness } = b.cut;
      if (!finite(length, width, thickness, b.x0, b.x1, b.y0, b.y1) || length < .1 || width < .1 || thickness < .1)
        out.push({ id: 'board:' + p.mark + ':' + i, severity: 'critical', area: 'assembly', marks: [p.mark],
          message: p.mark + ' ' + b.name + ' has no real cutting size', rule: 'Every board has a length, width and thickness' });
      else if (b.x0 < -(b.strip ? left : b.role === 'top' ? side : 0) - TOUCH || b.x1 > w + (b.strip ? right : b.role === 'top' ? side : 0) + TOUCH || b.y0 < -TOUCH || b.y1 > h + (b.strip ? top : 0) + TOUCH)
        out.push({ id: 'outside:' + p.mark + ':' + i, severity: 'critical', area: 'assembly', marks: [p.mark],
          message: p.mark + ' ' + b.name + ' reaches outside the piece (' + mm(w) + ' × ' + mm(h) + ' mm)', rule: 'Boards stay inside their assembly' });
    });
    if (piecefronts(studioCtx, p.design).invalidFridgeSplit) out.push({ id: 'fridge-split:' + p.mark, severity: 'critical', area: 'assembly', marks: [p.mark],
      message: p.mark + ': the specified fridge door split is outside its front', rule: 'Door subdivisions stay inside their actual opening' });
    if ((p.design.ventilationWidth || p.design.ventilationHeight) && !ventilationGrille(p.design))
      out.push({ id: 'vent:' + p.mark, severity: 'critical', area: 'assembly', marks: [p.mark],
        message: p.mark + ': ventilation grille needs a valid width and height inside its plinth', rule: 'Grille outer envelope fits the modeled plinth' });
    if (!installationKind(p.design)) {
      const strips = cornerFaceStrips(studioCtx, p, pieces);
      if (cornerFaceWidths(studioCtx, p, pieces).some(s => s.covered) && (!strips.length || strips.some(s => Math.abs(s.width - s.needed) > EXACT)))
        out.push({ id: 'strip:' + p.mark, severity: 'critical', area: 'assembly', marks: [p.mark],
          message: p.mark + ': the specified corner strip cannot be reserved beside a perpendicular return', rule: 'Installation allowances fit their actual geometry' });
    }
    if (installationKind(p.design)) continue;
    const rules = createWardrobeGeometry(studioCtx, () => p.design), widths = rules.widths();
    const total = widths.reduce((s, x) => s + x, 0) + (widths.length + 1) * wardrobePanelThickness(studioCtx, p.design);
    if (Math.abs(total - w) > EXACT)
      out.push({ id: 'bays:' + p.mark, severity: 'critical', area: 'assembly', marks: [p.mark],
        message: p.mark + ': bays and boards add up to ' + mm(total) + ' mm, not its ' + mm(w) + ' mm width', rule: 'Inside widths plus board thicknesses equal the outer width' });
    widths.forEach((_, i) => {
      if (!rules.sectionLayoutValid(i) || rules.overflow(i) > EXACT)
        out.push({ id: 'fit:' + p.mark + ':' + i, severity: 'critical', area: 'assembly', marks: [p.mark],
          message: p.mark + ' section ' + (i + 1) + ': fittings overlap, or reach above its top', rule: 'Fittings fit their section without intersecting' });
    });
  }
  return out;
}

/** The cutting list counts every board of every piece, once, under its mark: part by part (Make's parts), so a kitchen run's own
 * worktop and plinth (listed under the mark of a run of one unit) are not taken for the unit's boards. */
export function listFindings(studioCtx: StudioContext, pieces: readonly PlacedPiece[], list: readonly Table[]): ManufacturingFinding[] {
  const out: ManufacturingFinding[] = [], listed = new Map<string, number>(), key = (mark: string, part: string) => mark + '\u0000' + part;
  for (const row of list.flatMap(t => t.rows)) listed.set(key(row[0]!, row[1]!), (listed.get(key(row[0]!, row[1]!)) ?? 0) + Number(row[2]));
  for (const p of pieces) {
    if (p.fixture === 'sink' || p.fixture === 'hob') continue;
    const model = new Map<string, number>();
    // Make's parts, named as the cutting list names them (a styled front is `Door, Shaker 65/6`): one rule read the same way on both sides.
    for (const part of makePlacedPiece(studioCtx, p, pieces)?.parts ?? []) model.set(part.name, (model.get(part.name) ?? 0) + part.boards.length);
    for (const [part, boards] of model) {
      const count = listed.get(key(p.mark, part)) ?? 0;
      if (count !== boards) out.push({ id: 'list:' + p.mark + ':' + part, severity: 'critical', area: 'export', marks: [p.mark],
        message: 'The cutting list has ' + count + ' × ' + part + ' for ' + p.mark + '; the model has ' + boards, rule: 'Cutting list and model agree' });
    }
  }
  const marks = pieces.map(p => p.mark), twice = marks.filter((m, i) => marks.indexOf(m) !== i);
  for (const m of new Set(twice)) out.push({ id: 'mark:' + m, severity: 'critical', area: 'export', marks: [m],
    message: 'Two pieces share the mark ' + m, rule: 'Every piece has its own mark' });
  return out;
}

/**
 * Checks a design for manufacture: geometry (no clashes, under the ceiling, real sizes), assembly (real boards inside
 * each piece, bays adding up to the width, fittings that fit) and the cutting list against the model. `drawing` adds
 * findings only the paper can show (annotations that could not be placed). The engineering `rules` run after them.
 * Deterministic: the same model gives the same findings in the same order.
 */
export function validateForManufacture(studioCtx: StudioContext, input: DrawingInput, drawing: readonly ManufacturingFinding[] = [], rules: readonly Rule[] = RULES): ManufacturingValidation {
  // One pass: the cutting list and every rule read each piece's boards and Make, derived once (derive-once.ts).
  return derivingOnce(() => {
    const pieces = placedOnce(studioCtx, input);
    const findings = [...geometryFindings(studioCtx, input.studio, pieces), ...assemblyFindings(studioCtx, pieces), ...cornerJointFindings(studioCtx, pieces),
      ...listFindings(studioCtx, pieces, cuttingList(studioCtx, pieces)), ...drawing, ...rules.flatMap(rule => rule(studioCtx, input, pieces))];
    return { ready: !findings.some(f => f.severity === 'critical'), revision: modelRevision(input), findings };
  });
}
