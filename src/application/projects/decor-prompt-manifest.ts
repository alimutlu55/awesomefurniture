import { decorCode, getDecor, type BoardDecorSKU } from '../../domain/materials/decor-catalog';
import { accessoryDescription, hardwareDescription, resolveMaterials, type ConfiguredMaterialsState, type LegacyFinish } from '../../domain/materials/configured-materials';
import { frontOverlay, madeStyle, resolveFronts, type DesignFronts, type FrontStyleDef } from '../../domain/wardrobe/front-styles';
import { resolveHandle } from '../../domain/wardrobe/handles';
import { materialSurfaceRule } from './material-surface-rules';
import { leafDecorPlaces } from './selected-decors';

const describe = (sku: BoardDecorSKU) => `${sku.aiPromptDescriptor} (${decorCode(sku)}, ${sku.thicknessMm}mm; `
  + `Grain: ${sku.grainDirection}; Edge: ${sku.edgeBandingSpec}).`;

/** `pulls` describes the handles, as `handlesDescription` writes it. */
export function serializeDecorPromptManifest(carcass: BoardDecorSKU, fronts: BoardDecorSKU, pulls: string, moduleSummary: string): string {
  return [
    'TIER 1 — LOCKED CUSTOMER BOARD SKUS & HARDWARE (DO NOT SUBSTITUTE OR UPGRADE):',
    carcass.id === fronts.id
      ? `- Carcass & Exterior Fronts (Unified Decor): ${describe(carcass)}`
      : `- Cabinet Carcass, Open Shelves & Exposed Sides: ${describe(carcass)}\n- ${fronts.category === 'glass_mirror' ? 'Glazed outer door panels' : 'Closed Doors & Drawer Fronts (Contrasting Decor)'}: ${describe(fronts)}`,
    ...[[carcass, 'Carcass and open shelves'], [fronts, 'Exterior door panels']] .map(([sku, zone]) =>
      materialSurfaceRule(sku as BoardDecorSKU, zone as string)).filter(Boolean),
    ...(fronts.category === 'glass_mirror' ? [`- Solid drawer fronts retain the carcass finish ${decorCode(carcass)}; never substitute glass drawer boxes.`] : []),
    `- Hardware / Pulls: ${pulls}.`,
    `- Configured Module Layout: ${moduleSummary}`,
  ].join('\n');
}

type FrontsDesign = { materials?: ConfiguredMaterialsState | undefined; fronts?: DesignFronts | undefined; doors?: 'none' | 'solid' | 'glass' };

/** How the fronts are made, from the front style registry: the style the fronts' decor can be made in, its overlay and reveal. */
function frontStyleDescription(design: FrontsDesign): string {
  const style: FrontStyleDef = madeStyle(design), { overlay, reveal } = resolveFronts(design);
  const make = style.frame
    ? `${style.frame.stileMm}mm stiles and ${style.frame.railMm}mm rails framing a ${style.frame.recessMm}mm recessed centre panel on every door and drawer front`
    : style.edgeProfileMm ? `a ${style.edgeProfileMm}mm moulded profile run round the face of every door and drawer front`
      : style.grip ? `a ${style.grip.heightMm}mm-high, ${style.grip.depthMm}mm-deep finger grip routed along the top edge of every front`
        : 'flat, unframed door and drawer fronts';
  return `${style.name} — ${make}; ${frontOverlay(overlay)?.name.toLowerCase() ?? overlay}, ${reveal}mm reveal round each leaf`;
}

/** The handles: their kind, size and finish from the handle registry, or none where the fronts have a grip rail or a push latch. */
export function handlesDescription(design: FrontsDesign): string {
  if (madeStyle(design).handles === 'none') return 'No handles or pulls: every front opens by its routed grip rail; never add handles';
  const handle = resolveHandle(resolveMaterials({ materials: design.materials }));
  if (handle.none) return hardwareDescription(handle.finish);
  const size = handle.size === undefined ? '' : handle.size === 'full' ? ', running the full length of each front' : `, ${handle.size}mm hole centres`;
  const proud = handle.kind.projectionMm ? `, standing ${handle.kind.projectionMm}mm proud of the face` : ', flush with the face (nothing projects)';
  return `${handle.finish.replaceAll('_', ' ')} ${handle.kind.name.toLowerCase()}${size}${proud}; preserve configured positions and orientation`;
}

/** Door openings and leaves with their own decor (a mirror leaf among wood ones). */
function leafDecorLines(design: FrontsDesign): string {
  return [...leafDecorPlaces(design.fronts)].map(([id, places]) => {
    const sku = getDecor(id);
    return `\n- Door leaves with their own decor (${places.join('; ')}): ${describe(sku)} ${materialSurfaceRule(sku, 'These leaves')}`.trimEnd();
  }).join('');
}

/** One block per cabinet prevents a finish on one wing leaking into the next. */
export function serializeConfiguredDecorManifest(design: FrontsDesign & { finish: LegacyFinish }, moduleSummary: string): string {
  const materials = resolveMaterials(design), withMaterials = { ...design, materials };
  return serializeDecorPromptManifest(getDecor(materials.carcassDecorId), getDecor(materials.frontDecorId), handlesDescription(withMaterials), moduleSummary)
    + `\n- Door & drawer front style: ${frontStyleDescription(withMaterials)}.`
    + leafDecorLines(withMaterials)
    + `\n- Internal accessory finish: ${accessoryDescription(materials.internalAccessoryFinish)}.`
    + (design.doors === 'glass' && getDecor(materials.frontDecorId).category !== 'glass_mirror'
      ? '\n- Glazed outer doors: retain the configured glass. The front board SKU applies only to solid fronts, drawer panels and framing.' : '')
    + ([['Drawer interiors and drawer boxes', materials.drawerDecorId], ['Back panels', materials.backingDecorId],
      ['Worktop', materials.worktopDecorId], ['Backsplash', materials.backsplashDecorId]] as const).filter(([, id]) => id)
      .map(([zone, id]) => { const sku = getDecor(id!); return `\n- ${zone}: ${describe(sku)} ${materialSurfaceRule(sku, zone)}`; }).join('')
    + (materials.integratedLed ? '\n- Integrated lighting: concealed warm 2700K LED strips above hanging rails and inside open compartments, as configured.' : '');
}
