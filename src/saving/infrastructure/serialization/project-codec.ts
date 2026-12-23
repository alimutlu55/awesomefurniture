import { BACK_FIXINGS } from '../../../catalogue/domain/construction/back-methods';
import { JOINT_SYSTEMS } from '../../../catalogue/domain/construction/joint-methods';
import { SERVICE_STATUSES } from '../../../design/domain/studio/service-status';
import { z } from 'zod';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../../catalogue/domain/studio-context';
import { createMaterialsSchema } from './materials-schema';
import { createCollectionIds } from './collection-id';
import { methodsSchema, withoutDroppedMethods } from './methods-schema';
import { createHardwareSchema } from './hardware-schema';
import { METHODS } from '../../../furniture/domain/construction/methods';
import type { MethodRegistry } from '../../../catalogue/domain/construction/method-registry';
import { fixtureSchema, furnishingSchema } from './fixture-schema';
import { createMergedFittings } from './merged-fittings';
import type { ProjectDocument } from '../../../design/domain/project/project';
import type { SavedAsIs } from '../../../design/domain/design-settings';
import type { StoredProject } from '../../application/ports/project-repository';
import { PIECE_ENVELOPE } from '../../../furniture/domain/piece-envelope';
import { BOARD_STOCK_ROLES } from '../../../design/domain/make/make-construction';
import { LEG_FINISH_KEYS } from '../../../design/domain/hardware/leg-finishes';
import { PIECE_STANDS } from '../../../furniture/domain/wardrobe/carcass';
import { createFrontsSchema, createHandleOverrideSchema } from './fronts-schema';
import { STUDIO_TEMPLATES, type StudioTemplateId } from '../../../design/domain/studio/studio-templates';
import { studioProblems } from '../../../layout/domain/studio/studio-validation';
import { cleanStudio } from '../../../room/domain/studio-clean';
import type { Studio } from '../../../design/domain/studio/studio';
import type { HobKind } from '../../../design/domain/kitchen/hob-kinds';
import type { KitchenUnitKey } from '../../../design/domain/kitchen/kitchen-units';
import { cargoTierRange } from '../../../furniture/domain/kitchen/cargo-sizes';
import { cornerConstructionSchema, cornersSchema } from './corner-schema';
import { wallStripsSchema } from './strip-schema';
import { PAINT_ID } from '../../../room/domain/paints/paint-catalogue';
import { createProjectMigrations } from './project-migrations';
import { createCabinetAgreement } from './cabinet-agreement';

import {
  id, finite, positive, nonnegative, count, kindEnum, purposeEnum, construction, fittingHeightsMm, sizeLimitsMm, pieceLength, name, panelThicknessMm,
  area, editorLayout, shape, preferences, isPlatformUnit, openingKind, boundary,
} from './project-schema-parts';

export function createProjectCodec({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createProjectCodec');
  const { migrateProject } = createProjectMigrations({ studioCtx });
  const { readSaved, asRead } = createMergedFittings({ studioCtx });
  const { collectionId } = createCollectionIds({ studioCtx });
  const { cabinetIssues } = createCabinetAgreement({ studioCtx });
  const editorItemFor = () => z.strictObject({
    id:id.optional(), thicknessMm: panelThicknessMm,
    decorId: collectionId('materials', { zone: 'carcass' }).optional(),
    k: kindEnum,
    f: z.enum(['Oak','White','Walnut','Graphite','Sage']).nullable().optional(),
    decor: z.string().min(1).max(120).optional(),
    h: pieceLength('h').nonnegative(), purpose: purposeEnum.optional(),
    w: pieceLength('w').positive().optional(), x: nonnegative.optional(), y: nonnegative.optional(), ax: z.enum(['l','c','r']).optional(),
    front: z.boolean().optional(), boxes: count.optional(), hinge: z.enum(['left', 'right']).optional(), tray: z.enum(['flat', 'angled']).optional(), set: z.literal('low').optional(),
    // Its own front's style and handle (a drawer's, a pull-out's); absent: the piece's.
    style: collectionId('front-styles').optional(), handle: createHandleOverrideSchema(studioCtx).optional(),
    // A Shelves fitting's shelves, each one's height above its bottom (kitchen/cupboard-shelves.ts).
    shelves: z.array(z.union([positive.max(PIECE_ENVELOPE.h[1]), z.object({ at: positive.max(PIECE_ENVELOPE.h[1]), held: z.enum(['pins', 'fixed']) })])).max(40).optional(),
    tiers: count.min(cargoTierRange().min).max(cargoTierRange().max).optional(), basketStyle: z.enum(['wire', 'solid']).optional(), cargoMount: z.enum(['left', 'right', 'bottom']).optional(),
  });
  const editorDividerFor = () => z.strictObject({
    id:id.optional(),
    thicknessMm: panelThicknessMm,
    decorId: collectionId('materials', { zone: 'carcass' }).optional(),
    i: count.max(5), orientation:z.enum(['horizontal','vertical']), want: nonnegative.optional(), roofFit: z.boolean().optional(), held: z.literal('pins').optional(),
    x: nonnegative.optional(), y: nonnegative.optional(), x0: nonnegative.optional(), x1: positive.optional(), y0: nonnegative.optional(), y1: positive.optional(),
    area:area.optional(),
  }).superRefine((d,ctx)=>{
    const valid=d.orientation==='horizontal'?d.x0!==undefined&&d.x1!==undefined&&d.x1>d.x0&&d.y!==undefined:d.x!==undefined&&d.y0!==undefined&&d.y1!==undefined&&d.y1>d.y0;
    if(!valid)ctx.addIssue({code:'custom',message:'Invalid divider extent'});
  });
  const itemFor = () => z.strictObject({
    editorItem: editorItemFor().optional(),
    id,
    kind: kindEnum,
    purpose: purposeEnum,
    width: pieceLength('w').positive(),
    height: pieceLength('h').nonnegative(),
    x: nonnegative,
    y: nonnegative,
    frontFacing: z.boolean(),
    boxes: count.nullable(),
    tiers: count.min(cargoTierRange().min).max(cargoTierRange().max).nullable().optional(),
    basketStyle: z.enum(['wire', 'solid']).nullable().optional(),
    cargoMount: z.enum(['left', 'right', 'bottom']).nullable().optional(),
  });
  const dividerFor = () => z.strictObject({
    editorDivider: editorDividerFor().optional(),
    id, orientation: z.enum(['horizontal', 'vertical']),
    x: nonnegative, y: nonnegative, length: positive, thickness: positive,
  });
  const sectionFor = () => z.strictObject({
    id, width: pieceLength('w').positive(), openFloor: z.literal(true).optional(), items: z.array(itemFor()), dividers: z.array(dividerFor()),
  });
  function buildWardrobeSchema(methods: MethodRegistry) {
    return z.strictObject({
      editorLayout: editorLayout.optional(),
      id, name,
      dimensions: z.strictObject({ width: positive, height: positive, depth: positive }),
      position: z.strictObject({ x: finite, y: nonnegative, z: finite }),
      rotation: finite,
      finish: z.enum(['Oak', 'White', 'Walnut', 'Graphite', 'Sage']),
      construction: z.strictObject({ joints: z.enum(JOINT_SYSTEMS), back: z.enum(BACK_FIXINGS),
        shelfThicknessMm: construction('shelfThickness'), panelThicknessMm: construction('carcassThickness'),
        drawerThicknessMm: construction('drawerThickness'),
        backThicknessMm: construction('backThickness'), backLipMm: construction('backGrooveLip'),
        partitionSetbackMm: construction('partitionSetback'), fittingSetbackMm: construction('fittingSetback'),
        innerFrontGapMm: construction('innerFrontGap'), innerFrontRevealMm: construction('innerFrontReveal'),
        innerFrontSideGapMm: construction('innerFrontSideGap'), handleHeightMm: construction('handleHeight'),
        railDropMm: construction('railDrop'), minHangingDepthMm: construction('minHangingDepth'),
        kitchenShelfBackGapMm: construction('kitchenShelfBackGap'), kitchenShelfFrontInsetMm: construction('kitchenShelfFrontInset'),
        kitchenShelfSideGapMm: construction('kitchenShelfSideGap'), worktopOverhangMm: construction('worktopOverhang'),
        endPanelThicknessMm: construction('endPanelDefaultThickness'),
        ventGrilleWidthMm: construction('ventGrilleWidth'), ventGrilleHeightMm: construction('ventGrilleHeight'),
        stockLengthMm: construction('stockLength'), stockWidthMm: construction('stockWidth'),
        sawKerfMm: construction('sawKerf'), stockTrimMm: construction('stockTrim'), edgePreMillMm: construction('edgePreMill'), ...cornerConstructionSchema,
        topRailDepthMm: construction('topRailDepth'), wallStripOverMm: construction('wallStripOver'), topThicknessMm: construction('topThickness'),
        topFrontReachMm: construction('topFrontReach'), topSideReachMm: construction('topSideReach'), topEdgeRadiusMm: construction('topEdgeRadius'),
        topSlantEdgeMm: construction('topSlantEdge'), fittingHeightsMm: fittingHeightsMm.optional(),
        sizeLimitsMm: sizeLimitsMm.optional(),
        legFinish: z.enum(LEG_FINISH_KEYS).optional(),
        stockBacked: z.array(z.enum(BOARD_STOCK_ROLES)).max(BOARD_STOCK_ROLES.length).optional(),
        methods: methodsSchema(methods).optional(), hardware: createHardwareSchema(studioCtx).optional() }).transform(withoutDroppedMethods).optional(),
      materials: createMaterialsSchema(studioCtx).optional(), plinthHeight: construction('plinthHeight'), cornerStrip: construction('cornerStrip'),
      plinthSetback: construction('plinthSetback'), stands: z.enum(PIECE_STANDS).optional(), drawerFronts: z.literal('overlay').optional(),
      dividersPartDoors: z.literal(true).optional(), wallStrips: wallStripsSchema.optional(),
      fridgeSplit: construction('fridgeSplit'),
      leftPanelThickness: construction('leftPanelThickness'),
      rightPanelThickness: construction('rightPanelThickness'),
      endPanelThickness: construction('endPanelThickness'),
      endPanelSides: z.array(z.union([z.literal(-1), z.literal(1)])).max(2).optional(),
      ventilationWidth: construction('ventilationWidth'), ventilationHeight: construction('ventilationHeight'),
      frontThickness: construction('frontThickness'), worktopThickness: construction('worktopThickness'), hobKind: collectionId<HobKind>('hob-kinds').optional(),
      doors: z.enum(['none', 'solid', 'glass']),
      fronts: createFrontsSchema(studioCtx).optional(),
      sections: z.array(sectionFor()),
      shape: shape.optional(), corners: cornersSchema.optional(),
      // Furniture other than a wardrobe (furniture/domain). Absent in every older project.
      product: z.enum(['kitchen']).optional(),
      piecePreset: collectionId('piece-presets').optional(),
      // A platform unit, always: what builds, fits and checks the piece. A business's own unit type is saved beside it (B73).
      unit: collectionId<KitchenUnitKey>('kitchen-units')
        .refine(isPlatformUnit, { error: 'A kitchen cabinet\'s unit is a platform unit.' }).optional(),
      unitType: collectionId('kitchen-units').optional(),
      preferences,
    // Every setting saved as it is has its place above, or this does not compile (design/domain/design-settings.ts).
    } satisfies Readonly<Record<SavedAsIs, z.ZodType>> & Readonly<Record<string, z.ZodType>>).superRefine((cabinet, context) => {
      for (const issue of cabinetIssues(cabinet)) context.addIssue({ code: 'custom', ...issue });
    });
  }
  /** A saved room, checked against the studio's items (a furnishing's size and type). */
  const studioFor = () => z.strictObject({
    template: z.enum([...STUDIO_TEMPLATES.map(t => t.id), 'custom'] as unknown as [string, ...string[]]) as unknown as z.ZodEnum<{ [K in StudioTemplateId]: K }>,
    corners: z.array(z.strictObject({ id, x: finite, z: finite })),
    walls: z.array(z.strictObject({ id, a: id, b: id, thickness: positive, height: positive, ...boundary,
      color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(), finish: z.enum(['matte', 'eggshell', 'satin']).optional(),
      paint: z.string().regex(PAINT_ID).optional() })),
    openings: z.array(z.strictObject({ id, wall: id, kind: openingKind, offset: finite, width: positive, height: positive, sill: nonnegative,
      status: z.enum(SERVICE_STATUSES.map(s => s.key)).optional(), label: z.string().trim().max(80).optional(),
      hinge: z.enum(['left', 'right']).optional(), swing: z.enum(['in', 'out']).optional() })),
    ceilings: z.array(z.strictObject({ id, wall: id, run: z.enum(['along', 'across']), depth: positive, ...boundary, edgeRise: finite.optional(), profile: z.array(z.strictObject({ t: finite, y: nonnegative })) })).optional(),
    fixtures: z.array(fixtureSchema).optional(),
    furnishings: z.array(furnishingSchema).optional(),
    skirting: z.union([z.literal('none'), z.strictObject({ height: positive, thickness: positive })]).optional(),
  }).transform(room => cleanStudio(room as Studio)).superRefine((room, context) => {
    // Saved rooms may hold points that meet (from rounding in an earlier edit): they are cleaned above, then checked.
    for (const message of studioProblems(studioCtx, room)) context.addIssue({ code: 'custom', message: `Studio: ${message}` });
  });

  function schemasFor(methods: MethodRegistry) {
    const existing = schemaCache.get(studioCtx)?.get(methods);
    if (existing) return existing;
    const project = z.strictObject({
      schemaVersion: z.literal(1), id, name, units: z.literal('cm'), wardrobes: z.array(buildWardrobeSchema(methods)),
      studio: studioFor().optional(), maxReach: z.number().min(100).max(250).optional(),
    }).superRefine((doc, context) => {
      const ids = new Set<string>([doc.id]);
      const cabinetIds = new Set<number>();
      const check = (entity: { id: string }) => {
        if (ids.has(entity.id)) context.addIssue({ code: 'custom', message: `Duplicate entity ID: ${entity.id}` });
        ids.add(entity.id);
      };
      for (const cabinet of doc.wardrobes) {
        check(cabinet);
        if (cabinet.editorLayout) {
          const cabId = cabinet.editorLayout.cabinetId;
          if (cabinetIds.has(cabId)) context.addIssue({ code: 'custom', message: 'Duplicate editor cabinet ID' });
          cabinetIds.add(cabId);
        }
        for (const bay of cabinet.sections) {
          check(bay);
          bay.items.forEach(check);
          bay.dividers.forEach(check);
        }
      }
    }) as unknown as z.ZodType<ProjectDocument>;
    const stored = z.strictObject({
      document: project,
      revision: z.number().int().positive(),
      updatedAt: z.iso.datetime(),
    }) as unknown as z.ZodType<StoredProject>;
    const entry = { project, stored };
    if (!schemaCache.has(studioCtx)) schemaCache.set(studioCtx, new WeakMap());
    schemaCache.get(studioCtx)!.set(methods, entry);
    return entry;
  }

  /** Unknown versions are rejected, never reset or written over; older forms of version 1 are migrated (readSaved before
   * they are checked, migrateProject after, given the cupboards readSaved took out), then checked again. This validates persisted shape; geometry rules belong in the domain layer. */
  function parseProject(value: unknown, methods: MethodRegistry = METHODS): ProjectDocument {
    const read = readSaved(value), parsed = schemasFor(methods).project.parse(read.document), migrated = migrateProject(parsed, read.cupboards);
    return migrated === parsed ? parsed : schemasFor(methods).project.parse(migrated);
  }
  /** A project checked as it was saved, in whatever form of version 1 it was saved in: not migrated. */
  function validateProject(value: unknown, methods: MethodRegistry = METHODS): ProjectDocument {
    // Designs saved by the reverted fixtures build (version 3) open with what this editor can build of them.
    return schemasFor(methods).project.parse(asRead(value));
  }

  function parseStoredProject(value: unknown, methods: MethodRegistry = METHODS): StoredProject {
    const read = value !== null && typeof value === 'object' && 'document' in value ? readSaved(value.document) : undefined;
    const parsed = schemasFor(methods).stored.parse(read ? { ...value as object, document: read.document } : value), document = migrateProject(parsed.document, read?.cupboards);
    return document === parsed.document ? parsed : { ...parsed, document: schemasFor(methods).project.parse(document) };
  }
  function serializeProject(project: ProjectDocument, methods: MethodRegistry = METHODS): string {
    return JSON.stringify(parseProject(project, methods), null, 2);
  }
  function deserializeProject(json: string, methods: MethodRegistry = METHODS): ProjectDocument {
    return parseProject(JSON.parse(json) as unknown, methods);
  }
  return { parseProject, validateProject, parseStoredProject, serializeProject, deserializeProject };
}
type Schemas = { project: z.ZodType<ProjectDocument>; stored: z.ZodType<StoredProject> };
const schemaCache = new WeakMap<StudioContext, WeakMap<MethodRegistry, Schemas>>();
