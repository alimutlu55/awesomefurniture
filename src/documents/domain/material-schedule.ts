import { decorOf } from '../../furniture/domain/boards/board-decor';
import type { PlacedPiece } from '../../furniture/domain/placed-piece';
import { pieceBoards } from '../../furniture/domain/boards/piece-boards';
import type { FrontStyleDef } from '../../catalogue/domain/wardrobe/front-style-items';
import { cornerAllocation } from '../../furniture/domain/boards/corner-widths';
import { ventilationGrille } from '../../furniture/domain/kitchen/ventilation';
import { kitchenFrontThickness, singleBoardSpec } from '../../furniture/domain/kitchen/installation-parts';
import { worktopThickness } from '../../catalogue/domain/materials/configured-materials';
import { resolveHandle } from '../../catalogue/domain/wardrobe/handles';
import { plinthOf } from '../../furniture/domain/wardrobe/carcass';
import { doorThickness } from '../../furniture/domain/wardrobe/door-fit';
import { decorCode, getDecor } from '../../catalogue/domain/materials/decor-catalog';
import { sameBoardStock } from '../../catalogue/domain/materials/material-stocks';
import { accessoryDescription, hardwareDescription, resolveMaterials } from '../../catalogue/domain/materials/configured-materials';
import { ROWS_PER_SHEET, type Table } from '../../basics/domain/drawings/drawing';
import { frontStyle } from '../../furniture/domain/wardrobe/front-styles';
import { pieceRunner } from '../../catalogue/domain/hardware/piece-runner';
import { mountingOf } from '../../catalogue/domain/hardware/runner-geometry';
import { frontGeometry } from '../../furniture/domain/wardrobe/front-geometries';
import { styleLabel } from '../../furniture/domain/wardrobe/made-fronts';

import type { StudioContext } from '../../catalogue/domain/studio-context';
/** The styles a piece's fronts are made in, one each: each front as Make cuts it carries its made style (made-fronts.ts
 * frontMadeStyle per front: its own style, its decor, its leaf), none for a plain slab. */
function madeStyles(studioCtx: StudioContext, piece: PlacedPiece, pieces: readonly PlacedPiece[]): FrontStyleDef[] {
  const keys = new Set(pieceBoards(studioCtx, piece, pieces).flatMap(b => b.styleKey ? [b.styleKey] : []));
  return [...keys].flatMap(key => frontStyle(studioCtx, key) ?? []);
}

/** The stocks a piece's carcass boards are cut from, `id` the chosen one: a piece with 25 mm shelves is ordered in two
 * thicknesses of one board, and one built of 25 mm throughout in that alone. */
function carcassStocks(studioCtx: StudioContext, piece: PlacedPiece, pieces: readonly PlacedPiece[], id: string): string[] {
  const chosen = getDecor(studioCtx, id), cut = new Set(pieceBoards(studioCtx, piece, pieces)
    .filter(b => b.stock === 'carcass' || b.stock === 'shelf').map(b => decorOf(studioCtx, b, piece.design))
    .filter(d => { const sku = getDecor(studioCtx, d); return sku.allowedZones.includes('carcass') && sameBoardStock(sku, chosen); }));
  return cut.size ? [...cut].sort((a, b) => Number(b === id) - Number(a === id)) : [id];
}

/** Shared table model is drawn by both the technical viewer and PDF writer. */
export function materialSchedule(studioCtx: StudioContext, pieces: readonly PlacedPiece[]): Table[] {
  const rows: string[][] = [];
  for (const piece of pieces.filter(p => !p.fixture || p.fixture === 'shelf')) {
    const materials = resolveMaterials(piece.design);
    const slab = singleBoardSpec(studioCtx, piece.design);
    if (slab) {
      const sku = getDecor(studioCtx, slab.stock === 'front' ? materials.frontDecorId : materials.carcassDecorId);
      rows.push([piece.mark, slab.name, `${decorCode(sku)} (${sku.name})`, `${slab.cut.thickness * 10}mm`,
        `Grain: ${sku.grainDirection}; Edge: ${sku.edgeBandingSpec}; fixed solid part, exact installed size`]);
      continue;
    }
    for (const [zone, id] of [...carcassStocks(studioCtx, piece, pieces, materials.carcassDecorId).map(id => ['Carcass Board', id] as const), ['Fronts Board', materials.frontDecorId],
      ['Drawer interiors', materials.drawerDecorId], ['Backing', materials.backingDecorId],
      ['Worktop', materials.worktopDecorId], ['Backsplash', materials.backsplashDecorId]] as const) {
      if (!id) continue;
      const sku = getDecor(studioCtx, id);
      const thickness = zone === 'Fronts Board' && piece.design.product === 'kitchen' ? kitchenFrontThickness(studioCtx, piece.design) * 10
        : zone === 'Worktop' ? worktopThickness(studioCtx, piece.design) * 10 : zone === 'Fronts Board' && !piece.design.product && piece.design.doors === 'hinged' ? doorThickness(studioCtx, piece.design) * 10 : sku.thicknessMm;
      rows.push([piece.mark, zone, `${decorCode(sku)} (${sku.name})`, `${thickness}mm`, `Grain: ${sku.grainDirection}; Edge: ${sku.edgeBandingSpec}`
        + (sku.construction ? `; ${sku.construction.replaceAll('_', ' ')}` : '')]);
    }
    if (piece.design.product === 'kitchen') rows.push([piece.mark, 'Installation', 'Plinth / corner strip', '—',
      'Plinth ' + plinthOf(piece.design) * 10 + ' mm; corner strip allocation ' + cornerAllocation(studioCtx, piece, pieces) * 10 + ' mm. Finished thickness overrides require matching fabrication stock.']);
    const vent = ventilationGrille(piece.design);
    if (vent) rows.push([piece.mark, 'Ventilation grille', 'Purchased component', vent.width * 10 + ' × ' + vent.height * 10 + ' mm overall',
      'Centre in plinth. Free area, cut-out, duct continuity and manufacturer approval are unconfirmed.']);
    if (piece.fixture) continue;
    const glazed = getDecor(studioCtx, materials.frontDecorId).category === 'glass_mirror';
    if (piece.design.doors === 'glass' && !glazed) rows.push([piece.mark, 'Glazed outer doors', 'Glass as configured', `${doorThickness(studioCtx, piece.design) * 10}mm`,
      'Front board SKU applies to solid fronts and drawer panels; retain glazed outer doors.']);
    rows.push([piece.mark, 'Hardware Spec', hardwareDescription(studioCtx, materials.handleFinish), '—',
      (glazed ? 'Frame/carrier-compatible glass or mirror door hinges; glazing rebates and safety backing confirmed by fabricator. '
        : 'Concealed hinges, 35mm cup, each door\'s kind on the hardware list; ') + `Drawer runners where configured: ${mountingOf(pieceRunner(studioCtx, piece.design)).listed}. `
      + (resolveHandle(studioCtx, materials).none ? 'Use push-to-open compatible hinges and runners; confirm load rating and drilling with supplier.' : 'Confirm hinge/runner load rating and drilling with supplier.')]);
    rows.push([piece.mark, 'Internal accessories', accessoryDescription(studioCtx, materials.internalAccessoryFinish), '—', 'Rails and internal metal fittings.']);
    for (const style of madeStyles(studioCtx, piece, pieces)) rows.push([piece.mark, 'Front style', styleLabel(style), '—',
      `${frontGeometry(style.geometry)?.describe(style.numbers) ?? style.name}; preserve the configured door outlines.`]);
    if (materials.integratedLed) rows.push([piece.mark, 'Lighting', 'Concealed warm LED, 2700K', '—', 'Under upper panels and above rails; driver and wiring by supplier.']);
  }
  const pages: Table[] = [];
  for (let i = 0; i < rows.length; i += ROWS_PER_SHEET) pages.push({
    columns: ['Mark', 'Zone / component', 'Manufacturer board / hardware', 'Thickness', 'Grain / edging / fitting notes'],
    rows: rows.slice(i, i + ROWS_PER_SHEET), numeric: [],
    notes: ['Board thickness and edge banding are the configured stock specification. Back panels remain the separately dimensioned backing in the cutting list. '
      + 'Verify physical manufacturer samples and local stock availability before ordering.'],
  });
  return pages;
}
