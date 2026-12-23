import { bayContents, bayWeights } from '../../../design/domain/wardrobe/bays';
import { unitAxes } from '../../../basics/domain/geometry/turned';
import type { WardrobeShape } from '../../../design/domain/wardrobe/shape/outline';
import type { PanelStockDesign } from '../../../furniture/domain/wardrobe/carcass';
import { installationKind, isFixture, kitchenUnit, isCoverUnit } from '../../../design/domain/kitchen/kitchen-units';
import { worktopThickness } from '../../../catalogue/domain/materials/configured-materials';
import { RUN_TOLERANCE } from '../../../furniture/domain/kitchen/kitchen-runs';
import { endPanelWidthOf, sidePanelThickness } from '../../../furniture/domain/kitchen/panel-values';
import { cornerCabinetWidths, cornerReturnSides } from '../../../furniture/domain/kitchen/corner-widths';
import type { EditorDesign, EditorItem } from '../../../design/domain/wardrobe/editor-design';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
interface PanelState extends PanelStockDesign {
  w: number; h: number; d: number; product?: 'kitchen' | undefined; unit?: EditorDesign['unit'];
  n?: number | undefined; secs?: readonly (readonly EditorItem[])[] | undefined;
  leftPanelThickness?: number | undefined; rightPanelThickness?: number | undefined;
  endPanelSides?: (-1 | 1)[] | undefined;
  endPanelThickness?: number | undefined; cornerStrip?: number | undefined; shape?: WardrobeShape | undefined;
}
export interface PanelPose<S extends PanelState = PanelState> {
  id: number | string; x: number; y?: number | undefined; z: number; angle: number; state: S;
}
/** A piece as an installation is planned over it: its place, and its whole design. */
export type InstallationPose = PanelPose<EditorDesign>;
const EPS = 1e-7;
const solid = (p: PanelPose) => !isFixture(p.state);

function cornerClosed(studioCtx: StudioContext, box: PanelPose, others: readonly PanelPose[], side: -1 | 1) {
  const widths = cornerCabinetWidths(studioCtx, box, others), edge = side < 0 ? widths[0] : widths.at(-1);
  return Boolean(edge?.covered || edge?.strip || cornerReturnSides(studioCtx, box, others).includes(side));
}

function sideOccupiedWithin(box: PanelPose, others: readonly PanelPose[], side: -1 | 1, tolerance: number) {
  const { u, v } = unitAxes(box.angle), x = box.x + u.x * side * box.state.w / 2, z = box.z + u.z * side * box.state.w / 2;
  return others.some(other => {
    if (other.id === box.id || !solid(other) || (other.y ?? 0) >= (box.y ?? 0) + box.state.h - EPS
      || (other.y ?? 0) + other.state.h <= (box.y ?? 0) + EPS) return false;
    const axes = unitAxes(other.angle);
    // Clip the complete side segment against the neighbour's footprint; sampling misses narrow returns.
    let lo = -box.state.d / 2, hi = box.state.d / 2;
    for (const [axis, half] of [[axes.u, other.state.w / 2 + tolerance], [axes.v, other.state.d / 2]] as const) {
      const origin = (x - other.x) * axis.x + (z - other.z) * axis.z, dir = v.x * axis.x + v.z * axis.z;
      if (Math.abs(dir) < EPS) { if (Math.abs(origin) > half + EPS) return false; }
      else {
        const a = (-half - origin) / dir, b = (half - origin) / dir;
        lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b));
      }
    }
    return hi - lo > EPS;
  });
}

/** The heights along a side that no neighbour covers, bottom to top, in scene centimetres. A floor unit under a worktop
 * covers the side up to the worktop's top, so a panel beside it stands on the worktop. Stretches under 1 cm are left out. */
function freeStretches(studioCtx: StudioContext, box: PanelPose, others: readonly PanelPose[], side: -1 | 1, tolerance: number) {
  const bottom = box.y ?? 0, top = bottom + box.state.h;
  const covered = others.filter(other => other.id !== box.id && sideOccupiedWithin(box, [other], side, tolerance)).map(other => {
    const y = other.y ?? 0, worktop = Math.abs(y) < .5 && kitchenUnit(other.state.unit).worktop ? worktopThickness(studioCtx, other.state) : 0;
    return [y, y + other.state.h + worktop] as const;
  }).sort((a, b) => a[0] - b[0]);
  const free: [number, number][] = [];
  let at = bottom;
  for (const [from, to] of covered) { if (from > at) free.push([at, Math.min(from, top)]); at = Math.max(at, to); }
  if (at < top) free.push([at, top]);
  return free.filter(([from, to]) => to - from >= 1);
}

/** The heights of a side that nothing stands within `tolerance` of, the ones a corner's strip or return closes left out. */
export const uncoveredHeights = (studioCtx: StudioContext, box: PanelPose, others: readonly PanelPose[], side: -1 | 1, tolerance: number) =>
  cornerClosed(studioCtx, box, others, side) ? [] : freeStretches(studioCtx, box, others, side, tolerance);

/** The free stretch a side panel covers: the whole side when nothing touches it, else the tallest stretch left open
 * (beside a base unit, from the worktop up). Undefined when neighbours cover the whole side. */
export function sidePanelStretch(studioCtx: StudioContext, box: PanelPose, others: readonly PanelPose[], side: -1 | 1, tolerance = .05) {
  return freeStretches(studioCtx, box, others, side, tolerance).sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]))[0];
}

/** An end panel's design over part of its owner's side, `from` to `to` (scene heights): a shaped top is kept only
 * when the stretch reaches the owner's top, measured from the panel's own foot. */
function stretchPanelDesign<S extends PanelState>(studioCtx: StudioContext, box: PanelPose<S>, side: -1 | 1, width: number, [from, to]: readonly [number, number]) {
  const design = endPanelDesign(studioCtx, box.state, side, width), lift = from - (box.y ?? 0);
  if (lift < EPS && to >= (box.y ?? 0) + box.state.h - EPS) return design;
  const reachesTop = to >= (box.y ?? 0) + box.state.h - EPS, shape = reachesTop && design.shape ? { ...design.shape,
    top: design.shape.top.map(q => ({ ...q, y: q.y - lift })), back: design.shape.back?.map(y => y - lift) } : undefined;
  return { ...design, h: reachesTop ? design.h - lift : to - from, shape };
}

/** A pane is as thick as its width: it keeps none of the values that size a unit's panels or grille. */
function withoutPaneValues(construction: PanelState['construction']) {
  if (!construction) return construction;
  const { endPanelThicknessMm: _panel, ventGrilleWidthMm: _width, ventGrilleHeightMm: _height, ...rest } = construction;
  return Object.keys(rest).length ? rest : undefined;
}

/** A vertical extension inherits the source's finishes and construction, with the side's actual roof profile.
 * Stored cabinet dimensions stay intact: this board occupies an additional, separately dimensioned width. */
export function endPanelDesign<S extends PanelState>(studioCtx: StudioContext, source: S, side: -1 | 1, width = sidePanelThickness(studioCtx, source, side) || endPanelWidthOf(studioCtx, source)) {
  const from = structuredClone(source), construction = withoutPaneValues(from.construction), top = from.shape?.top, at = side < 0 ? 0 : (top?.length ?? 1) - 1;
  const front = top?.[at]?.y ?? from.h, back = from.shape?.back?.[at] ?? front;
  const shape: WardrobeShape | undefined = top ? { template: 'custom', top: [{ x: 0, y: front }, { x: width, y: front }], back: [back, back] } : undefined;
  return { ...from, construction, product: 'kitchen' as const, unit: 'end-panel' as const, unitType: undefined, w: width, h: Math.max(front, back), n: 1,
    wt: bayWeights(), secs: bayContents(), dividers: [], doors: 'none' as const,
    shape, leftPanelThickness: undefined, rightPanelThickness: undefined, endPanelThickness: undefined,
    endPanelSides: undefined, cornerStrip: undefined, ventilationWidth: undefined, ventilationHeight: undefined, fridgeSplit: undefined };
}

/** Is the complete run end occupied by another unit? Exact footprint tests, with only numerical tolerance.
 * A real end panel or a perpendicular corner strip already closes that end and prevents double counting. */
export function exposedEnd(studioCtx: StudioContext, box: PanelPose, others: readonly PanelPose[], side: -1 | 1) {
  if (cornerClosed(studioCtx, box, others, side)) return false;
  return !sideOccupiedWithin(box, others, side, RUN_TOLERANCE);
}

/** Derived physical panels: never saved as duplicate cabinets, always rebuilt from the same owner settings.
 * Negative ids are reserved for these derived parts. Cabinet ids in a saved scene are positive. */
export function automaticEndPanels<S extends PanelState>(studioCtx: StudioContext, boxes: readonly PanelPose<S>[]) {
  return boxes.flatMap(box => {
    if (Number(box.id) < 0 || !Number.isFinite(Number(box.id)) || box.state.product !== 'kitchen' || isFixture(box.state) || installationKind(box.state)) return [];
    const isCover = isCoverUnit(box.state);
    const { u } = unitAxes(box.angle);
    return ([-1, 1] as const).flatMap(side => {
      const explicit = side < 0 ? box.state.leftPanelThickness : box.state.rightPanelThickness;
      if (isCover && (explicit === undefined || explicit <= 0)) return [];
      const width = sidePanelThickness(studioCtx, box.state, side);
      if (width <= 0 || cornerClosed(studioCtx, box, boxes, side) || explicitSidePanel(box, boxes, side)) return [];
      const whole = [box.y ?? 0, (box.y ?? 0) + box.state.h] as const;
      const stretch = sidePanelStretch(studioCtx, box, boxes, side) ?? (box.state.endPanelSides?.includes(side) ? whole : undefined);
      if (!stretch) return [];
      const hasExplicitSide = explicit !== undefined;
      const configured = hasExplicitSide || box.state.endPanelThickness !== undefined;
      return [{
        id: -Number(box.id) * 4 - (side > 0 ? 1 : 0), ownerId: box.id, side, name: 'End/Separator pane',
        x: box.x + u.x * side * (box.state.w + width) / 2, y: stretch[0],
        z: box.z + u.z * side * (box.state.w + width) / 2, angle: box.angle,
        state: { ...stretchPanelDesign(studioCtx, box, side, width, stretch), ...(configured ? { endPanelThickness: width } : {}) },
      }];
    });
  });
}


/** An explicit board remains a cabinet entity; do not draw a second attached board in the same place. */
function explicitSidePanel(box: PanelPose, boxes: readonly PanelPose[], side: -1 | 1) {
  const { u, v } = unitAxes(box.angle);
  return boxes.some(p => p.id !== box.id && installationKind(p.state) === 'end-panel'
    && Math.abs(Math.sin((p.angle - box.angle) * Math.PI / 180)) < EPS
    && Math.abs((p.x - box.x) * u.x + (p.z - box.z) * u.z - side * (box.state.w + p.state.w) / 2) < EPS
    && Math.abs((p.x - box.x) * v.x + (p.z - box.z) * v.z - (p.state.d - box.state.d) / 2) < EPS
    && (p.y ?? 0) <= (box.y ?? 0) + EPS && (p.y ?? 0) + p.state.h >= (box.y ?? 0) + box.state.h - EPS);
}

/** Called at a committed scene boundary, never by a renderer or collision preview. */
export function rememberEndPanels(studioCtx: StudioContext, boxes: readonly PanelPose[]) {
  const parts = automaticEndPanels(studioCtx, boxes);
  for (const box of boxes) {
    if (isCoverUnit(box.state)) {
      delete box.state.endPanelSides;
      if (box.state.leftPanelThickness === undefined || cornerClosed(studioCtx, box, boxes, -1) || !sidePanelStretch(studioCtx, box, boxes, -1)) {
        delete box.state.leftPanelThickness;
      }
      if (box.state.rightPanelThickness === undefined || cornerClosed(studioCtx, box, boxes, 1) || !sidePanelStretch(studioCtx, box, boxes, 1)) {
        delete box.state.rightPanelThickness;
      }
      continue;
    }
    const closedSide = (studioCtx: StudioContext, side: -1 | 1) => cornerClosed(studioCtx, box, boxes, side)
      || !sidePanelStretch(studioCtx, box, boxes, side) && !box.state.endPanelSides?.includes(side);
    if (closedSide(studioCtx, -1) && box.state.leftPanelThickness !== undefined) delete box.state.leftPanelThickness;
    if (closedSide(studioCtx, 1) && box.state.rightPanelThickness !== undefined) delete box.state.rightPanelThickness;
    const open = (box.state.endPanelSides ?? []).filter(side => sidePanelThickness(studioCtx, box.state, side) > 0 && !cornerClosed(studioCtx, box, boxes, side) && !sideOccupiedWithin(box, boxes, side, .05));
    const active = parts.filter(p => p.ownerId === box.id && sidePanelThickness(studioCtx, box.state, p.side) > 0).map(p => p.side);
    const sides = [...new Set([...open, ...active])].sort();
    if (sides.length) box.state.endPanelSides = sides;
    else delete box.state.endPanelSides;
  }
}
