import { cornersSchema } from './corner-schema';
import { specStripsSchema } from './strip-schema';
import { METHODS } from '../../domain/construction/methods';
import { CORNER_CURVES } from '../../domain/wardrobe/shape/corners';
import { z } from 'zod';
import type { StudioContext } from '../../domain/catalog/studio-context';
import { requireStudioCtx } from '../../domain/catalog/studio-context';
import { DESIGN_SPEC_VERSION, type DesignSpec } from '../../domain/spec/design-spec';
import { STUDIO_TEMPLATES } from '../../domain/studio/studio-templates';
import { CEILING_SHAPES } from '../../domain/studio/studio-ceiling';
import { SHAPE_TEMPLATES } from '../../domain/wardrobe/shape/shape-templates';
import { purposesOf } from '../../domain/wardrobe/fittings';
import type { Purpose } from '../../domain/wardrobe/purposes';
import { POSSESSIONS, POSSESSION_KEYS } from '../../domain/wardrobe/possessions';
import { frontsProblems } from '../../domain/wardrobe/front-styles';
import { createFrontsSchema } from './fronts-schema';
import { sketchNodeSchema } from './sketch-schema';
import { handleSizeFits, type HandleDef, type HandleSize } from '../../domain/wardrobe/handles';
import { createCollectionIds } from './collection-id';
import { AGENT_STEPS, MAX_SPEC_STEPS, SPEC_STEPS } from '../../application/spec/spec-steps';
import { ROOM_STEPS } from '../../application/spec/room-steps';
import { PERSON_HEIGHT } from '../../domain/ergonomics/working-heights';
import { usedBy } from './project-schema-parts';
import { PIECE_USERS, type PieceUserDef } from '../../domain/ergonomics/piece-users';
import { MAX_REACH, MIN_REACH } from '../../domain/wardrobe/max-reach';
import { WALL_FINISHES } from '../../domain/studio/studio-paint';
import { DEFAULT_SKIRTING, SKIRTING_LIMITS } from '../../domain/studio/skirting';
import { FINISHES, FIXTURES } from '../../domain/studio/fixtures/fixture-kinds';
import { FURNISHING_FINISHES, FURNISHINGS } from '../../domain/studio/furnishings/furnishing-kinds';

/**
 * The design spec's shape (domain/spec/design-spec.ts), checked at the edge: by the editor before building,
 * and by a backend before storing, with the same rules. The allowed names come from the registries, so a new
 * room, ceiling shape, wardrobe shape or possession is accepted here without editing this file. The JSON
 * Schema published to agents (`createDesignSpecJsonSchema`) is generated from the same definition, with every
 * field described, so tools and docs never drift from what is accepted.
 */
/** A step's shape only: its name and plain fields. What each step takes is checked where it runs (spec-steps.ts), on the
 * piece as it stands by then, so the answer names the bays, fittings and items there are. */
const step = z.object({ do: z.enum(SPEC_STEPS.map(s => s.key) as [string, ...string[]]) }).catchall(z.union([z.string().max(80), z.number().finite()]));
const names = <T extends { id: string; name: string; description: string }>(list: readonly T[]) => list.map(t => t.id) as [string, ...string[]];
const described = (list: readonly { id: string; name: string; description: string }[]) => list.map(t => `"${t.id}" (${t.description})`).join(', ');
const cm = (what: string) => z.number().finite().describe(what + ', in centimetres');
const wall = z.number().int().min(1).describe('A wall by number: 1 is the back (the wardrobe wall), then 2 right, 3 front, 4 left');
/** The face of a wall a piece stands against: a wall between two rooms has one on each side. */
const wallSide = z.enum(['front', 'back']).describe('Which face of that wall: its front (its room side, the default) or its back, where the wall stands between two rooms').optional();
const place = z.strictObject({
  x: cm('Along wall 1, from the middle of the room (left is negative)'),
  z: cm("Out from wall 1's room face"),
  turn: z.number().finite().describe('The way it faces, degrees: 0 out from wall 1, 90 out from wall 4 (the left), 180 towards wall 1, -90 out from wall 2').optional(),
}).describe('Where it stands on the floor instead of against a wall: the middle of its footprint, and the way it faces (an island, a piece in the open)');

/** A point on the floor: `[x, z]`, the same x and z a piece's `place` and the report's corners use. */
const point = z.tuple([z.number().finite(), z.number().finite()]).describe('[x, z] on the floor, in centimetres');
const opening = z.strictObject({
  wall: wall.optional(),
  at: point.describe("Instead of \"wall\" and \"from\": where its middle is on the plan, [x, z]; it goes in the wall under that point").optional(),
  kind: z.enum(['door', 'window', 'archway']).describe('What it is: a door, a window, or an archway (an opening with no door in it)'),
  width: cm('Width').positive().optional(),
  height: cm('Height').positive().optional(),
  sill: cm("A window's sill height above the floor").min(0).optional(),
  from: cm("From the wall's left end (as you face it from inside) to the opening's left edge; centred when left out").min(0).optional(),
  hinge: z.enum(['left', 'right']).describe("A door's hinge side, seen from inside the room").optional(),
  swing: z.enum(['in', 'out']).describe('The way a door opens: into the room or out of it').optional(),
});

/** A fixture or a furnishing: its kind's names are checked where it is built, which answers with the kinds there are. */
/** A finish as a spec gives it: a group and one of its ids. */
const finishExample = (finishes: Readonly<Record<string, readonly { readonly id: string }[]>>) =>
  JSON.stringify(Object.fromEntries(Object.entries(finishes).slice(0, 1).map(([group, list]) => [group, list[0]!.id])));
const roomPiece = (placed: string, finishes: Readonly<Record<string, readonly { readonly id: string }[]>>) => z.strictObject({
  kind: z.string().max(40).describe('Its kind; left out only with "change"').optional(),
  change: z.number().int().min(1).describe('One already in the room (the design shown, with change_design), by its number in the report\'s list: changed or moved as the other fields say, not added').optional(),
  remove: z.boolean().describe('With "change": taken out').optional(),
  wall: wall.describe('The wall it is on; a furnishing without one goes ' + placed).optional(),
  at: cm("From the wall's left end inside to its middle; left out, the free place nearest the wall's middle").min(0).optional(),
  place: place.describe('A furnishing anywhere on the floor instead of by a wall: its middle (x, z) and the way it is turned').optional(),
  type: z.string().max(40).describe("One of its kind's types").optional(),
  setup: z.string().max(40).describe("A fixture fitted as one of its kind's setups says").optional(),
  width: cm('Width').positive().optional(),
  depth: cm('Depth').positive().optional(),
  height: cm('Height').positive().optional(),
  turn: z.number().finite().describe('A furnishing turned to this angle, degrees').optional(),
  finish: z.record(z.string().max(20), z.string().max(40), { error: `Give its finish by group, as ${finishExample(finishes)}.` }).describe("Its finishes by group, of its kind's groups").optional(),
});

const room = z.strictObject({
  template: z.enum(names(STUDIO_TEMPLATES)).describe('A built-in room: ' + described(STUDIO_TEMPLATES)).optional(),
  width: cm('Inside width of a rectangular room (along walls 1 and 3)').positive().optional(),
  depth: cm('Inside depth of a rectangular room (along walls 2 and 4)').positive().optional(),
  outline: z.array(point).min(3).max(60).describe('A plan drawn by its measurements: the corners of its outer walls in order round it, each on its wall\'s centre line; '
    + 'the walls close the outline and are numbered 1, 2, 3... as it goes').optional(),
  walls: z.array(z.strictObject({ from: point, to: point, thickness: cm('This wall\'s thickness').positive().optional(), height: cm('This wall\'s height').positive().optional() })).max(120)
    .describe('Walls drawn from point to point, at any angle, numbered after the outline\'s: the walls between rooms, or a whole plan without "outline". '
    + 'An end on a corner joins it; an end on a wall (its face or its middle) splits that wall there and joins it, so the rooms close').optional(),
  height: cm('Wall height, where the flat ceiling is').positive().optional(),
  thickness: cm('Wall thickness').positive().optional(),
  skirting: z.union([z.literal('none'), z.strictObject({
    height: cm('Its height').min(SKIRTING_LIMITS.minHeight).max(SKIRTING_LIMITS.maxHeight).optional(),
    thickness: cm('Its thickness').min(SKIRTING_LIMITS.minThickness).max(SKIRTING_LIMITS.maxThickness).optional() })])
    .describe(`The skirting board along the foot of the walls, or "none"; left out, one ${DEFAULT_SKIRTING.height} cm high and ${DEFAULT_SKIRTING.thickness} cm thick`).optional(),
  openings: z.array(opening).optional(),
  steps: z.array(z.object({ do: z.enum(ROOM_STEPS.map(s => s.key) as [string, ...string[]]) }).catchall(z.union([z.string().max(80), z.number().finite(), point])))
    .max(MAX_SPEC_STEPS).describe('Its walls, corners, doors and windows changed one action at a time, in order, before anything stands in it: '
    + ROOM_STEPS.map(s => `"${s.key}" (${Object.keys(s.fields).join(', ')})`).join(', ')).optional(),
  paint: z.array(z.strictObject({
    wall: wall.describe('The wall painted; left out, every wall').optional(),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/).describe('The colour, #rrggbb'),
    paint: z.string().max(80).describe("A maker's paint by id, given with its colour").optional(),
    finish: z.string().max(20).describe('Its finish: ' + WALL_FINISHES.map(f => `"${f.id}"`).join(', ')).optional(),
  })).max(40).describe('Wall paint').optional(),
  fixtures: z.array(roomPiece('to its wall', FINISHES)).max(40).describe('What is fitted to its walls: ' + FIXTURES.map(f => `"${f.key}" (${f.name}; types ${f.types.map(t => t.id).join(', ')}`
    + `${'setups' in f && f.setups ? '; setups ' + f.setups.map(x => x.id).join(', ') : ''}; finishes ${f.finishes.join(', ')})`).join(', ')).optional(),
  furnishings: z.array(roomPiece('where its kind goes, after the furniture', FURNISHING_FINISHES)).max(40).describe('What stands on its floor: '
    + FURNISHINGS.map(f => `"${f.key}" (${f.name}; types ${f.types.map(t => t.id).join(', ')}; finishes ${f.finishes.join(', ')})`).join(', ')).optional(),
}).describe('The room: a built-in one by name, a rectangle by width and depth, or any plan drawn wall by wall ("outline", "walls"), of one room or several');

const ceiling = z.strictObject({
  wall,
  shape: z.enum(names(CEILING_SHAPES)).describe('What comes down from the ceiling along this wall: ' + described(CEILING_SHAPES)),
  points: z.array(z.tuple([cm('From the wall\'s left end inside (from the wall, for a sloped ceiling)'), cm('Height of the underside above the floor')]))
    .min(2).describe('Its own profile, left to right, instead of the shape\'s; two points at one position make a vertical step').optional(),
  depth: cm('How far it reaches into the room from the wall').positive().optional(),
  flip: z.boolean().describe('Turned end for end along its wall').optional(),
});

const needs = z.strictObject(Object.fromEntries(POSSESSIONS.map(p => [p.key, z.number().int().min(0).max(p.need.max).describe(p.label).optional()])))
  .describe('What it should hold, by item: ' + POSSESSION_KEYS.join(', '));

const cache = new WeakMap<StudioContext, z.ZodType<DesignSpec>>();

export function createDesignSpecSchema(studioCtx: StudioContext): z.ZodType<DesignSpec> {
  const { collectionId } = createCollectionIds({ studioCtx });
  const existing = cache.get(studioCtx);
  if (existing) return existing;
  const openingStops = z.array(z.string().regex(/^\d+\.\d+\.\d+$/)).max(256)
    .describe('Leaves fitted with 90° hinge stops, keyed bay.row.leaf from zero').optional();
  const stepsOf = z.array(step).max(MAX_SPEC_STEPS).describe('What is done to it after the rest is built, one action each, in order, as a person does it in the editor. '
    + 'Each has "do" and that step\'s own fields: ' + AGENT_STEPS.map(s => `"${s.key}" (${Object.keys(s.fields).join(', ')})`).join(', ')
    + '. A bay and a fitting are given by number from 1, as the report lists them; a door by its opening, "bay.row" from 0').optional();
  const handle = z.strictObject({
    kind: collectionId('handles').describe('The handle: ' + studioCtx.offered('handles').map(h => `"${h.id}" (${h.label})`).join(', ')).optional(),
    size: z.union([z.number().int().positive(), z.literal('full')]).describe('Centre-to-centre in mm, or "full" for a full-height handle').optional(),
    finish: collectionId('handle-finishes').describe('Its finish: ' + studioCtx.offered('handle-finishes').map(f => `"${f.id}" (${f.label})`).join(', ')).optional(),
  }).describe('Its handles; left out, a 128 mm bar').optional();
  const doors = z.enum(['none', 'hinged', 'glass']).describe('Its doors: "none" (open, the default), "hinged", or "glass"').optional();
  /** A piece's fronts and handle checked together, as a saved design's are. */
  const dressed = (w: { fronts?: unknown; handle?: { kind?: string | undefined; size?: HandleSize | undefined } | undefined }, context: z.RefinementCtx) => {
    if (w.fronts) for (const message of frontsProblems(studioCtx, w.fronts as never, undefined)) context.addIssue({ code: 'custom', path: ['fronts'], message });
    const kind = w.handle?.kind ?? 'bar';
    // A kind `known` does not know is refused by its own field (`collectionId`): no size to check here.
    const def: HandleDef | undefined = studioCtx.get('handles', kind)?.item;
    if (!def) return;
    const sizes = def.sizes as readonly HandleSize[];
    if (w.handle?.size !== undefined && !handleSizeFits(studioCtx, def, w.handle.size)) context.addIssue({ code: 'custom', path: ['handle', 'size'],
      message: sizes.length ? `A ${def.name.toLowerCase()} comes in ${sizes.map(s => s === 'full' ? 'full height' : s + ' mm').join(', ')}.` : `A ${def.name.toLowerCase()} has no size.` });
  };
  // How a piece is built, by each method family a person chooses (`inMake`); the business's offer is checked when it is built.
  const methods = z.strictObject(Object.fromEntries(METHODS.families.filter(family => family.inMake).map(family => {
    const keys = METHODS.methodsOf(family.key).map(method => method.key) as [string, ...string[]];
    return [family.key, z.enum(keys).describe(`${family.label}: ${METHODS.methodsOf(family.key).map(m => `"${m.key}" (${m.label})`).join(', ')}`).optional()];
  }))).describe('How it is built, where the workshop offers a choice; refused with the reason where it cannot be built so').optional();
  const user = usedBy.describe('Who uses it, where that is not the person the home is for: ' + PIECE_USERS.map((u: PieceUserDef) => `{ "key": "${u.key}"${u.height ? `, "height": ${u.height.start}` : ''} } (${u.label.toLowerCase()}`
    + `${u.height ? `, ${u.height.least} to ${u.height.most} cm tall` : ''})`).join(' or ') + '. It starts at heights that suit them, and its comfort notes are for them').optional();
  const storage = z.strictObject({
    piece: collectionId('piece-presets').describe('The storage piece: ' + studioCtx.offered('piece-presets').map(p => `"${p.id}" (${p.label})`).join(', ')),
    empty: z.boolean().describe('Its empty carcass, not the piece as its preset builds it').optional(),
    keeps: z.enum(purposesOf('shelf') as [Purpose, ...Purpose[]]).describe('What its shelves are for, where that is not its usual (books in a bookcase, plates in a sideboard): '
      + 'its uprights and boards are chosen to hold it').optional(),
    against: wall.describe('The wall it stands against; without it, it stands on the open floor beside the others').optional(),
    side: wallSide,
    from: cm("From the wall's left end inside to its left side").min(0).optional(),
    place: place.optional(),
    width: cm('Width').optional(), height: cm('Height').optional(), depth: cm('Depth').optional(),
    bottom: cm('How high its underside hangs off the floor, for a piece that hangs on its wall').min(0).optional(),
    doors, fronts: createFrontsSchema(studioCtx).optional(), handle, methods, strips: specStripsSchema.optional(), usedBy: user, steps: stepsOf,
  }).superRefine(dressed);
  const kitchenUnit = z.strictObject({
    unit: collectionId('kitchen-presets').describe('The kitchen unit: ' + studioCtx.offered('kitchen-presets').map(p => `"${p.id}" (${p.label})`).join(', ')),
    empty: z.boolean().describe('Without the fittings its preset comes with').optional(),
    hob: collectionId('hob-kinds').describe('Of a hob only, the kind it is: ' + studioCtx.offered('hob-kinds').map(k => `"${k.id}" (${k.label})`).join(', ') + '. A hood hangs higher over gas').optional(),
    against: wall.describe('The wall it stands against; without it, it joins the run of the unit before it').optional(),
    side: wallSide,
    from: cm("From the wall's left end inside to its left side").min(0).optional(),
    place: place.optional(),
    width: cm('Width').optional(), height: cm('Height').optional(), depth: cm('Depth').optional(),
    bottom: cm('How high its underside hangs off the floor (a wall unit or shelf); left out, as high as the studio hangs one').min(0).optional(),
    panels: z.strictObject({
      left: z.union([cm("The left end panel's thickness, 0 none").min(0), z.literal(true).describe("The unit's own end panel")]).optional(),
      right: z.union([cm("The right end panel's thickness, 0 none").min(0), z.literal(true).describe("The unit's own end panel")]).optional(),
    }).describe('Its end panels, as Size sets them, in cm or true for the workshop\'s own: a board on an open side, standing outside the unit\'s width, so a unit with a left '
      + 'panel against a wall starts that far from it. Beside another unit a side has none; beside a base unit a tall unit\'s panel stands on the worktop').optional(),
    openingStops, methods, steps: stepsOf,
  });
  const wardrobe = z.strictObject({
    openingStops,
    against: wall.describe('The wall it stands against; without it, it stands on the open floor beside the others').optional(),
    side: wallSide,
    fill: z.boolean().describe("Fill the wall's free stretch, a filler strip closing the gap at each wall it meets, its doors equally wide (the default when no width is given)").optional(),
    from: cm("From the wall's left end inside to the wardrobe's left side").min(0).optional(),
    place: place.optional(),
    width: cm('Width').optional(),
    height: cm('Height').optional(),
    depth: cm('Depth').optional(),
    shape: z.enum(names(SHAPE_TEMPLATES)).describe('Its top: ' + described(SHAPE_TEMPLATES) + '. Under a ceiling that comes down, it follows the ceiling').optional(),
    for: needs.optional(),
    autoDesign: z.boolean().describe('Plan its fittings with Auto design (on by default when "for" is given)').optional(),
    layout: sketchNodeSchema.describe('Its front as drawn: the boards inside it and what each space holds and how it closes. Its doors follow the spaces').optional(),
    corners: cornersSchema.describe(`Its rounded corners: "r" the leg in cm, "curve" (${CORNER_CURVES.map(c => `"${c.key}" (${c.label})`).join(', ')}) `
      + 'and which corners are rounded ("topLeft", "topRight", "bottomLeft", "bottomRight": true). Only where the workshop makes them').optional(),
    doors, fronts: createFrontsSchema(studioCtx).optional(), handle, methods, strips: specStripsSchema.optional(), usedBy: user, steps: stepsOf,
  }).superRefine(dressed);
  const schema = z.strictObject({
    specVersion: z.literal(DESIGN_SPEC_VERSION),
    name: z.string().trim().min(1).max(120).optional(),
    personHeight: z.number().min(PERSON_HEIGHT.least).max(PERSON_HEIGHT.most).nullable()
      .describe('How tall the person is who uses the furniture most (cm): new kitchens, desks and benches take heights that suit them, and maxReach follows; null: no longer set').optional(),
    maxReach: z.number().min(MIN_REACH).max(MAX_REACH).nullable()
      .describe('The highest the person reaches (cm), which wardrobes are planned by; null: no longer set').optional(),
    fitHeights: z.boolean().describe('Sets the kitchens, desks and benches the design has already to the heights that suit the person').optional(),
    room: room.optional(),
    ceilings: z.array(ceiling).optional(),
    wardrobes: z.array(wardrobe).max(20).optional(),
    storage: z.array(storage).max(20).describe('Storage pieces that are not wardrobes: chests of drawers, sideboards, TV units...').optional(),
    edit: z.array(z.strictObject({
      piece: z.number().int().min(1).describe('The piece, by its number in the report'),
      remove: z.boolean().describe('Takes the piece out').optional(),
      against: wall.describe('Moves it to stand against this wall').optional(),
      side: wallSide,
      from: cm("From the wall's left end inside to its left side").min(0).optional(),
      place: place.describe('Moves it to stand here on the floor instead: the middle of its footprint and the way it faces').optional(),
      bottom: cm('Hangs it with its underside this high off the floor: a piece that hangs on its wall').min(0).optional(),
      width: cm('Width').optional(), height: cm('Height').optional(), depth: cm('Depth').optional(),
      steps: stepsOf,
    })).max(40).describe('Changes to pieces the design already has (the design shown, with change_design), before this spec\'s own pieces are added').optional(),
    fit: z.array(z.number().int().min(1)).max(20).describe('Pieces made as long as their wall has room for, once the rest is built, each by its number (those the design had, then this spec\'s own): '
      + 'a kitchen cabinet\'s whole row, or a piece between two walls or neighbours, with a filler strip at each wall').optional(),
    kitchen: z.array(kitchenUnit).max(40).describe('Kitchen units, in order along their runs: the first of a run against its wall, the next ones beside it').optional(),
    sets: z.array(z.strictObject({
      set: collectionId('furniture-sets').describe('The furniture set: ' + studioCtx.offered('furniture-sets').map(s => `"${s.id}" (${s.label})`).join(', ')),
      against: wall.describe("The wall its first leg stands against, its other legs turning round the room's corners").optional(),
      from: cm("From the wall's left end inside to the set's left side").min(0).optional(),
      fill: z.boolean().describe("Its first leg runs the wall's free stretch from \"from\" to the wall's right end, a filler strip where a wardrobe or storage piece meets a wall").optional(),
      place: place.describe('Where its back left corner stands, and the way its first leg faces, instead of a wall').optional(),
      lengths: z.array(cm('How long that leg is').positive().nullable()).max(4).describe("How long each leg is, in order; null keeps that leg's own").optional(),
      mirrored: z.boolean().describe('Built the other way round: a row it turns at its left end turns at its right end (an L or a corner the other hand)').optional(),
    })).max(12).describe('Ready-made furniture sets placed whole (a kitchen, a laundry wall, a wardrobe wall), built after the other pieces').optional(),
  }).describe('A furniture design described by its result: the room and what is in it, the wardrobes, storage pieces and kitchen units') as unknown as z.ZodType<DesignSpec>;
  cache.set(studioCtx, schema);
  return schema;
}

/** Design specs read under the studio's items. */
export function createDesignSpecCodec({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createDesignSpecCodec');

  /** Checks a spec; throws with every problem, each with its path. */
  function parseDesignSpec(value: unknown): DesignSpec {
    const result = createDesignSpecSchema(studioCtx).safeParse(value);
    if (!result.success) throw new Error(result.error.issues.map(i => `${i.path.join('.') || 'spec'}: ${i.message}`).join('\n'));
    return result.data;
  }
  return { parseDesignSpec };
}

/** The spec's JSON Schema for the items a business knows, as assistants are given it: without Auto design, which is a
 * person's (agent-planning.ts), though a spec that has it is still read. */
export function createDesignSpecJsonSchema(studioCtx: StudioContext) {
  const offered = new Set(AGENT_STEPS.map(s => s.key)), schema = z.toJSONSchema(createDesignSpecSchema(studioCtx), {
    override: ({ zodSchema, jsonSchema }) => { if (zodSchema === step.shape.do) jsonSchema.enum = jsonSchema.enum!.filter(key => offered.has(String(key))); },
  });
  const wardrobe = (schema.properties as { wardrobes: { items: { properties: Record<string, unknown> } } }).wardrobes.items.properties;
  delete wardrobe.for; delete wardrobe.autoDesign;
  return schema;
}
