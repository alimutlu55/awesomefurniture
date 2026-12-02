import { PANEL } from '../wardrobe/catalog.js';
import { cabinetDoorAreas, autoLeafCount, doorFit } from '../wardrobe/door-layout';
import { leafKey, resolveFronts } from '../wardrobe/front-styles';
import { fitting, hasTrait } from '../wardrobe/fittings';
import { isRegularShape, sectionWidths } from '../wardrobe/shape/wardrobe-shape';
import type { EditorDesign, EditorDivider } from '../wardrobe/editor-design';
import { FILL_KIND } from './sketch-rules';
import { glassKind } from './sketch-design';
import { SKETCH_VERSION, sketchGeometry, layoutSketch, mm, replaceAt, sketchInterior, type Sketch, type SketchCell, type SketchNode, type SketchRect } from './sketch';

/**
 * A design read back as a sketch, so a piece can be redrawn: its bays, the boards that cross a whole space, and what
 * each space holds. Only a design a sketch could have drawn reads back: a regular wardrobe whose boards each cross a
 * whole space and whose spaces hold one kind of fitting (shelves, drawers or one rail). Anything else says why not.
 */
export type SketchRead = { ok: true; sketch: Sketch } | { ok: false; message: string };

const E = .05;

export function designToSketch(design: EditorDesign): SketchRead {
  if (design.product || design.unit) return { ok: false, message: 'Only wardrobes and storage pieces can be redrawn as a sketch.' };
  if (!isRegularShape(design.shape)) return { ok: false, message: 'A shaped wardrobe cannot be redrawn as a sketch yet.' };
  const rules = sketchGeometry(design), widths = sectionWidths(design), { H } = sketchInterior(design);
  const bays: SketchNode[] = [];
  let origin = 0;
  for (let i = 0; i < design.n; i++) {
    const read = readBay(design, rules, i, widths[i]!, origin, H);
    if (typeof read === 'string') return { ok: false, message: read };
    bays.push(read);
    origin = mm(origin + widths[i]! + PANEL);
  }
  // The bays as a run of full-height uprights, left to right.
  let root = bays.at(-1)!, edge = mm(origin - PANEL / 2);
  for (let i = design.n - 2; i >= 0; i--) {
    edge = mm(edge - widths[i + 1]! - PANEL);
    root = { axis: 'v', at: edge, a: bays[i]!, b: root };
  }
  const sketch: Sketch = { version: SKETCH_VERSION, w: design.w, h: design.h, d: design.d, root };
  return { ok: true, sketch: readFronts(design, sketch, widths) };
}

type Rules = ReturnType<typeof sketchGeometry>;

function readBay(design: EditorDesign, rules: Rules, i: number, width: number, origin: number, H: number): SketchNode | string {
  const layout = rules.computeLayout(i), items = design.secs[i] ?? [];
  const visit = (rect: SketchRect, boards: readonly EditorDivider[]): SketchNode | string => {
    const spans = (d: EditorDivider) => d.orientation === 'horizontal'
      ? d.y !== undefined && (d.x0 ?? 0) <= rect.x0 + E && (d.x1 ?? width) >= rect.x1 - E && d.y > rect.y0 && d.y < rect.y1
      : d.x !== undefined && (d.y0 ?? 0) <= rect.y0 + E && (d.want ?? d.y1 ?? H) >= rect.y1 - E && d.x > rect.x0 && d.x < rect.x1;
    const k = boards.findIndex(spans);
    if (k < 0) {
      if (boards.some(d => inRect(d, rect))) return `A board in bay ${i + 1} stops short of the space it stands in, which a sketch cannot draw.`;
      return readCell(items, layout, rect, i);
    }
    const d = boards[k]!, rest = boards.filter((_, n) => n !== k), t = PANEL / 2;
    const axis = d.orientation === 'horizontal' ? 'h' : 'v', at = axis === 'h' ? d.y! : d.x!;
    const [ra, rb] = axis === 'h' ? [{ ...rect, y1: at - t }, { ...rect, y0: at + t }] : [{ ...rect, x1: at - t }, { ...rect, x0: at + t }];
    const a = visit(ra, rest.filter(o => inRect(o, ra))), b = visit(rb, rest.filter(o => inRect(o, rb)));
    if (typeof a === 'string') return a;
    if (typeof b === 'string') return b;
    return { axis, at: mm(axis === 'v' ? origin + at : at), a, b };
  };
  // Uprights are read in the sketch's x (origin + the bay's own); everything else in the bay's coordinates.
  const node = visit({ x0: 0, x1: width, y0: 0, y1: H }, design.dividers.filter(d => d.i === i));
  return node;
}

const inRect = (d: EditorDivider, r: SketchRect) => d.orientation === 'horizontal'
  ? d.y !== undefined && d.y > r.y0 && d.y < r.y1 && (d.x0 ?? 0) < r.x1 - E && (d.x1 ?? Infinity) > r.x0 + E
  : d.x !== undefined && d.x > r.x0 && d.x < r.x1 && (d.y0 ?? 0) < r.y1 - E && (d.y1 ?? Infinity) > r.y0 + E;

/** What one space holds, from the fittings standing in it. */
function readCell(items: EditorDesign['secs'][number], layout: ReturnType<Rules['computeLayout']>, rect: SketchRect, i: number): SketchCell | string {
  const here = items.filter((_, k) => {
    const p = layout[k];
    return p && (p.x0 + p.x1) / 2 > rect.x0 && (p.x0 + p.x1) / 2 < rect.x1 && (p.relY0 + p.relY1) / 2 > rect.y0 && (p.relY0 + p.relY1) / 2 < rect.y1;
  });
  if (!here.length) return { fill: 'empty', front: 'open' };
  const kinds = [...new Set(here.map(it => it.k))];
  if (kinds.length === 1 && kinds[0] === FILL_KIND.shelves) return { fill: 'shelves', count: here.length, front: 'open' };
  if (kinds.length === 1 && kinds[0] === FILL_KIND.drawers) return { fill: 'drawers', count: here.length, front: 'open' };
  if (here.length === 1 && hasTrait(kinds[0], 'fixedRail')) return { fill: 'rail', front: 'open' };
  return `Bay ${i + 1} holds ${kinds.map(k => fitting(k)?.name.toLowerCase() ?? k).join(' and ')} in one space, which a sketch cannot draw.`;
}

/** Each space's door, from the opening that covers it. */
function readFronts(design: EditorDesign, sketch: Sketch, widths: readonly number[]): Sketch {
  if (design.doors === 'none') return sketch;
  const cells = layoutSketch(sketch).cells, floor = sketchInterior(sketch).floor + PANEL, { leaves } = resolveFronts(design), reveal = doorFit(design).reveal;
  let root = sketch.root;
  for (const o of cabinetDoorAreas(design, widths)) {
    const x = (o.x0 + o.x1) / 2 - PANEL, y0 = o.y0 - floor, y1 = Math.min(o.y1 - floor, sketchInterior(sketch).H);
    const cell = cells.filter(c => x > c.rect.x0 && x < c.rect.x1).sort((a, b) => overlap(b.rect, y0, y1) - overlap(a.rect, y0, y1))[0];
    if (!cell) continue;
    const set = leaves[leafKey(o.bay, o.row)], n = set?.leaves ?? autoLeafCount(o.x1 - o.x0, reveal);
    const front = n === 0 ? 'open' : n === 1 ? 'door' : 'pair', hinge = n === 1 ? set?.hinge : undefined, glass = n ? glassKind(set?.decor) : undefined;
    root = replaceAt(root, cell.path, { ...cell.cell, front, ...(hinge ? { hinge } : {}), ...(glass ? { glass } : {}) });
  }
  return { ...sketch, root };
}

const overlap = (r: SketchRect, y0: number, y1: number) => Math.min(y1, r.y1) - Math.max(y0, r.y0);
