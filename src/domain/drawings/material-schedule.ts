import { cornerStripWidth } from '../kitchen/corner-widths';
import { ventilationGrille } from '../kitchen/ventilation';
import { kitchenFrontThickness, installationSlab } from '../kitchen/installation-parts';
import { worktopThickness } from '../materials/configured-materials';
import { plinthOf } from '../wardrobe/carcass';
import { doorThickness } from '../wardrobe/door-layout';
import { decorCode, getDecor } from '../materials/decor-catalog';
import { accessoryDescription, hardwareDescription, resolveMaterials } from '../materials/configured-materials';
import type { PlacedPiece } from './room-pieces';
import { ROWS_PER_SHEET, type Table } from './drawing';
import { DEFAULT_FRONT, madeStyle, type FrontStyleDef } from '../wardrobe/front-styles';
import { frontGeometry } from '../wardrobe/front-geometries';
import { styleLabel } from '../wardrobe/made-fronts';
import type { EditorDesign } from '../wardrobe/editor-design';

/** The styles a piece's fronts are made in (madeStyle: the cabinet's, and each leaf's own), but a plain slab: one each. */
function madeStyles(design: EditorDesign): FrontStyleDef[] {
  const made = [madeStyle(design), ...Object.values(design.fronts?.leaves ?? {})
    .filter(leaf => leaf.style !== undefined || leaf.decor !== undefined).map(leaf => madeStyle(design, leaf.decor, leaf.style))];
  return made.filter((style, i) => style.key !== DEFAULT_FRONT.style && made.findIndex(s => s.key === style.key) === i);
}

/** Shared table model is drawn by both the technical viewer and PDF writer. */
export function materialSchedule(pieces: readonly PlacedPiece[]): Table[] {
  const rows: string[][] = [];
  for (const piece of pieces.filter(p => !p.fixture || p.fixture === 'shelf')) {
    const materials = resolveMaterials(piece.design);
    const slab = installationSlab(piece.design);
    if (slab) {
      const sku = getDecor(slab.stock === 'front' ? materials.frontDecorId : materials.carcassDecorId);
      rows.push([piece.mark, slab.name, `${decorCode(sku)} (${sku.name})`, `${slab.cut.thickness * 10}mm`,
        `Grain: ${sku.grainDirection}; Edge: ${sku.edgeBandingSpec}; fixed solid part, exact installed size`]);
      continue;
    }
    for (const [zone, id] of [['Carcass Board', materials.carcassDecorId], ['Fronts Board', materials.frontDecorId],
      ['Drawer interiors', materials.drawerDecorId], ['Backing', materials.backingDecorId],
      ['Worktop', materials.worktopDecorId], ['Backsplash', materials.backsplashDecorId]] as const) {
      if (!id || (piece.fixture === 'shelf' && zone !== 'Carcass Board')) continue;
      const sku = getDecor(id);
      const thickness = zone === 'Fronts Board' && piece.design.product === 'kitchen' ? kitchenFrontThickness(piece.design) * 10
        : zone === 'Worktop' ? worktopThickness(piece.design) * 10 : zone === 'Fronts Board' && !piece.design.product && piece.design.doors === 'hinged' ? doorThickness(piece.design) * 10 : sku.thicknessMm;
      rows.push([piece.mark, zone, `${decorCode(sku)} (${sku.name})`, `${thickness}mm`, `Grain: ${sku.grainDirection}; Edge: ${sku.edgeBandingSpec}`
        + (sku.construction ? `; ${sku.construction.replaceAll('_', ' ')}` : '')]);
    }
    if (piece.design.product === 'kitchen') rows.push([piece.mark, 'Installation', 'Plinth / corner strip', '—',
      'Plinth ' + plinthOf(piece.design) * 10 + ' mm; corner strip allocation ' + cornerStripWidth(piece.design) * 10 + ' mm. Finished thickness overrides require matching fabrication stock.']);
    const vent = ventilationGrille(piece.design);
    if (vent) rows.push([piece.mark, 'Ventilation grille', 'Purchased component', vent.width * 10 + ' × ' + vent.height * 10 + ' mm overall',
      'Centre in plinth. Free area, cut-out, duct continuity and manufacturer approval are unconfirmed.']);
    if (piece.fixture) continue;
    const glazed = getDecor(materials.frontDecorId).category === 'glass_mirror';
    if (piece.design.doors === 'glass' && !glazed) rows.push([piece.mark, 'Glazed outer doors', 'Glass as configured', `${doorThickness(piece.design) * 10}mm`,
      'Front board SKU applies to solid fronts and drawer panels; retain glazed outer doors.']);
    rows.push([piece.mark, 'Hardware Spec', hardwareDescription(materials.handleFinish), '—',
      (glazed ? 'Frame/carrier-compatible glass or mirror door hinges; glazing rebates and safety backing confirmed by fabricator. '
        : 'Concealed hinges, 35mm cup, each door\'s kind on the hardware list; ') + 'Drawer runners where configured: bottom-mounted pairs with a rear hook and a front lock. '
      + (materials.handleFinish === 'handleless_tip_on' ? 'Use push-to-open compatible hinges and runners; confirm load rating and drilling with supplier.' : 'Confirm hinge/runner load rating and drilling with supplier.')]);
    rows.push([piece.mark, 'Internal accessories', accessoryDescription(materials.internalAccessoryFinish), '—', 'Rails and internal metal fittings.']);
    for (const style of madeStyles(piece.design)) rows.push([piece.mark, 'Front style', styleLabel(style), '—',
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
