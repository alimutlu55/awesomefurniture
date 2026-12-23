import { MAX_BAYS } from '../../../design/domain/wardrobe/bays';
import { fillRoom, layoutSketch, openBays, ownThickness, type PlacedCell, sketchBays, sketchGeometry, sketchInterior, splitRect } from './sketch-layout';
import type { LeafSettings } from '../../../design/domain/wardrobe/front-settings';
import { horizontalDividerOrdinate, plinthOf, wardrobePanelThickness, wardrobeShelfThickness } from '../wardrobe/carcass';
import type { OffersFitting } from '../wardrobe/fitting-offer';
import { findDecor, isMirror, type BoardDecorSKU } from '../../../catalogue/domain/materials/decor-catalog';
import { createInitialDesign } from '../wardrobe/default-design';
import { cabinetOpenings, cabinetDoorLeaves, doorJoinAcross, type DoorOpening } from '../wardrobe/door-layout';
import { slides } from '../wardrobe/sliding-doors';
import { groupOpenings, joinsWithin } from '../wardrobe/door-groups';
import { leafKey, savedFronts } from '../wardrobe/front-styles';
import type { EditorDesign, EditorDivider, EditorItem } from '../../../design/domain/wardrobe/editor-design';
import type { SketchLeaf } from './sketch-rules';
import { evenFills, placedBoard, spaceItems, type DrawerFill } from './sketch-fittings';
import { isSplit, mm } from '../../../design/domain/sketch/sketch';
import type { Sketch, SketchCell, SketchGlass, SketchNode, SketchRect } from '../../../design/domain/sketch/sketch';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * A sketch as a design: the bays its full-height uprights make, the boards inside each bay as the carcass's own
 * dividers, each space's fittings, and its doors as the fronts' per-opening settings. The design keeps everything
 * else of `base` (materials, front style, handle, what it holds), so a sketch can redraw a piece without losing them.
 * Whole millimetres; the bays close exactly on the outer width (sectionWidths).
 */
export function sketchToDesign(
  studioCtx: StudioContext,
  s: Sketch,
  offersFitting: OffersFitting,
  base: EditorDesign = createInitialDesign(),
  materials: readonly BoardDecorSKU[],
): { design: EditorDesign; leaves: SketchLeaf[] } {
  const panel = wardrobePanelThickness(studioCtx, base), shelf = wardrobeShelfThickness(studioCtx, base);
  const bays = sketchBays(s, panel), widths = bays.map(b => mm(b.x1 - b.x0));
  const { H } = sketchInterior(s, panel, plinthOf(base));
  const { leaves: _leaves, ...kept } = base.fronts ?? {}, keptFronts = { ...kept, ...definedOnly(s.fronts) };
  const design: EditorDesign = {
    ...base, w: s.w, h: s.h, d: s.d, n: bays.length,
    wt: [...widths.map(w => Math.round(w * 10)), ...Array(Math.max(0, MAX_BAYS - bays.length)).fill(100)],
    secs: Array.from({ length: Math.max(MAX_BAYS, bays.length) }, () => []), dividers: [], shape: undefined, proposal: null,
    openFloors: openBays(s, panel, plinthOf(base)),
    doors: 'none', fronts: savedFronts(studioCtx, keptFronts, base),
  };
  // The frame's corners are the sketch's (its method is set by the command that builds it, sketch-commands.ts).
  if (s.corners) design.corners = s.corners; else delete design.corners;
  const rules = sketchGeometry(studioCtx, design), fills: DrawerFill[] = [];
  bays.forEach((bay, i) => {
    const put = (fill: SketchCell['fill'], items: readonly EditorItem[]) => {
      design.secs[i]!.push(...items);
      if (fill === 'drawers') fills.push({ bay: i, items });
    };
    const at = (x: number) => mm(x - bay.x0);
    const visit = (node: SketchNode, rect: SketchRect) => {
      const local = { x0: at(rect.x0), x1: at(rect.x1), y0: rect.y0, y1: rect.y1 };
      if (!isSplit(node)) {
        // Its fills in its room (fillRoom): under a rounded corner, up to where the corner starts to curve.
        const room = fillRoom(s, rect, panel, plinthOf(base));
        put(node.fill, spaceItems(studioCtx, design, rules, node, room, { ...local, y1: room.y1 }, offersFitting, local.y1));
        if (node.fill === 'fittings') {
          design.dividers.push(...(node.boards ?? []).map(b => placedBoard(b, i, local)));
          for (const sub of node.rooms ?? []) {
            const subWorld: SketchRect = { x0: mm(rect.x0 + sub.rect.x0), x1: mm(rect.x0 + sub.rect.x1), y0: mm(rect.y0 + sub.rect.y0), y1: mm(rect.y0 + sub.rect.y1) };
            const subLocal: SketchRect = { x0: mm(local.x0 + sub.rect.x0), x1: mm(local.x0 + sub.rect.x1), y0: mm(local.y0 + sub.rect.y0), y1: mm(local.y0 + sub.rect.y1) };
            const subFill = fillRoom(s, subWorld, panel, plinthOf(base));
            const subCell = { fill: sub.fill, front: 'open' as const, ...(sub.count !== undefined ? { count: sub.count } : {}), ...(sub.items ? { items: sub.items } : {}) };
            put(sub.fill, spaceItems(studioCtx, design, rules, subCell, subFill, { ...subLocal, y1: subFill.y1 }, offersFitting, subLocal.y1));
          }
        }
        return;
      }
      const own = ownThickness(node), across = own ?? shelf;
      const divider: EditorDivider = node.axis === 'h'
        ? { i, orientation: 'horizontal', x0: local.x0, x1: local.x1, y: Math.round(horizontalDividerOrdinate(node.at - across / 2) * 100) / 100, area: local,
          ...(own === undefined ? {} : { thicknessMm: node.thicknessMm }) }
        : { i, orientation: 'vertical', x: at(node.at), y0: local.y0, y1: local.y1, area: local, want: local.y1, roofFit: local.y1 >= H - 1e-6 };
      design.dividers.push(divider);
      const [a, b] = splitRect(rect, node.axis, node.at, node.axis === 'h' ? across : panel);
      visit(node.a, a);
      visit(node.b, b);
    };
    visit(bay.node, { x0: bay.x0, x1: bay.x1, y0: 0, y1: H });
  });
  const leaves = hangFronts(studioCtx, s, design, base.doors === 'glass' ? 'glass' : 'hinged', materials);
  // Sliding doors run across the whole front, over every space: they stay until a space is given a door of its own.
  if (!leaves.length && slides(base)) design.doors = base.doors;
  // With its doors on, it is known which drawers show their fronts over the carcass: those are made equal.
  design.secs = evenFills(studioCtx, design, fills);
  return { design, leaves };
}

/** The doors: on when any space closes, then each opening set to the space it covers (none, one leaf hinged as drawn,
 * or a pair). Returns the leaves as hung, each with its space, for the leaf-size rule. */
function hangFronts(studioCtx: StudioContext, s: Sketch, design: EditorDesign, doors: EditorDesign['doors'], materials: readonly BoardDecorSKU[]): SketchLeaf[] {
  const panel = wardrobePanelThickness(studioCtx, design), shelf = wardrobeShelfThickness(studioCtx, design);
  const plinth = plinthOf(design), cells = layoutSketch(s, panel, shelf, plinth).cells;
  if (cells.every(c => c.cell.front === 'open')) return [];
  design.doors = doors;
  // A door drawn on a space hangs on hinges: the piece's sliding doors, were there any, are gone.
  if (design.fronts?.sliding) { const { sliding: _sliding, ...hinged } = design.fronts; design.fronts = hinged; }
  const widths = sketchGeometry(studioCtx, design).widths(), interior = sketchInterior(s, panel, plinth), floor = interior.floor + panel, top = interior.H;
  const leaves: Record<string, LeafSettings> = {}, owner = new Map<string, PlacedCell>(), shared = new Map<string, DoorOpening[]>();
  for (const opening of cabinetOpenings(studioCtx, design, widths)) {
    const cell = coveredCell(cells, (opening.x0 + opening.x1) / 2 - panel, opening.y0 - floor, Math.min(opening.y1 - floor, top));
    if (!cell) continue;
    const key = leafKey(opening.bay, opening.row), { front, hinge, glass, hung } = cell.cell, decor = glass && glassDecor(glass, materials);
    owner.set(key, cell);
    leaves[key] = front === 'open' ? { leaves: 0 } : { ...hung?.door, leaves: front === 'pair' ? 2 : 1, ...(front === 'door' && hinge ? { hinge } : {}), ...(decor ? { decor } : {}) };
    if (front !== 'open') for (const [k, own] of Object.entries(hung?.leaves ?? {})) leaves[`${key}.${k}`] = own;
    if (front !== 'open' && cell.cell.shared) shared.set(cell.cell.shared, [...shared.get(cell.cell.shared) ?? [], opening]);
  }
  // One door over several spaces: its openings joined, as the door stretched over them in the editor is (door-groups.ts).
  const across = doorJoinAcross(studioCtx, design);
  for (const members of shared.values()) {
    for (const o of members) {
      const join = joinsWithin(members, o, across), key = leafKey(o.bay, o.row);
      if (join.length) leaves[key] = { ...leaves[key], join };
    }
    // Its settings stay with its first opening, the one that names it.
    for (const door of groupOpenings(members, leaves, across)) for (const o of door.openings) {
      const key = leafKey(o.bay, o.row), { leaves: n, hinge, join } = leaves[key]!;
      if (key === leafKey(door.bay, door.row)) continue;
      leaves[key] = { ...(n !== undefined ? { leaves: n } : {}), ...(hinge ? { hinge } : {}), ...(join ? { join } : {}) };
      for (const k of Object.keys(leaves)) if (k.startsWith(key + '.') && k !== key) delete leaves[k];
    }
  }
  design.fronts = savedFronts(studioCtx, { ...design.fronts, leaves }, design);
  return cabinetDoorLeaves(studioCtx, design, widths).flatMap(l => {
    const cell = owner.get(leafKey(l.bay, l.row));
    return cell ? [{ path: cell.path, x0: l.x0, x1: l.x1, y0: l.y0, y1: Number.isFinite(l.y1) ? l.y1 : s.h, bay: l.bay, row: l.row }] : [];
  });
}

/** The decor a glazed or mirrored door takes: the first glass (or mirror, `isMirror`) front among `items`, the business's
 * offered materials; never found by name. */
export function glassDecor(kind: SketchGlass, items: readonly BoardDecorSKU[]): string | undefined {
  const fronts = items.filter(d => d.category === 'glass_mirror' && d.allowedZones.includes('fronts'));
  return fronts.find(d => isMirror(d) === (kind === 'mirror'))?.id;
}
/** The kind of a glass or mirror decor, the other way round. */
export const glassKind = (studioCtx: StudioContext, decor: string | undefined): SketchGlass | undefined => {
  const d = decor ? findDecor(studioCtx, decor) : undefined;
  return d?.category === 'glass_mirror' ? (isMirror(d) ? 'mirror' : 'glass') : undefined;
};
const definedOnly = <T extends object>(o: T | undefined): Partial<T> => Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => v !== undefined)) as Partial<T>;

/** The space an opening covers: the one under its middle that shares most of its height. */
function coveredCell(cells: readonly PlacedCell[], x: number, y0: number, y1: number): PlacedCell | undefined {
  let best: PlacedCell | undefined, most = 0;
  for (const c of cells) {
    if (x < c.rect.x0 || x > c.rect.x1) continue;
    const overlap = Math.min(y1, c.rect.y1) - Math.max(y0, c.rect.y0);
    if (overlap > most) { best = c; most = overlap; }
  }
  return best;
}
