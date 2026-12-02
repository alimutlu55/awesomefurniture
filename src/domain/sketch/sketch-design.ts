import { PANEL } from '../wardrobe/catalog.js';
import { decorCatalog } from '../materials/decor-catalog';
import { createInitialDesign } from '../wardrobe/default-design';
import { cabinetDoorAreas, cabinetDoorLeaves } from '../wardrobe/door-layout';
import { leafKey, savedFronts, type LeafSettings } from '../wardrobe/front-styles';
import type { EditorDesign, EditorDivider, EditorItem } from '../wardrobe/editor-design';
import { FILL_KIND, railKind, type SketchLeaf } from './sketch-rules';
import { SKETCH_BOARD, sketchGeometry, isSplit, layoutSketch, mm, sketchBays, sketchInterior, splitRect, type PlacedCell, type Sketch, type SketchCell, type SketchGlass, type SketchNode, type SketchRect } from './sketch';

/**
 * A sketch as a design: the bays its full-height uprights make, the boards inside each bay as the carcass's own
 * dividers, each space's fittings, and its doors as the fronts' per-opening settings. The design keeps everything
 * else of `base` (materials, front style, handle, what it holds), so a sketch can redraw a piece without losing them.
 * Whole millimetres; the bays close exactly on the outer width (sectionWidths).
 */
export function sketchToDesign(s: Sketch, base: EditorDesign = createInitialDesign()): { design: EditorDesign; leaves: SketchLeaf[] } {
  const bays = sketchBays(s), widths = bays.map(b => mm(b.x1 - b.x0));
  const { H } = sketchInterior(s);
  const { leaves: _leaves, ...kept } = base.fronts ?? {}, keptFronts = { ...kept, ...definedOnly(s.fronts) };
  const design: EditorDesign = {
    ...base, w: s.w, h: s.h, d: s.d, n: bays.length,
    wt: [...widths.map(w => Math.round(w * 10)), ...Array(Math.max(0, 6 - bays.length)).fill(100)],
    secs: Array.from({ length: Math.max(6, bays.length) }, () => []), dividers: [], shape: undefined, proposal: null,
    doors: 'none', fronts: savedFronts(keptFronts),
  };
  const rules = sketchGeometry(design);
  bays.forEach((bay, i) => {
    const at = (x: number) => mm(x - bay.x0);
    const visit = (node: SketchNode, rect: SketchRect) => {
      const local = { x0: at(rect.x0), x1: at(rect.x1), y0: rect.y0, y1: rect.y1 };
      if (!isSplit(node)) { design.secs[i]!.push(...cellItems(design, rules, node, rect, local)); return; }
      const divider: EditorDivider = node.axis === 'h'
        ? { i, orientation: 'horizontal', x0: local.x0, x1: local.x1, y: node.at, area: local }
        : { i, orientation: 'vertical', x: at(node.at), y0: local.y0, y1: local.y1, area: local, want: local.y1, roofFit: local.y1 >= H - 1e-6 };
      design.dividers.push(divider);
      const [a, b] = splitRect(rect, node.axis, node.at);
      visit(node.a, a);
      visit(node.b, b);
    };
    visit(bay.node, { x0: bay.x0, x1: bay.x1, y0: 0, y1: H });
  });
  return { design, leaves: hangFronts(s, design, base.doors === 'glass' ? 'glass' : 'hinged') };
}

type Rules = ReturnType<typeof sketchGeometry>;

/** A space's fittings, in its bay's coordinates: shelves and drawers spread evenly, or a rail the space's full height. */
function cellItems(design: EditorDesign, rules: Rules, cell: SketchCell, rect: SketchRect, local: SketchRect): EditorItem[] {
  const h = mm(local.y1 - local.y0), place = { x: local.x0, w: mm(local.x1 - local.x0) };
  if (cell.fill === 'rail') {
    const kind = railKind(design, rect);
    return kind ? [{ ...rules.newItem(kind, h), ...place, y: local.y0 }] : [];
  }
  if (cell.fill !== 'shelves' && cell.fill !== 'drawers') return [];
  const kind = FILL_KIND[cell.fill], n = Math.max(1, cell.count ?? 1);
  if (cell.fill === 'drawers') {
    // Equal drawers in whole millimetres; the top one takes what rounding leaves.
    const each = Math.floor(h * 10 / n) / 10;
    return Array.from({ length: n }, (_, k) => ({ ...rules.newItem(kind, k === n - 1 ? mm(h - each * (n - 1)) : each), ...place, y: mm(local.y0 + k * each) }));
  }
  // Shelves: n boards with n + 1 equal gaps; each shelf's slot runs from its board to the next board or the top.
  const gap = Math.floor((h - n * SKETCH_BOARD) * 10 / (n + 1)) / 10;
  return Array.from({ length: n }, (_, k) => {
    const y = mm(local.y0 + (k + 1) * gap + k * SKETCH_BOARD), top = k === n - 1 ? local.y1 : mm(y + SKETCH_BOARD + gap);
    return { ...rules.newItem(kind, mm(top - y)), ...place, y };
  });
}

/** The doors: on when any space closes, then each opening set to the space it covers (none, one leaf hinged as drawn,
 * or a pair). Returns the leaves as hung, each with its space, for the leaf-size rule. */
function hangFronts(s: Sketch, design: EditorDesign, doors: EditorDesign['doors']): SketchLeaf[] {
  const cells = layoutSketch(s).cells;
  if (cells.every(c => c.cell.front === 'open')) return [];
  design.doors = doors;
  const widths = sketchGeometry(design).widths(), floor = sketchInterior(s).floor + PANEL, top = sketchInterior(s).H;
  const leaves: Record<string, LeafSettings> = {}, owner = new Map<string, PlacedCell>();
  for (const opening of cabinetDoorAreas(design, widths)) {
    const cell = coveredCell(cells, (opening.x0 + opening.x1) / 2 - PANEL, opening.y0 - floor, Math.min(opening.y1 - floor, top));
    if (!cell) continue;
    const key = leafKey(opening.bay, opening.row), { front, hinge, glass } = cell.cell, decor = glass && glassDecor(glass);
    owner.set(key, cell);
    leaves[key] = front === 'open' ? { leaves: 0 } : { leaves: front === 'pair' ? 2 : 1, ...(front === 'door' && hinge ? { hinge } : {}), ...(decor ? { decor } : {}) };
  }
  design.fronts = savedFronts({ ...design.fronts, leaves });
  return cabinetDoorLeaves(design, widths).flatMap(l => {
    const cell = owner.get(leafKey(l.bay, l.row));
    return cell ? [{ path: cell.path, x0: l.x0, x1: l.x1, y0: l.y0, y1: Number.isFinite(l.y1) ? l.y1 : s.h }] : [];
  });
}

/** The decor a glazed or mirrored door takes: the catalogue's first glass (or mirror) front, found by its kind, never by name
 * copied here. */
export function glassDecor(kind: SketchGlass): string | undefined {
  const fronts = decorCatalog.filter(d => d.category === 'glass_mirror' && d.allowedZones.includes('fronts'));
  return fronts.find(d => /mirror/i.test(d.name) === (kind === 'mirror'))?.id;
}
/** The kind of a glass or mirror decor, the other way round. */
export const glassKind = (decor: string | undefined): SketchGlass | undefined => {
  const d = decor ? decorCatalog.find(x => x.id === decor) : undefined;
  return d?.category === 'glass_mirror' ? (/mirror/i.test(d.name) ? 'mirror' : 'glass') : undefined;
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
