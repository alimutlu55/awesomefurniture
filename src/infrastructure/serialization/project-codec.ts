import { SERVICE_STATUSES } from '../../domain/studio/service-status';
import { WardrobePlanner } from '../../domain/planner/wardrobe-planner.js';
import { z } from 'zod';
import type { KnownItems } from '../../domain/catalog/known-items';
import { materialsSchemaFor } from './materials-schema';
import { collectionId } from './collection-id';
import { methodsSchema, withoutDroppedMethods } from './methods-schema';
import { hardwareSchema } from './hardware-schema';
import { METHODS } from '../../domain/construction/methods';
import type { MethodRegistry } from '../../domain/construction/method-registry';
import { fixtureSchema, furnishingSchema } from './fixture-schema';
import { asRead, readSaved } from './merged-fittings';
import type { ProjectDocument } from '../../domain/project/project';
import type { StoredProject } from '../../application/ports/project-repository';
import { POSSESSIONS, possession } from '../../domain/wardrobe/possessions';
import { PIECE_ENVELOPE, withinPieceEnvelope } from '../../domain/furniture/piece-envelope';
import { parameter, type ParameterKey } from '../../domain/construction/parameters';
import { parameterSchema } from './parameter-schema';
import { MAX_REACH, MIN_REACH } from '../../domain/wardrobe/max-reach';
import { LONG_DROP, MAX_GROWTH_PERCENT } from '../../domain/wardrobe/profile-limits';
import { ALL_PURPOSES } from '../../domain/wardrobe/purposes';
import { sameBoardStock } from '../../domain/materials/material-stocks';
import { isDrawerBoxFitting } from '../../domain/make/board-values';
import { BACK_FIXINGS, BOARD_STOCK_ROLES, JOINT_SYSTEMS } from '../../domain/make/make-construction';
import { horizontalDividerUnderside, PIECE_STANDS, plinthOf, wardrobeDividerThickness, wardrobePanelThickness } from '../../domain/wardrobe/carcass';
import type { Needs } from '../../domain/wardrobe/possessions';
import type { ItemKind, StoragePurpose } from '../../domain/wardrobe/wardrobe';
import { FITTING_KINDS, HEIGHT_SET_KINDS, fittingHeightPlatformMm } from '../../domain/wardrobe/fittings';
import { fittingHeightKeys } from '../../domain/make/fitting-size-parameters';
import type { FittingHeightsMm, SizeLimitsMm } from '../../domain/make/make-construction';
import { frontsSchemaFor } from './fronts-schema';
import { frontsProblems } from '../../domain/wardrobe/front-styles';
import { STUDIO_TEMPLATES } from '../../domain/studio/studio-templates';
import type { StudioTemplateId } from '../../domain/studio/studio-templates';
import { studioProblems } from '../../domain/studio/studio-validation';
import { cleanStudio } from '../../domain/studio/studio-clean';
import type { Studio } from '../../domain/studio/studio';
import { OPENING_KINDS } from '../../domain/studio/wall-utilities';
import { installationKind, KITCHEN_UNIT_KEYS, kitchenUnit, type KitchenUnitKey } from '../../domain/kitchen/kitchen-units';
import { cargoTierRange } from '../../domain/kitchen/cargo-pullout';
import { isCornerCurve } from '../../domain/wardrobe/shape/corners';
import { SHAPE_TEMPLATE_IDS, maxHeight, resolveShape, shapeProblems } from '../../domain/wardrobe/shape/wardrobe-shape';
import { PAINT_ID } from '../../domain/studio/paints/paint-catalogue';
import { migrateProject } from './project-migrations';

const id = z.string().trim().min(1);
const finite = z.number().finite();
const positive = finite.positive();
const nonnegative = finite.nonnegative();
const count = nonnegative.int();
// Fitting kinds, purposes and needs come from the registries: a new entry is accepted here with no edit.
const kindEnum = z.enum(FITTING_KINDS as unknown as [string, ...string[]]) as unknown as z.ZodEnum<{ [K in ItemKind]: K }>;
const purposeEnum = z.enum(ALL_PURPOSES as unknown as [string, ...string[]]) as unknown as z.ZodEnum<{ [K in StoragePurpose]: K }>;
// No one owns more of a thing than its possession allows (the same limit as the inventory fields).
const needCount = (max: number, required: boolean) => required ? count.max(max) : count.max(max).optional();
const needsSchema = z.strictObject(Object.fromEntries(POSSESSIONS.map(p => [p.key, needCount(p.need.max, p.engine === 'bespoke')]))) as unknown as z.ZodType<Needs>;
/** A construction setting: never beyond what can be built, as its registry entry says (domain/construction). Older designs
 * saved thinner fronts or worktops than any real board; they open at the thinnest real one. A corner strip of 0 is "not
 * set" (the usual 4 cm), and stays so. */
const construction = (key: ParameterKey) => parameterSchema(parameter(key));
/** One length inside a piece: no longer than the largest piece. */
/** Each fitting kind's saved heights (B50), generated from the kinds with height settings: each side as its parameter
 * accepts it, the lowest no higher than the highest (a missing side reads the entry's). */
const fittingHeightsMm = z.strictObject(Object.fromEntries(HEIGHT_SET_KINDS.map(kind => {
  const keys = fittingHeightKeys(kind), platform = fittingHeightPlatformMm(kind);
  return [kind, z.strictObject({ min: construction(keys.min), max: construction(keys.max) })
    .refine(h => (h.min ?? platform.min) <= (h.max ?? platform.max), 'The lowest height may not be above the highest.').optional()];
}))) as unknown as z.ZodType<FittingHeightsMm>;
/** A piece's saved size limits (B15): the size kind they were written for, and whole positive mm on each axis, the
 * narrowest no wider than the widest. Whether they fit the kind is the leaf's to say (furniture/size-limit-values.ts). */
const sizeLimitMm = z.strictObject({ min: finite.int().positive().optional(), max: finite.int().positive().optional() })
  .refine(l => l.min === undefined || l.max === undefined || l.min <= l.max, 'The smallest size may not be above the largest.').optional();
const sizeLimitsMm = z.strictObject({ kind: z.string().refine(kind => kind.trim().length > 0), w: sizeLimitMm, h: sizeLimitMm, d: sizeLimitMm }) as unknown as z.ZodType<SizeLimitsMm>;
const pieceLength = (axis: 'w' | 'h') => finite.max(PIECE_ENVELOPE[axis][1]);
const reach = finite.min(MIN_REACH).max(MAX_REACH);
const name = z.string().trim().min(1).max(120);
const panelThicknessMm = construction('shelfThickness');
const editorItemFor = (known: KnownItems) => z.strictObject({
  id:id.optional(),
  thicknessMm: panelThicknessMm,
  decorId: collectionId(known, 'materials', { zone: 'carcass' }).optional(),
  k: kindEnum,
  f: z.enum(['Oak','White','Walnut','Graphite','Sage']).nullable().optional(),
  decor: z.string().min(1).max(120).optional(),
  h: pieceLength('h').nonnegative(), purpose: purposeEnum.optional(),
  w: pieceLength('w').positive().optional(), x: nonnegative.optional(), y: nonnegative.optional(), ax: z.enum(['l','c','r']).optional(),
  front: z.boolean().optional(), boxes: count.optional(), hinge: z.enum(['left', 'right']).optional(),
  // A Shelves fitting's shelves, each one's height above its bottom (kitchen/cupboard-shelves.ts).
  shelves: z.array(z.union([positive.max(PIECE_ENVELOPE.h[1]), z.object({ at: positive.max(PIECE_ENVELOPE.h[1]), held: z.enum(['pins', 'fixed']) })])).max(40).optional(),
  tiers: count.min(cargoTierRange().min).max(cargoTierRange().max).optional(), basketStyle: z.enum(['wire', 'solid']).optional(), cargoMount: z.enum(['left', 'right', 'bottom']).optional(),
});
const area = z.strictObject({x0:nonnegative,x1:positive,y0:nonnegative,y1:positive});
const editorDividerFor = (known: KnownItems) => z.strictObject({
  id:id.optional(),
  thicknessMm: panelThicknessMm,
  decorId: collectionId(known, 'materials', { zone: 'carcass' }).optional(),
  i: count.max(5), orientation:z.enum(['horizontal','vertical']), want: nonnegative.optional(), roofFit: z.boolean().optional(), held: z.literal('pins').optional(),
  x: nonnegative.optional(), y: nonnegative.optional(), x0: nonnegative.optional(), x1: positive.optional(), y0: nonnegative.optional(), y1: positive.optional(),
  area:area.optional(),
}).superRefine((d,ctx)=>{
  const valid=d.orientation==='horizontal'?d.x0!==undefined&&d.x1!==undefined&&d.x1>d.x0&&d.y!==undefined:d.x!==undefined&&d.y0!==undefined&&d.y1!==undefined&&d.y1>d.y0;
  if(!valid)ctx.addIssue({code:'custom',message:'Invalid divider extent'});
});
const editorLayout = z.strictObject({
  cabinetId:count.positive(), weights:z.array(positive).length(6), reachStd:reach.optional(), engaged:z.boolean().optional(), reachLine:z.boolean().optional(),
  doorHang:z.enum(['left','right']).optional(),
  proposal:z.strictObject({title:z.string(),summary:z.string()}).nullable(),
});
const shape = z.strictObject({
  template: z.enum(SHAPE_TEMPLATE_IDS),
  back: z.array(positive).min(2).max(40).optional(),
  top: z.array(z.strictObject({ x: nonnegative, y: positive, partition: count.max(4).optional() })).min(2).max(40),
});
/** A piece's rounded corners (piece-corners.ts): a leg on the cornerRadius parameter's platform, a curve the registry knows,
 * and which corners. Optional: every design saved before has none. */
const corners = z.strictObject({
  r: construction('cornerRadius'), curve: z.string().refine(isCornerCurve, 'Unknown corner curve').optional(),
  topLeft: z.literal(true).optional(), topRight: z.literal(true).optional(), bottomLeft: z.literal(true).optional(), bottomRight: z.literal(true).optional(),
});
const itemFor = (known: KnownItems) => z.strictObject({
  editorItem: editorItemFor(known).optional(),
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
const dividerFor = (known: KnownItems) => z.strictObject({
  editorDivider: editorDividerFor(known).optional(),
  id, orientation: z.enum(['horizontal', 'vertical']),
  x: nonnegative, y: nonnegative, length: positive, thickness: positive,
});
const sectionFor = (known: KnownItems) => z.strictObject({
  id, width: pieceLength('w').positive(), items: z.array(itemFor(known)), dividers: z.array(dividerFor(known)),
});
const preferences = z.strictObject({
  boxWidth:positive.max(100).optional(), boxHeight:positive.max(60).optional(), boxDepth:positive.max(100).optional(),
  composition:z.enum(['balanced','storage']).optional(),
  needs: needsSchema,
  reach, longDrop: finite.min(LONG_DROP.min).max(LONG_DROP.max),
  upper: z.enum(['none', 'auto', 'more', 'fill']),
  drawers: z.enum(['none', 'auto', 'more']),
  allowLift: z.boolean(), density: z.enum(['compact', 'comfort', 'spacious']),
  growth: nonnegative.max(MAX_GROWTH_PERCENT), jackets: count.max(possession('short')!.need.max), coats: count.max(possession('long')!.need.max),
  accessible: z.boolean(), budget: nonnegative,
});
/** No unit, or a platform one: an unknown or own id is refused by path, never read (`kitchenUnit` throws for it). */
const isPlatformUnit = (unit: string | undefined) => unit === undefined || (KITCHEN_UNIT_KEYS as readonly string[]).includes(unit);

function buildWardrobeSchema(known: KnownItems, methods: MethodRegistry) {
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
      sawKerfMm: construction('sawKerf'), stockTrimMm: construction('stockTrim'),
      contourLeastRadiusMm: construction('contourLeastRadius'), kerfWidthMm: construction('kerfWidth'), kerfSkinMm: construction('kerfSkin'),
      kerfLeastRadiusMm: construction('kerfLeastRadius'), laminateLayerMm: construction('laminateLayer'),
      laminateLeastRadiusMm: construction('laminateLeastRadius'),
      fittingHeightsMm: fittingHeightsMm.optional(),
      sizeLimitsMm: sizeLimitsMm.optional(),
      stockBacked: z.array(z.enum(BOARD_STOCK_ROLES)).max(BOARD_STOCK_ROLES.length).optional(),
      methods: methodsSchema(methods).optional(), hardware: hardwareSchema(known).optional() }).transform(withoutDroppedMethods).optional(),
    materials: materialsSchemaFor(known).optional(), plinthHeight: construction('plinthHeight'), cornerStrip: construction('cornerStrip'),
    plinthSetback: construction('plinthSetback'), stands: z.enum(PIECE_STANDS).optional(), drawerFronts: z.literal('overlay').optional(),
    fridgeSplit: construction('fridgeSplit'),
    leftPanelThickness: construction('leftPanelThickness'),
    rightPanelThickness: construction('rightPanelThickness'),
    endPanelThickness: construction('endPanelThickness'),
    endPanelSides: z.array(z.union([z.literal(-1), z.literal(1)])).max(2).optional(),
    ventilationWidth: construction('ventilationWidth'), ventilationHeight: construction('ventilationHeight'),
    frontThickness: construction('frontThickness'), worktopThickness: construction('worktopThickness'),
    doors: z.enum(['none', 'solid', 'glass']),
    fronts: frontsSchemaFor(known).optional(),
    sections: z.array(sectionFor(known)),
    shape: shape.optional(), corners: corners.optional(),
    // Furniture other than a wardrobe (domain/furniture). Absent in every older project.
    product: z.enum(['kitchen']).optional(),
    piecePreset: collectionId(known, 'piece-presets').optional(),
    // A platform unit, always: what builds, fits and checks the piece. A business's own unit type is saved beside it (B73).
    unit: collectionId<KitchenUnitKey>(known, 'kitchen-units')
      .refine(isPlatformUnit, { error: 'A kitchen cabinet\'s unit is a platform unit.' }).optional(),
    unitType: collectionId(known, 'kitchen-units').optional(),
    preferences,
  }).superRefine((cabinet, context) => {
  const fail = (message: string) => context.addIssue({code:'custom', message});
  // Its unit is already refused by path; no rule below can read a piece of a unit nothing builds.
  if (!isPlatformUnit(cabinet.unit)) return;
  const close = (a: number, b: number) => Math.abs(a-b)<.001;
  const { width: w, height: h, depth: d } = cabinet.dimensions;
  if (!withinPieceEnvelope({ w, h, d }, cabinet.position)) fail(`A piece must be ${PIECE_ENVELOPE.w.join('–')} cm wide, `
    + `${PIECE_ENVELOPE.h.join('–')} cm tall and ${PIECE_ENVELOPE.d.join('–')} cm deep, and stand within 50 m of the room.`);
  if ((cabinet.product === 'kitchen') !== (cabinet.unit !== undefined)) fail('A kitchen cabinet names its unit, and only a kitchen cabinet has one.');
  if (cabinet.product === 'kitchen' && cabinet.piecePreset) fail('A kitchen cabinet uses its unit for its fitting context.');
  if (cabinet.unitType !== undefined) {
    const type = known.get('kitchen-units', cabinet.unitType)?.item;
    const at = (message: string) => context.addIssue({ code: 'custom', message, path: ['unitType'] });
    if (cabinet.product !== 'kitchen') at('Only a kitchen cabinet has a unit type.');
    else if (type && type.id === type.unit) at('A platform unit is saved as unit alone; unitType names a business\'s own unit type.');
    else if (type && type.unit !== cabinet.unit) at(`A ${type.name} is based on a ${kitchenUnit(type.unit).name}, not a ${kitchenUnit(cabinet.unit).name}.`);
  }
  if (cabinet.materials?.worktopDecorId && cabinet.product !== 'kitchen') fail('Only kitchen furniture has a worktop decor.');
  const carcassSku = cabinet.materials?.carcassDecorId
    ? known.get('materials', cabinet.materials.carcassDecorId)?.item : undefined;
  const stockBacked = cabinet.construction?.stockBacked ?? [];
  if (stockBacked.includes('back')) {
    const backingSku = cabinet.materials?.backingDecorId
      ? known.get('materials', cabinet.materials.backingDecorId)?.item : undefined;
    if (!backingSku || !backingSku.allowedZones.includes('backing')
      || backingSku.thicknessMm !== cabinet.construction?.backThicknessMm) {
      fail('Back stock must be a backing material that matches the saved back thickness.');
    }
  }
  if (stockBacked.includes('front')) {
    const frontSku = cabinet.materials?.frontDecorId ? known.get('materials', cabinet.materials.frontDecorId)?.item : undefined;
    if (!frontSku || !frontSku.allowedZones.includes('fronts') || cabinet.frontThickness === undefined
      || frontSku.thicknessMm !== Math.round(cabinet.frontThickness * 10)) {
      fail('Front stock must be a front material that matches the saved front thickness.');
    }
  }
  if (stockBacked.length > 0 && cabinet.materials) {
    const hasRole = (role: (typeof BOARD_STOCK_ROLES)[number]) => stockBacked.includes(role);
    const shelfSku = cabinet.materials.shelfDecorId
      ? known.get('materials', cabinet.materials.shelfDecorId)?.item : carcassSku;
    const drawerSku = cabinet.materials.drawerDecorId
      ? known.get('materials', cabinet.materials.drawerDecorId)?.item : carcassSku;
    const cabinetHasDrawers = cabinet.sections.some(sec => sec.items.some(it => isDrawerBoxFitting(it.editorItem?.k ?? it.kind)));
    if (hasRole('carcass') && cabinet.construction?.panelThicknessMm !== undefined
      && (!carcassSku || carcassSku.thicknessMm !== cabinet.construction.panelThicknessMm)) {
      fail('Carcass stock thickness must match the saved carcass thickness.');
    }
    if ((hasRole('shelf') || hasRole('carcass')) && cabinet.construction?.shelfThicknessMm !== undefined
      && (!shelfSku || shelfSku.thicknessMm !== cabinet.construction.shelfThicknessMm)) {
      fail('Shelf stock thickness must match the saved shelf thickness.');
    }
    if (hasRole('drawer') || hasRole('carcass')) {
      if (cabinet.construction?.drawerThicknessMm !== undefined) {
        if (!drawerSku || !drawerSku.allowedZones.includes('drawers') || drawerSku.thicknessMm !== cabinet.construction.drawerThicknessMm) {
          fail('Drawer stock must be drawer-eligible and match the saved drawer thickness.');
        }
      } else if (hasRole('drawer') || cabinetHasDrawers) {
        if (!drawerSku || !drawerSku.allowedZones.includes('drawers')) {
          fail('Drawer stock must be eligible for drawers.');
        }
      }
    }
  }
  for (const sec of cabinet.sections) {
    for (const part of [
      ...sec.items.map(it => it.editorItem),
      ...sec.dividers.map(d => d.editorDivider),
    ]) {
      if (!part?.decorId) continue;
      const partSku = known.get('materials', part.decorId)?.item;
      if (cabinet.materials?.carcassDecorId && (!carcassSku || !partSku || !sameBoardStock(carcassSku, partSku))) {
        fail('Part stock must belong to the carcass material family.');
      } else if (part.thicknessMm === undefined || !partSku || partSku.thicknessMm !== part.thicknessMm) {
        fail('Part stock thickness must match the saved part thickness.');
      }
    }
  }
  if (cabinet.fronts) for (const problem of frontsProblems(cabinet.fronts, cabinet.sections.length, known)) fail(problem);
  if (cabinet.editorLayout) {
    const n=cabinet.sections.length, weights=cabinet.editorLayout.weights;
    if(n<1 || n>6) fail('An editor wardrobe must have between one and six sections.');
    const total=weights.slice(0,n).reduce((a,b)=>a+b,0);
    cabinet.sections.forEach((section,i)=>{
      const width=installationKind(cabinet)?cabinet.dimensions.width:(cabinet.dimensions.width-(n+1)*wardrobePanelThickness(cabinet))*weights[i]!/total;
      if(!close(section.width,width)) fail('Section weights disagree with the canonical widths.');
    });
  }
  if (cabinet.shape) {
    // Skeletons are checked against the same rules the editor enforces.
    const n=cabinet.sections.length, resolved=resolveShape({w:cabinet.dimensions.width,h:cabinet.dimensions.height,n,wt:cabinet.sections.map(s=>s.width),shape:cabinet.shape,construction:cabinet.construction,product:cabinet.product});
    for (const problem of shapeProblems(resolved,cabinet.dimensions.width,wardrobePanelThickness(cabinet),plinthOf(cabinet))) fail('Invalid wardrobe shape: '+problem);
    if (!close(maxHeight(resolved),cabinet.dimensions.height)) fail('Wardrobe height disagrees with its shape.');
  }
  cabinet.sections.forEach((section,i)=>{
    const raw=section.items.map(it=>it.editorItem??{k:it.kind,h:it.height,w:it.width,x:it.x,y:it.y});
    const positions=WardrobePlanner.layoutSection(raw,section.width);
    section.items.forEach((it,j)=>{
      const hint=it.editorItem;
      if(!hint)return;
      const position=positions[j]!;
      if((hint.id!==undefined&&hint.id!==it.id) || hint.k!==it.kind || hint.h!==it.height || (hint.purpose!==undefined&&hint.purpose!==it.purpose) || (hint.front??false)!==it.frontFacing || (hint.boxes??null)!==it.boxes || (hint.tiers??null)!==(it.tiers??null) || (hint.basketStyle??null)!==(it.basketStyle??null) || (hint.cargoMount??null)!==(it.cargoMount??null) || !close(position.w,it.width) || !close(position.x0,it.x) || !close(position.y0,it.y)) fail('Item layout intent disagrees with the canonical item.');
    });
    section.dividers.forEach(d=>{
      const hint=d.editorDivider;
      if(!hint)return;
      const thickness=wardrobeDividerThickness(cabinet,hint);
      const x=hint.orientation==='horizontal'?hint.x0!:hint.x!-thickness/2;
      const y=hint.orientation==='horizontal'?horizontalDividerUnderside(hint.y!):hint.y0!;
      const length=hint.orientation==='horizontal'?hint.x1!-hint.x0!:hint.y1!-hint.y0!;
      if((hint.id!==undefined&&hint.id!==d.id) || hint.i!==i || hint.orientation!==d.orientation
        || !close(x,d.x) || !close(y,d.y) || !close(length,d.length) || !close(d.thickness,thickness)) fail('Divider layout intent disagrees with the canonical divider.');
    });
  });
  });
}
// A saved room must be buildable by the same rules the editor uses.
const openingKind = z.enum(OPENING_KINDS as unknown as [string, ...string[]]) as unknown as z.ZodEnum<{ [K in typeof OPENING_KINDS[number]]: K }>;
const outlinePoints = z.array(z.strictObject({ t: finite, y: finite, roof: z.boolean().optional(), pinned: z.boolean().optional() })).min(3);
const boundary = {
  outline: outlinePoints.optional(),
  section: outlinePoints.optional(),
  boundaryControls: z.array(z.strictObject({ index: z.number().int().nonnegative(), u: finite.min(0).max(1) })).optional(),
};
const studio = z.strictObject({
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
}).transform(room => cleanStudio(room as Studio)).superRefine((room, context) => {
  // Saved rooms may hold points that meet (from rounding in an earlier edit): they are cleaned above, then checked.
  for (const message of studioProblems(room)) context.addIssue({ code: 'custom', message: `Studio: ${message}` });
});
type Schemas = { project: z.ZodType<ProjectDocument>; stored: z.ZodType<StoredProject> };
const schemaCache = new WeakMap<KnownItems, WeakMap<MethodRegistry, Schemas>>();

function schemasFor(known: KnownItems, methods: MethodRegistry) {
  const existing = schemaCache.get(known)?.get(methods);
  if (existing) return existing;
  const project = z.strictObject({
    schemaVersion: z.literal(1), id, name, units: z.literal('cm'), wardrobes: z.array(buildWardrobeSchema(known, methods)),
    studio: studio.optional(), maxReach: z.number().min(100).max(250).optional(),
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
  if (!schemaCache.has(known)) schemaCache.set(known, new WeakMap());
  schemaCache.get(known)!.set(methods, entry);
  return entry;
}

/** Unknown versions are rejected, never reset or written over; older forms of version 1 are migrated (readSaved before
 * they are checked, migrateProject after, given the cupboards readSaved took out), then checked again. This validates persisted shape; geometry rules belong in the domain layer. */
export function parseProject(value: unknown, known: KnownItems, methods: MethodRegistry = METHODS): ProjectDocument {
  const read = readSaved(value), parsed = schemasFor(known, methods).project.parse(read.document), migrated = migrateProject(parsed, read.cupboards);
  return migrated === parsed ? parsed : schemasFor(known, methods).project.parse(migrated);
}
/** A project checked as it was saved, in whatever form of version 1 it was saved in: not migrated. */
export function validateProject(value: unknown, known: KnownItems, methods: MethodRegistry = METHODS): ProjectDocument {
  // Designs saved by the reverted fixtures build (version 3) open with what this editor can build of them.
  return schemasFor(known, methods).project.parse(asRead(value));
}

export function parseStoredProject(value: unknown, known: KnownItems, methods: MethodRegistry = METHODS): StoredProject {
  const read = value !== null && typeof value === 'object' && 'document' in value ? readSaved(value.document) : undefined;
  const parsed = schemasFor(known, methods).stored.parse(read ? { ...value as object, document: read.document } : value), document = migrateProject(parsed.document, read?.cupboards);
  return document === parsed.document ? parsed : { ...parsed, document: schemasFor(known, methods).project.parse(document) };
}
export function serializeProject(project: ProjectDocument, known: KnownItems, methods: MethodRegistry = METHODS): string {
  return JSON.stringify(parseProject(project, known, methods), null, 2);
}
export function deserializeProject(json: string, known: KnownItems, methods: MethodRegistry = METHODS): ProjectDocument {
  return parseProject(JSON.parse(json) as unknown, known, methods);
}
