/**
 * Whether a saved cabinet agrees with itself: its size and its unit, its business's unit type, the boards it says it is cut
 * from, its fronts, its bays and its shape, and each fitting and board where its editor record puts it. Everything that does
 * not is said, in one order, and the project's schema (project-codec.ts), which reads each field on its own first, refuses
 * the file with it.
 */
import { MAX_BAYS } from '../../../design/domain/wardrobe/bays';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../../catalogue/domain/studio-context';
import { PIECE_ENVELOPE, withinPieceEnvelope } from '../../../furniture/domain/piece-envelope';
import { installationKind, kitchenUnit } from '../../../design/domain/kitchen/kitchen-units';
import { isDrawerBoxFitting } from '../../../catalogue/domain/make/board-values';
import type { BOARD_STOCK_ROLES } from '../../../design/domain/make/make-construction';
import type { BoardDecorSKU } from '../../../catalogue/domain/materials/decor-types';
import { sameBoardStock } from '../../../catalogue/domain/materials/material-stocks';
import { WardrobePlanner } from '../../../furniture/domain/planner/wardrobe-planner.js';
import { horizontalDividerUnderside, plinthOf, wardrobeDividerThickness, wardrobePanelThickness } from '../../../furniture/domain/wardrobe/carcass';
import type { EditorDivider, EditorItem } from '../../../design/domain/wardrobe/editor-design';
import { frontsProblems } from '../../../furniture/domain/wardrobe/front-styles';
import { maxHeight, resolveShape, shapeProblems } from '../../../furniture/domain/wardrobe/shape/wardrobe-shape';
import type { Divider, Section, Wardrobe, WardrobeItem } from '../../../design/domain/wardrobe/wardrobe';
import { isPlatformUnit } from './project-schema-parts';

/** A fitting as it is saved: a pull-out's baskets beside what every fitting has. */
type SavedItem = WardrobeItem & {
  readonly tiers?: number | null | undefined;
  readonly basketStyle?: EditorItem['basketStyle'] | null;
  readonly cargoMount?: EditorItem['cargoMount'] | null;
};
/** A cabinet as its fields were read. */
type SavedCabinet = Omit<Wardrobe, 'sections'> & { readonly sections: readonly (Omit<Section, 'items'> & { readonly items: readonly SavedItem[] })[] };
/** What a cabinet disagrees in, and the field it is said at; without one, the cabinet's own. */
interface CabinetIssue { readonly message: string; readonly path?: string[] }
type StockRole = (typeof BOARD_STOCK_ROLES)[number];

const close = (a: number, b: number) => Math.abs(a - b) < .001;

/** The piece's size and place, then whether it names a unit as its kind does, and nothing else for its fittings' context. */
function pieceIssues(cabinet: SavedCabinet): string[] {
  const { width: w, height: h, depth: d } = cabinet.dimensions, out: string[] = [];
  if (!withinPieceEnvelope({ w, h, d }, cabinet.position)) out.push(`A piece must be ${PIECE_ENVELOPE.w.join('–')} cm wide, `
    + `${PIECE_ENVELOPE.h.join('–')} cm tall and ${PIECE_ENVELOPE.d.join('–')} cm deep, and stand within 50 m of the room.`);
  if ((cabinet.product === 'kitchen') !== (cabinet.unit !== undefined)) out.push('A kitchen cabinet names its unit, and only a kitchen cabinet has one.');
  if (cabinet.product === 'kitchen' && cabinet.piecePreset) out.push('A kitchen cabinet uses its unit for its fitting context.');
  return out;
}

/** Whether a fitting is the one its editor record names, as tall and for the same use. A record may leave its name and use out. */
const sameFitting = (record: EditorItem, it: SavedItem) =>
  (record.id === undefined || record.id === it.id) && record.k === it.kind && record.h === it.height && (record.purpose === undefined || record.purpose === it.purpose);
/** Whether it is built as its record says: how it faces, its boxes, a pull-out's baskets and where its runners are. */
const sameBuild = (record: EditorItem, it: SavedItem) =>
  (record.front ?? false) === it.frontFacing && (record.boxes ?? null) === it.boxes && (record.tiers ?? null) === (it.tiers ?? null)
  && (record.basketStyle ?? null) === (it.basketStyle ?? null) && (record.cargoMount ?? null) === (it.cargoMount ?? null);
/** Whether it stands where its bay lays it out. */
const samePlace = (at: { readonly w: number; readonly x0: number; readonly y0: number }, it: SavedItem) => close(at.w, it.width) && close(at.x0, it.x) && close(at.y0, it.y);

/** Each fitting of a bay whose editor record puts it elsewhere or makes it another; one without a record says nothing. */
function itemIssues(section: SavedCabinet['sections'][number]): string[] {
  const records = section.items.map(it => it.editorItem ?? { k: it.kind, h: it.height, w: it.width, x: it.x, y: it.y }), positions = WardrobePlanner.layoutSection(records, section.width);
  return section.items.flatMap((it, j) => {
    const record = it.editorItem;
    return !record || (sameFitting(record, it) && sameBuild(record, it) && samePlace(positions[j]!, it)) ? [] : ['Item layout intent disagrees with the canonical item.'];
  });
}

export function createCabinetAgreement({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createCabinetAgreement');
  const board = (id: string | undefined): BoardDecorSKU | undefined => id ? studioCtx.get('materials', id)?.item : undefined;

  /** A business's own unit type: only on a kitchen cabinet, never a platform unit's own id, and based on the unit it is saved with. */
  function unitTypeIssues(cabinet: SavedCabinet): string[] {
    if (cabinet.unitType === undefined) return [];
    const type = studioCtx.get('kitchen-units', cabinet.unitType)?.item;
    if (cabinet.product !== 'kitchen') return ['Only a kitchen cabinet has a unit type.'];
    if (type && type.id === type.unit) return ['A platform unit is saved as unit alone; unitType names a business\'s own unit type.'];
    if (type && type.unit !== cabinet.unit) return [`A ${type.name} is based on a ${kitchenUnit(type.unit).name}, not a ${kitchenUnit(cabinet.unit).name}.`];
    return [];
  }

  /** The back's board and the fronts', where they are cut from the stock the cabinet names: made for them, and as thick as saved. */
  function backAndFrontIssues(cabinet: SavedCabinet, cutFromStock: readonly StockRole[]): string[] {
    const out: string[] = [];
    if (cutFromStock.includes('back')) {
      const backing = board(cabinet.materials?.backingDecorId);
      if (!backing || !backing.allowedZones.includes('backing') || backing.thicknessMm !== cabinet.construction?.backThicknessMm) {
        out.push('Back stock must be a backing material that matches the saved back thickness.');
      }
    }
    if (cutFromStock.includes('front')) {
      const front = board(cabinet.materials?.frontDecorId);
      if (!front || !front.allowedZones.includes('fronts') || cabinet.frontThickness === undefined || front.thicknessMm !== Math.round(cabinet.frontThickness * 10)) {
        out.push('Front stock must be a front material that matches the saved front thickness.');
      }
    }
    return out;
  }
  /** The drawers' board: as thick as saved, and made for drawers; with no thickness saved, only where a drawer is cut from it. */
  function drawerStockIssues(cabinet: SavedCabinet, sku: BoardDecorSKU | undefined, ownStock: boolean): string[] {
    const saved = cabinet.construction?.drawerThicknessMm, forDrawers = !!sku && sku.allowedZones.includes('drawers');
    if (saved !== undefined) return forDrawers && sku.thicknessMm === saved ? [] : ['Drawer stock must be drawer-eligible and match the saved drawer thickness.'];
    const hasDrawers = () => cabinet.sections.some(sec => sec.items.some(it => isDrawerBoxFitting(it.editorItem?.k ?? it.kind)));
    return forDrawers || !(ownStock || hasDrawers()) ? [] : ['Drawer stock must be eligible for drawers.'];
  }
  /** The carcass's board, the shelves' and the drawers': a carcass cut from stock brings its shelves and drawers with it, each
   * from the carcass's board where it has none of its own. */
  function carcassStockIssues(cabinet: SavedCabinet, cutFromStock: readonly StockRole[]): string[] {
    const { materials, construction } = cabinet, carcass = board(materials?.carcassDecorId), out: string[] = [];
    if (!cutFromStock.length || !materials) return out;
    const has = (role: StockRole) => cutFromStock.includes(role);
    const matches = (sku: BoardDecorSKU | undefined, savedMm: number | undefined) => savedMm === undefined || sku?.thicknessMm === savedMm;
    if (has('carcass') && !matches(carcass, construction?.panelThicknessMm)) out.push('Carcass stock thickness must match the saved carcass thickness.');
    if ((has('shelf') || has('carcass')) && !matches(materials.shelfDecorId ? board(materials.shelfDecorId) : carcass, construction?.shelfThicknessMm)) {
      out.push('Shelf stock thickness must match the saved shelf thickness.');
    }
    if (has('drawer') || has('carcass')) out.push(...drawerStockIssues(cabinet, materials.drawerDecorId ? board(materials.drawerDecorId) : carcass, has('drawer')));
    return out;
  }
  /** The boards the cabinet names: a worktop's only in a kitchen; the back's, the fronts', then the carcass's with its shelves and drawers. */
  function stockIssues(cabinet: SavedCabinet): string[] {
    const cutFromStock = cabinet.construction?.stockBacked ?? [];
    return [
      ...(cabinet.materials?.worktopDecorId && cabinet.product !== 'kitchen' ? ['Only kitchen furniture has a worktop decor.'] : []),
      ...backAndFrontIssues(cabinet, cutFromStock), ...carcassStockIssues(cabinet, cutFromStock),
    ];
  }

  /** Each fitting and loose board with a board of its own: of the carcass's family, and as thick as the part. */
  function partStockIssues(cabinet: SavedCabinet): string[] {
    const carcassId = cabinet.materials?.carcassDecorId, carcass = board(carcassId);
    return cabinet.sections.flatMap(sec => [...sec.items.map(it => it.editorItem), ...sec.dividers.map(d => d.editorDivider)]).flatMap(part => {
      if (!part?.decorId) return [];
      const sku = board(part.decorId);
      if (carcassId && (!carcass || !sku || !sameBoardStock(carcass, sku))) return ['Part stock must belong to the carcass material family.'];
      return part.thicknessMm !== undefined && sku?.thicknessMm === part.thicknessMm ? [] : ['Part stock thickness must match the saved part thickness.'];
    });
  }

  /** The editor's bays: one to six, each as wide as its weight makes it. */
  function layoutIssues(cabinet: SavedCabinet): string[] {
    if (!cabinet.editorLayout) return [];
    const n = cabinet.sections.length, weights = cabinet.editorLayout.weights, total = weights.slice(0, n).reduce((a, b) => a + b, 0), outer = cabinet.dimensions.width;
    return [
      ...(n < 1 || n > MAX_BAYS ? ['An editor wardrobe must have between one and six sections.'] : []),
      ...cabinet.sections.flatMap((section, i) => {
        const width = installationKind(cabinet) ? outer : (outer - (n + 1) * wardrobePanelThickness(studioCtx, cabinet)) * weights[i]! / total;
        return close(section.width, width) ? [] : ['Section weights disagree with the canonical widths.'];
      }),
    ];
  }

  /** The skeleton, checked against the same rules the editor enforces, and the height it gives the piece. */
  function shapeIssues(cabinet: SavedCabinet): string[] {
    if (!cabinet.shape) return [];
    const { dimensions: { width: w, height: h }, sections, shape, construction, product } = cabinet;
    const resolved = resolveShape(studioCtx, { w, h, n: sections.length, wt: sections.map(s => s.width), shape, construction, product });
    return [
      ...shapeProblems(resolved, w, wardrobePanelThickness(studioCtx, cabinet), plinthOf(cabinet)).map(problem => 'Invalid wardrobe shape: ' + problem),
      ...(close(maxHeight(resolved), h) ? [] : ['Wardrobe height disagrees with its shape.']),
    ];
  }

  /** Whether a loose board of bay `bay` is the one its editor record names, where that record has it cut and put. */
  function sameBoard(cabinet: SavedCabinet, record: EditorDivider, d: Divider, bay: number): boolean {
    const thickness = wardrobeDividerThickness(studioCtx, cabinet, record), across = record.orientation === 'horizontal';
    const x = across ? record.x0! : record.x! - thickness / 2, y = across ? horizontalDividerUnderside(record.y!) : record.y0!;
    const length = across ? record.x1! - record.x0! : record.y1! - record.y0!;
    return (record.id === undefined || record.id === d.id) && record.i === bay && record.orientation === d.orientation
      && close(x, d.x) && close(y, d.y) && close(length, d.length) && close(d.thickness, thickness);
  }
  /** Bay by bay, its fittings and then its loose boards where their editor records do not put them. */
  const placementIssues = (cabinet: SavedCabinet): string[] => cabinet.sections.flatMap((section, bay) => [
    ...itemIssues(section),
    ...section.dividers.flatMap(d => !d.editorDivider || sameBoard(cabinet, d.editorDivider, d, bay) ? [] : ['Divider layout intent disagrees with the canonical divider.']),
  ]);

  /** Everything a saved cabinet disagrees in, in the order it is said. */
  function cabinetIssues(cabinet: SavedCabinet): CabinetIssue[] {
    // Its unit is already refused by path; no rule below can read a piece of a unit nothing builds.
    if (!isPlatformUnit(cabinet.unit)) return [];
    const own = (messages: string[]): CabinetIssue[] => messages.map(message => ({ message }));
    return [
      ...own(pieceIssues(cabinet)),
      ...unitTypeIssues(cabinet).map(message => ({ message, path: ['unitType'] })),
      ...own(stockIssues(cabinet)),
      ...own(partStockIssues(cabinet)),
      ...own(cabinet.fronts ? frontsProblems(studioCtx, cabinet.fronts, cabinet.sections.length) : []),
      ...own(layoutIssues(cabinet)),
      ...own(shapeIssues(cabinet)),
      ...own(placementIssues(cabinet)),
    ];
  }
  return { cabinetIssues };
}
