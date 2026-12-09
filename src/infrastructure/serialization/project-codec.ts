import { SERVICE_STATUSES } from '../../domain/studio/service-status';
import { WardrobePlanner } from '../../domain/planner/wardrobe-planner.js';
import { z } from 'zod';
import { materialsSchema } from './materials-schema';
import { fixtureSchema, furnishingSchema } from './fixture-schema';
import { withoutRetiredFixtures } from './retired-fixtures';
import type { ProjectDocument } from '../../domain/project/project';
import type { StoredProject } from '../../application/ports/project-repository';
import { POSSESSIONS, possession } from '../../domain/wardrobe/possessions';
import { PIECE_ENVELOPE, withinPieceEnvelope } from '../../domain/furniture/piece-envelope';
import { KITCHEN_CONSTRUCTION_LIMITS, type KitchenConstructionKey } from '../../domain/kitchen/construction-limits';
import { MAX_REACH, MIN_REACH } from '../../domain/wardrobe/max-reach';
import { LONG_DROP, MAX_GROWTH_PERCENT } from '../../domain/wardrobe/profile-limits';
import { ALL_PURPOSES } from '../../domain/wardrobe/purposes';
import { BACK_FIXINGS, JOINT_SYSTEMS, SHELF_THICKNESS_MM } from '../../domain/make/make-construction';
import { PANEL } from '../../domain/wardrobe/catalog.js';
import { wardrobeDividerThickness, wardrobePanelThickness } from '../../domain/wardrobe/carcass';
import type { Needs } from '../../domain/wardrobe/possessions';
import type { ItemKind, StoragePurpose } from '../../domain/wardrobe/wardrobe';
import { FITTING_KINDS } from '../../domain/wardrobe/fittings';
import { PIECE_PRESET_IDS } from '../../domain/furniture/piece-presets';
import { frontsSchema } from './fronts-schema';
import { frontsProblems } from '../../domain/wardrobe/front-styles';
import { STUDIO_TEMPLATES } from '../../domain/studio/studio-templates';
import type { StudioTemplateId } from '../../domain/studio/studio-templates';
import { studioProblems } from '../../domain/studio/studio-validation';
import { cleanStudio } from '../../domain/studio/studio-clean';
import type { Studio } from '../../domain/studio/studio';
import { OPENING_KINDS } from '../../domain/studio/wall-utilities';
import { KITCHEN_UNIT_KEYS, installationKind } from '../../domain/kitchen/kitchen-units';
import { CARGO_TIERS } from '../../domain/kitchen/cargo-pullout';
import { SHAPE_TEMPLATE_IDS, maxHeight, resolveShape, shapeProblems } from '../../domain/wardrobe/shape/wardrobe-shape';
import { PAINT_ID } from '../../domain/studio/paints/paint-catalogue';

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
/** A kitchen construction setting: never beyond what can be built. Older designs saved thinner fronts or worktops than
 * any real board; they open at the thinnest real one. A corner strip of 0 is "not set" (the usual 4 cm), and stays so. */
const construction = (key: KitchenConstructionKey) => {
  const { min, max } = KITCHEN_CONSTRUCTION_LIMITS[key];
  return finite.min(0).max(max).transform(v => key === 'cornerStrip' && v === 0 ? v : Math.max(min, v)).optional();
};
/** One length inside a piece: no longer than the largest piece. */
const pieceLength = (axis: 'w' | 'h') => finite.max(PIECE_ENVELOPE[axis][1]);
const reach = finite.min(MIN_REACH).max(MAX_REACH);
const name = z.string().trim().min(1).max(120);
const panelThicknessMm = z.number().int().min(SHELF_THICKNESS_MM.min).max(SHELF_THICKNESS_MM.max).optional();
const editorItem = z.strictObject({
  id:id.optional(),
  thicknessMm: panelThicknessMm,
  k: kindEnum,
  f: z.enum(['Oak','White','Walnut','Graphite','Sage']).nullable().optional(),
  decor: z.string().min(1).max(120).optional(),
  h: pieceLength('h').nonnegative(), purpose: purposeEnum.optional(),
  w: pieceLength('w').positive().optional(), x: nonnegative.optional(), y: nonnegative.optional(), ax: z.enum(['l','c','r']).optional(),
  front: z.boolean().optional(), boxes: count.optional(), hinge: z.enum(['left', 'right']).optional(),
  tiers: count.min(CARGO_TIERS.min).max(CARGO_TIERS.max).optional(), basketStyle: z.enum(['wire', 'solid']).optional(), cargoMount: z.enum(['left', 'right', 'bottom']).optional(),
});
const area = z.strictObject({x0:nonnegative,x1:positive,y0:nonnegative,y1:positive});
const editorDivider = z.strictObject({
  id:id.optional(),
  thicknessMm: panelThicknessMm,
  i: count.max(5), orientation:z.enum(['horizontal','vertical']), want: nonnegative.optional(), roofFit: z.boolean().optional(),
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
const item = z.strictObject({
  editorItem: editorItem.optional(),
  id,
  kind: kindEnum,
  purpose: purposeEnum,
  width: pieceLength('w').positive(),
  height: pieceLength('h').nonnegative(),
  x: nonnegative,
  y: nonnegative,
  frontFacing: z.boolean(),
  boxes: count.nullable(),
  tiers: count.min(CARGO_TIERS.min).max(CARGO_TIERS.max).nullable().optional(),
  basketStyle: z.enum(['wire', 'solid']).nullable().optional(),
  cargoMount: z.enum(['left', 'right', 'bottom']).nullable().optional(),
});
const divider = z.strictObject({
  editorDivider: editorDivider.optional(),
  id, orientation: z.enum(['horizontal', 'vertical']),
  x: nonnegative, y: nonnegative, length: positive, thickness: positive,
});
const section = z.strictObject({
  id, width: pieceLength('w').positive(), items: z.array(item), dividers: z.array(divider),
});
const wardrobe = z.strictObject({
  editorLayout: editorLayout.optional(),
  id, name,
  dimensions: z.strictObject({ width: positive, height: positive, depth: positive }),
  position: z.strictObject({ x: finite, y: nonnegative, z: finite }),
  rotation: finite,
  finish: z.enum(['Oak', 'White', 'Walnut', 'Graphite', 'Sage']),
  construction: z.strictObject({ joints: z.enum(JOINT_SYSTEMS), back: z.enum(BACK_FIXINGS),
    shelfThicknessMm: panelThicknessMm, panelThicknessMm }).optional(),
  materials: materialsSchema.optional(), plinthHeight: construction('plinthHeight'), cornerStrip: construction('cornerStrip'),
  fridgeSplit: construction('fridgeSplit'),
  leftPanelThickness: construction('leftPanelThickness'),
  rightPanelThickness: construction('rightPanelThickness'),
  endPanelThickness: construction('endPanelThickness'),
  endPanelSides: z.array(z.union([z.literal(-1), z.literal(1)])).max(2).optional(),
  ventilationWidth: construction('ventilationWidth'), ventilationHeight: construction('ventilationHeight'),
  frontThickness: construction('frontThickness'), worktopThickness: construction('worktopThickness'),
  doors: z.enum(['none', 'solid', 'glass']),
  fronts: frontsSchema.optional(),
  sections: z.array(section),
  shape: shape.optional(),
  // Furniture other than a wardrobe (domain/furniture). Absent in every older project.
  product: z.enum(['kitchen']).optional(),
  piecePreset: z.enum(PIECE_PRESET_IDS).optional(),
  unit: z.enum(KITCHEN_UNIT_KEYS as unknown as [string, ...string[]]).optional() as unknown as z.ZodOptional<z.ZodEnum<{ [K in typeof KITCHEN_UNIT_KEYS[number]]: K }>>,
  preferences: z.strictObject({
    boxWidth:positive.max(100).optional(), boxHeight:positive.max(60).optional(), boxDepth:positive.max(100).optional(),
    composition:z.enum(['balanced','storage']).optional(),
    needs: needsSchema,
    reach, longDrop: finite.min(LONG_DROP.min).max(LONG_DROP.max),
    upper: z.enum(['none', 'auto', 'more', 'fill']),
    drawers: z.enum(['none', 'auto', 'more']),
    allowLift: z.boolean(), density: z.enum(['compact', 'comfort', 'spacious']),
    growth: nonnegative.max(MAX_GROWTH_PERCENT), jackets: count.max(possession('short')!.need.max), coats: count.max(possession('long')!.need.max),
    accessible: z.boolean(), budget: nonnegative,
  }),
}).superRefine((cabinet, context) => {
  const fail = (message: string) => context.addIssue({code:'custom', message});
  const close = (a: number, b: number) => Math.abs(a-b)<.001;
  const { width: w, height: h, depth: d } = cabinet.dimensions;
  if (!withinPieceEnvelope({ w, h, d }, cabinet.position)) fail(`A piece must be ${PIECE_ENVELOPE.w.join('–')} cm wide, `
    + `${PIECE_ENVELOPE.h.join('–')} cm tall and ${PIECE_ENVELOPE.d.join('–')} cm deep, and stand within 50 m of the room.`);
  if ((cabinet.product === 'kitchen') !== (cabinet.unit !== undefined)) fail('A kitchen cabinet names its unit, and only a kitchen cabinet has one.');
  if (cabinet.product === 'kitchen' && cabinet.piecePreset) fail('A kitchen cabinet uses its unit for its fitting context.');
  if (cabinet.materials?.worktopDecorId && cabinet.product !== 'kitchen') fail('Only kitchen furniture has a worktop decor.');
  if (cabinet.fronts) for (const problem of frontsProblems(cabinet.fronts, cabinet.sections.length)) fail(problem);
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
    for (const problem of shapeProblems(resolved,cabinet.dimensions.width,wardrobePanelThickness(cabinet))) fail('Invalid wardrobe shape: '+problem);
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
      const y=hint.orientation==='horizontal'?hint.y!-PANEL/2:hint.y0!;
      const length=hint.orientation==='horizontal'?hint.x1!-hint.x0!:hint.y1!-hint.y0!;
      if((hint.id!==undefined&&hint.id!==d.id) || hint.i!==i || hint.orientation!==d.orientation
        || !close(x,d.x) || !close(y,d.y) || !close(length,d.length) || !close(d.thickness,thickness)) fail('Divider layout intent disagrees with the canonical divider.');
    });
  });
});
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
const projectSchema = z.strictObject({
  schemaVersion: z.literal(1), id, name, units: z.literal('cm'), wardrobes: z.array(wardrobe), studio: studio.optional(), maxReach: z.number().min(100).max(250).optional(),
}).superRefine((project, context) => {
  const ids = new Set<string>([project.id]);
  const cabinetIds = new Set<number>();
  const check = (entity: { id: string }) => {
    if (ids.has(entity.id)) context.addIssue({ code: 'custom', message: `Duplicate entity ID: ${entity.id}` });
    ids.add(entity.id);
  };
  for (const cabinet of project.wardrobes) {
    check(cabinet);
    if(cabinet.editorLayout){
      const id=cabinet.editorLayout.cabinetId;
      if(cabinetIds.has(id)) context.addIssue({code:'custom',message:'Duplicate editor cabinet ID'});
      cabinetIds.add(id);
    }
    for (const bay of cabinet.sections) {
      check(bay);
      bay.items.forEach(check);
      bay.dividers.forEach(check);
    }
  }
});
const storedSchema = z.strictObject({
  document: projectSchema,
  revision: z.number().int().positive(),
  updatedAt: z.iso.datetime(),
});

/** Add explicit sequential migrations here when schemaVersion 2 is introduced.
 * Unknown versions are rejected, never silently reset or written over.
 * This validates persisted shape; geometry rules belong in the domain layer.
 */
export function parseProject(value: unknown): ProjectDocument {
  // Designs saved by the reverted fixtures build (version 3) open with what this editor can build of them.
  return projectSchema.parse(withoutRetiredFixtures(value));
}

export function parseStoredProject(value: unknown): StoredProject {
  const stored = value !== null && typeof value === 'object' && 'document' in value ? { ...value, document: withoutRetiredFixtures(value.document) } : value;
  return storedSchema.parse(stored);
}

export function serializeProject(project: ProjectDocument): string {
  return JSON.stringify(parseProject(project), null, 2);
}

export function deserializeProject(json: string): ProjectDocument {
  return parseProject(JSON.parse(json) as unknown);
}
