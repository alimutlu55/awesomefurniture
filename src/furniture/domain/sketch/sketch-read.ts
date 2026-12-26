import { fillRoom, layoutSketch, sketchGeometry, sketchInterior } from './sketch-layout';
import type { LeafSettings } from '../../../design/domain/wardrobe/front-settings';
import { dividerBoardRect, plinthOf, wardrobePanelThickness, wardrobeShelfThickness } from '../wardrobe/carcass';
import type { OffersFitting } from '../wardrobe/fitting-offer';
import { cabinetOpenings, doorJoinAcross, doorLeafCount } from '../wardrobe/door-layout';
import { groupOpenings } from '../wardrobe/door-groups';
import { leafKey, resolveFronts } from '../wardrobe/front-styles';
import { hasTrait } from '../../../design/domain/wardrobe/fittings';
import { openFloorsOf } from '../wardrobe/open-floor';
import { isRegularShape, sectionInsides, sectionWidths } from '../wardrobe/shape/wardrobe-shape';
import type { EditorDesign, EditorDivider, EditorItem } from '../../../design/domain/wardrobe/editor-design';
import { FILL_KIND } from './sketch-rules';
import { glassKind } from './sketch-design';
import { byPlace, evenFills, keptBoard, keptItem, sameItems, spaceItems, standsIn } from './sketch-fittings';
import { SKETCH_VERSION, isSplit, mm, replaceAt, type Sketch, type SketchCell, type SketchNode, type SketchRect } from '../../../design/domain/sketch/sketch';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * A design read back as a sketch, so a piece can be redrawn: its bays, the boards that cross a whole space, and what
 * each space holds: shelves, drawers or a rail when they are exactly what the sketch would make, and otherwise every
 * fitting kept where it is, with the boards that stand in the space without splitting it whole (an upright under a
 * shelf). So every wardrobe and storage piece reads back and is built again as it was; only a shaped wardrobe does not.
 */
export type SketchRead = { ok: true; sketch: Sketch } | { ok: false; message: string };

const E = .05;

/** `offersFitting`: what the business offers, so a space reads as a Hanging fill only when that fill would build its rail
 * again (B23); otherwise it keeps its fittings as they are. */
export function designToSketch(studioCtx: StudioContext, design: EditorDesign, offersFitting: OffersFitting): SketchRead {
  if (design.product || design.unit) return { ok: false, message: 'Only wardrobes and storage pieces can be redrawn as a sketch.' };
  if (!isRegularShape(design.shape)) return { ok: false, message: 'A shaped wardrobe cannot be redrawn as a sketch yet.' };
  const panel = wardrobePanelThickness(studioCtx, design), shelf = wardrobeShelfThickness(studioCtx, design);
  const rules = sketchGeometry(studioCtx, design), widths = sectionWidths(studioCtx, design), insides = sectionInsides(studioCtx, design), { H } = sketchInterior(design, panel, plinthOf(design));
  const bays: SketchNode[] = [];
  const open = openFloorsOf(design);
  // A sketch counts from the first section's inner face.
  insides.forEach(({ x0 }, i) => {
    const bay = readBay(studioCtx, design, rules, { i, width: widths[i]!, origin: mm(x0 - panel), H }, offersFitting);
    bays.push(open.has(i) ? withOpenFoot(bay) : bay);
  });
  // The bays as a run of full-height uprights, left to right, each at its middle: half a board of odd thickness is rounded once,
  // the same for all, so the bays between them keep their widths.
  const half = mm(panel / 2);
  let root = bays.at(-1)!;
  for (let i = design.n - 2; i >= 0; i--) root = { axis: 'v', at: mm(insides[i]!.x1 - panel + half), a: bays[i]!, b: root };
  // Its rounded corners, by frame corner, as the piece has them (D13).
  const sketch: Sketch = { version: SKETCH_VERSION, w: design.w, h: design.h, d: design.d, root, ...(design.corners ? { corners: design.corners } : {}) };
  return { ok: true, sketch: readFronts(studioCtx, design, sketch, widths, panel, shelf) };
}

/** A bay's tree with the space at its foot open to the floor. */
const withOpenFoot = (node: SketchNode): SketchNode => isSplit(node) ? { ...node, a: withOpenFoot(node.a) } : { ...node, floor: 'open' };

type Rules = ReturnType<typeof sketchGeometry>;

function readBay(studioCtx: StudioContext, design: EditorDesign, rules: Rules, bay: { i: number; width: number; origin: number; H: number }, offersFitting: OffersFitting): SketchNode {
  const { i, width, origin, H } = bay, layout = rules.computeLayout(i), items = design.secs[i] ?? [];
  const visit = (studioCtx: StudioContext, rect: SketchRect, boards: readonly EditorDivider[]): SketchNode => {
    const spans = (d: EditorDivider) => {
      if (d.orientation === 'horizontal') {
        if (d.y === undefined) return false;
        const r = dividerBoardRect(studioCtx, design, d), cy = (r.y0 + r.y1) / 2;
        return (d.x0 ?? 0) <= rect.x0 + E && (d.x1 ?? width) >= rect.x1 - E && cy > rect.y0 && cy < rect.y1;
      }
      return d.x !== undefined && (d.y0 ?? 0) <= rect.y0 + E && (d.want ?? d.y1 ?? H) >= rect.y1 - E && d.x > rect.x0 && d.x < rect.x1;
    };
    const k = boards.findIndex(spans);
    // No board crosses the whole space: it is one space, keeping any boards that stand in it as they are.
    if (k < 0) {
      // Its fills are those its room takes (fillRoom): read in the sketch's x, as the sketch sets them out.
      const room = fillRoom(design, { ...rect, x0: mm(origin + rect.x0), x1: mm(origin + rect.x1) }, wardrobePanelThickness(studioCtx, design), plinthOf(design));
      return readCell(studioCtx, design, rules, { bay: i, items, layout, boards: boards.filter(d => inRect(studioCtx, design, d, rect)) }, rect, { ...rect, y1: room.y1 }, offersFitting);
    }
    const d = boards[k]!, rest = boards.filter((_, n) => n !== k), r = dividerBoardRect(studioCtx, design, d);
    const axis = d.orientation === 'horizontal' ? 'h' : 'v', at = axis === 'h' ? (r.y0 + r.y1) / 2 : d.x!;
    const [ra, rb] = axis === 'h' ? [{ ...rect, y1: r.y0 }, { ...rect, y0: r.y1 }] : [{ ...rect, x1: r.x0 }, { ...rect, x0: r.x1 }];
    // A board across of its own thickness (sketch.ts thicknessMm) keeps it; its centre line is then on a half millimetre.
    const own = axis === 'h' && d.thicknessMm !== undefined ? { thicknessMm: d.thicknessMm } : {}, line = own.thicknessMm ? Math.round(at * 20) / 20 : mm(axis === 'v' ? origin + at : at);
    return { axis, at: line, ...own, a: visit(studioCtx, ra, rest.filter(o => inRect(studioCtx, design, o, ra))), b: visit(studioCtx, rb, rest.filter(o => inRect(studioCtx, design, o, rb))) };
  };
  // Uprights are read in the sketch's x (origin + the bay's own); everything else in the bay's coordinates.
  return visit(studioCtx, { x0: 0, x1: width, y0: 0, y1: H }, design.dividers.filter(d => d.i === i));
}

const inRect = (studioCtx: StudioContext, design: EditorDesign, d: EditorDivider, r: SketchRect) => {
  if (d.orientation === 'horizontal') {
    if (d.y === undefined) return false;
    const b = dividerBoardRect(studioCtx, design, d), cy = (b.y0 + b.y1) / 2;
    return cy > r.y0 && cy < r.y1 && (d.x0 ?? 0) < r.x1 - E && (d.x1 ?? Infinity) > r.x0 + E;
  }
  return d.x !== undefined && d.x > r.x0 && d.x < r.x1 && (d.y0 ?? 0) < r.y1 - E && (d.y1 ?? Infinity) > r.y0 + E;
};

/** What one space holds, from the fittings and boards standing in it: shelves, drawers or a rail when they are exactly
 * what that fill makes, and otherwise each fitting and board kept where it is. */
type BayContents = { bay: number; items: EditorDesign['secs'][number]; layout: ReturnType<Rules['computeLayout']>; boards: readonly EditorDivider[] };
function readCell(studioCtx: StudioContext, design: EditorDesign, rules: Rules, { bay, items, layout, boards }: BayContents, rect: SketchRect, room: SketchRect, offersFitting: OffersFitting): SketchCell {
  const kept = boards.map(d => keptBoard(d, rect)), withBoards = kept.length ? { boards: kept } : {};
  const inside = layout.map(standsIn(rect));
  const here = items.flatMap((it, k) => inside[k] ? [keptItem(it, { x0: layout[k]!.x0, x1: layout[k]!.x1, y0: layout[k]!.relY0 }, rect)] : []).sort(byPlace);
  if (!here.length) return kept.length ? { fill: 'fittings', items: [], ...withBoards, front: 'open' } : { fill: 'empty', front: 'open' };
  const kinds = [...new Set(here.map(it => it.k))];
  const quick: SketchCell | undefined = kinds.length === 1 && kinds[0] === FILL_KIND.shelves ? { fill: 'shelves', count: here.length, front: 'open' }
    : kinds.length === 1 && kinds[0] === FILL_KIND.drawers ? { fill: 'drawers', count: here.length, front: 'open' }
      : here.length === 1 && hasTrait(kinds[0], 'fixedRail') ? { fill: 'rail', front: 'open' } : undefined;
  const makes = (fill: SketchCell) => sameItems(here, filled(studioCtx, design, bay, items.filter((_, k) => !inside[k]), fill, spaceItems(studioCtx, design, rules, fill, room, room, offersFitting, rect.y1))
    .map(it => keptItem(it, { x0: it.x!, x1: it.x! + it.w!, y0: it.y! }, rect)));
  // Shelves for one use that is not a new shelf's (a bookcase from before its shelves were for books) are shelves still.
  const fills = !quick || kept.length ? [] : quick.fill === 'shelves' && here[0]!.purpose ? [quick, { ...quick, purpose: here[0]!.purpose }] : [quick];
  return fills.find(makes) ?? { fill: 'fittings', items: here, ...withBoards, front: 'open' };
}

/** What a quick fill makes on this piece, beside the `others` in its bay: drawers with their fronts equal where they show
 * (sketch-fittings.ts evenFills), as the sketch builds them. */
function filled(studioCtx: StudioContext, design: EditorDesign, bay: number, others: readonly EditorItem[], cell: SketchCell, items: readonly EditorItem[]): readonly EditorItem[] {
  if (cell.fill !== 'drawers') return items;
  const secs = design.secs.map((s, i) => i === bay ? [...items, ...others] : s);
  return evenFills(studioCtx, { ...design, secs }, [{ bay, items }])[bay]!.slice(0, items.length);
}

/** Each space's door, from the opening that covers it. */
function readFronts(studioCtx: StudioContext, design: EditorDesign, sketch: Sketch, widths: readonly number[], panel: number, shelf: number): Sketch {
  if (design.doors === 'none') return sketch;
  const plinth = plinthOf(design), cells = layoutSketch(sketch, panel, shelf, plinth).cells, interior = sketchInterior(sketch, panel, plinth);
  const floor = interior.floor + panel, { leaves } = resolveFronts(studioCtx, design);
  let root = sketch.root;
  // A door over several spaces is one door in each of them, under the same name.
  const openings = groupOpenings(cabinetOpenings(studioCtx, design, widths), leaves, doorJoinAcross(studioCtx, design)).flatMap((door, k) => door.openings.map(o => ({ ...o, door, shared: door.openings.length > 1 ? `d${k}` : undefined })));
  for (const { door, shared, ...o } of openings) {
    const x = (o.x0 + o.x1) / 2 - panel, y0 = o.y0 - floor, y1 = Math.min(o.y1 - floor, interior.H);
    const cell = cells.filter(c => x > c.rect.x0 && x < c.rect.x1).sort((a, b) => overlap(b.rect, y0, y1) - overlap(a.rect, y0, y1))[0];
    if (!cell) continue;
    const set = leaves[leafKey(door.bay, door.row)], n = doorLeafCount(studioCtx, design, door);
    const front = n === 0 ? 'open' : n === 1 ? 'door' : 'pair', hinge = n === 1 ? set?.hinge : undefined, glass = n ? glassKind(studioCtx, set?.decor) : undefined;
    const hung = n ? keptDoor(leaves, leafKey(door.bay, door.row), glass !== undefined) : undefined;
    root = replaceAt(root, cell.path, { ...cell.cell, front, ...(hinge ? { hinge } : {}), ...(glass ? { glass } : {}), ...(n && shared ? { shared } : {}), ...(hung ? { hung } : {}) });
  }
  return { ...sketch, root };
}

/** What a door has that a sketch does not draw: its settings but its leaves, hinge side and joins (and a decor its glass
 * says), and each leaf's own. */
function keptDoor(leaves: Readonly<Record<string, LeafSettings>>, key: string, glazed: boolean): SketchCell['hung'] {
  const { leaves: _n, hinge: _hinge, join: _join, decor, ...rest } = leaves[key] ?? {}, door = { ...rest, ...(decor && !glazed ? { decor } : {}) };
  const own = Object.fromEntries(Object.entries(leaves).filter(([k]) => k.startsWith(key + '.')).map(([k, v]) => [k.slice(key.length + 1), v]));
  const has = { ...(Object.keys(door).length ? { door } : {}), ...(Object.keys(own).length ? { leaves: own } : {}) };
  return Object.keys(has).length ? has : undefined;
}

const overlap = (r: SketchRect, y0: number, y1: number) => Math.min(y1, r.y1) - Math.max(y0, r.y0);
