import type { FrontStyleDef } from '../../../catalogue/domain/wardrobe/front-style-items';
import type { ConfiguredMaterialsState } from '../../../design/domain/wardrobe/material-choices';
import type { DesignFronts } from '../../../design/domain/wardrobe/front-settings';
import { decorCode, getDecor, type BoardDecorSKU } from '../../../catalogue/domain/materials/decor-catalog';
import { accessoryDescription, hardwareDescription, resolveMaterials, type LegacyFinish } from '../../../catalogue/domain/materials/configured-materials';
import { frontOverlay, madeStyle, resolveFronts, styleGrips } from '../../../furniture/domain/wardrobe/front-styles';
import { frontGeometry } from '../../../furniture/domain/wardrobe/front-geometries';
import { finishWords, handleFinishDef, resolveHandle } from '../../../catalogue/domain/wardrobe/handles';
import { materialSurfaceRule } from './material-surface-rules';
import { leafDecorPlaces } from './selected-decors';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../../catalogue/domain/studio-context';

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

/** The decors an image prompt names, under the studio's items. */
export function createDecorPromptManifest({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createDecorPromptManifest');

  /** How the fronts are made, from the front style registry: the style the fronts' decor can be made in, its overlay and reveal. */
  function frontStyleDescription(design: FrontsDesign): string {
    const style: FrontStyleDef = madeStyle(studioCtx, design), { overlay, reveal } = resolveFronts(studioCtx, design);
    const make = frontGeometry(style.geometry)?.describe(style.numbers) ?? 'flat, unframed door and drawer fronts';
    return `${style.name} — ${make}; ${frontOverlay(overlay)?.name.toLowerCase() ?? overlay}, ${reveal}mm reveal round each leaf`;
  }

  /** The handles: their kind, size and finish from the handle registry, or none where the fronts have a grip rail or a push latch.
   * `known` is a server request's catalog (B90); without it the installed catalog's. */
  function handlesDescription(design: FrontsDesign): string {
    if (styleGrips(madeStyle(studioCtx, design))) return 'No handles or pulls: every front opens by its routed grip rail; never add handles';
    const handle = resolveHandle(studioCtx, resolveMaterials({ materials: design.materials }));
    if (handle.none) return hardwareDescription(studioCtx, handle.finish);
    const size = handle.size === undefined ? '' : handle.size === 'full' ? ', running the full length of each front' : `, ${handle.size}mm hole centres`;
    const proud = handle.kind.projectionMm ? `, standing ${handle.kind.projectionMm}mm proud of the face` : ', flush with the face (nothing projects)';
    return `${finishWords(handleFinishDef(studioCtx, handle.finish))} ${handle.kind.name.toLowerCase()}${size}${proud}; preserve configured positions and orientation`;
  }

  /** Door openings and leaves with their own decor (a mirror leaf among wood ones). */
  function leafDecorLines(design: FrontsDesign): string {
    return [...leafDecorPlaces(design.fronts)].map(([id, places]) => {
      const sku = getDecor(studioCtx, id);
      return `\n- Door leaves with their own decor (${places.join('; ')}): ${describe(sku)} ${materialSurfaceRule(sku, 'These leaves')}`.trimEnd();
    }).join('');
  }

  /** One block per cabinet prevents a finish on one wing leaking into the next. `known` is a server request's catalog (B90),
   * so a business's own materials, front styles, handles and finishes are described; without it the installed catalog's. */
  function serializeConfiguredDecorManifest(design: FrontsDesign & { finish: LegacyFinish }, moduleSummary: string): string {
    const materials = resolveMaterials(design), withMaterials = { ...design, materials };
    const decor = (id: string) => getDecor(studioCtx, id);
    return serializeDecorPromptManifest(decor(materials.carcassDecorId), decor(materials.frontDecorId), handlesDescription(withMaterials), moduleSummary)
      + `\n- Door & drawer front style: ${frontStyleDescription(withMaterials)}.`
      + leafDecorLines(withMaterials)
      + `\n- Internal accessory finish: ${accessoryDescription(studioCtx, materials.internalAccessoryFinish)}.`
      + (design.doors === 'glass' && decor(materials.frontDecorId).category !== 'glass_mirror'
        ? '\n- Glazed outer doors: retain the configured glass. The front board SKU applies only to solid fronts, drawer panels and framing.' : '')
      + ([['Drawer interiors and drawer boxes', materials.drawerDecorId], ['Back panels', materials.backingDecorId],
        ['Worktop', materials.worktopDecorId], ['Backsplash', materials.backsplashDecorId]] as const).filter(([, id]) => id)
        .map(([zone, id]) => { const sku = decor(id!); return `\n- ${zone}: ${describe(sku)} ${materialSurfaceRule(sku, zone)}`; }).join('')
      + (materials.integratedLed ? '\n- Integrated lighting: concealed warm 2700K LED strips above hanging rails and inside open compartments, as configured.' : '');
  }
  return { handlesDescription, serializeConfiguredDecorManifest };
}
