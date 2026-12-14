import { cornersSchema } from './corner-schema';
import { CORNER_CURVES } from '../../domain/wardrobe/shape/corners';
import { z } from 'zod';
import type { KnownItems } from '../../domain/catalog/known-items';
import { DESIGN_SPEC_VERSION, type DesignSpec } from '../../domain/spec/design-spec';
import { STUDIO_TEMPLATES } from '../../domain/studio/studio-templates';
import { CEILING_SHAPES } from '../../domain/studio/studio-ceiling';
import { SHAPE_TEMPLATES } from '../../domain/wardrobe/shape/shape-templates';
import { POSSESSIONS, POSSESSION_KEYS } from '../../domain/wardrobe/possessions';
import { frontsProblems } from '../../domain/wardrobe/front-styles';
import { frontsSchemaFor } from './fronts-schema';
import { sketchNodeSchema } from './sketch-schema';
import { handleSizeFits, type HandleDef, type HandleSize } from '../../domain/wardrobe/handles';
import { collectionId } from './collection-id';
import { MAX_SPEC_STEPS, SPEC_STEPS } from '../../application/spec/spec-steps';

/**
 * The design spec's shape (domain/spec/design-spec.ts), checked at the edge: by the editor before building,
 * and by a backend before storing, with the same rules. The allowed names come from the registries, so a new
 * room, ceiling shape, wardrobe shape or possession is accepted here without editing this file. The JSON
 * Schema published to agents (`designSpecJsonSchema`) is generated from the same definition, with every
 * field described, so tools and docs never drift from what is accepted.
 */
/** A step's shape only: its name and plain fields. What each step takes is checked where it runs (spec-steps.ts), on the
 * piece as it stands by then, so the answer names the bays, fittings and items there are. */
const step = z.object({ do: z.enum(SPEC_STEPS.map(s => s.key) as [string, ...string[]]) }).catchall(z.union([z.string().max(80), z.number().finite()]));
const names = <T extends { id: string; name: string; description: string }>(list: readonly T[]) => list.map(t => t.id) as [string, ...string[]];
const described = (list: readonly { id: string; name: string; description: string }[]) => list.map(t => `"${t.id}" (${t.description})`).join(', ');
const cm = (what: string) => z.number().finite().describe(what + ', in centimetres');
const wall = z.number().int().min(1).describe('A wall by number: 1 is the back (the wardrobe wall), then 2 right, 3 front, 4 left');

const opening = z.strictObject({
  wall,
  kind: z.enum(['door', 'window', 'archway']),
  width: cm('Width').positive().optional(),
  height: cm('Height').positive().optional(),
  sill: cm("A window's sill height above the floor").min(0).optional(),
  from: cm("From the wall's left end (as you face it from inside) to the opening's left edge; centred when left out").min(0).optional(),
});

const room = z.strictObject({
  template: z.enum(names(STUDIO_TEMPLATES)).describe('A built-in room: ' + described(STUDIO_TEMPLATES)).optional(),
  width: cm('Inside width of a rectangular room (along walls 1 and 3)').positive().optional(),
  depth: cm('Inside depth of a rectangular room (along walls 2 and 4)').positive().optional(),
  height: cm('Wall height, where the flat ceiling is').positive().optional(),
  thickness: cm('Wall thickness').positive().optional(),
  openings: z.array(opening).optional(),
}).describe('The room: a built-in one by name, or a rectangle by width and depth');

const ceiling = z.strictObject({
  wall,
  shape: z.enum(names(CEILING_SHAPES)).describe('What comes down from the ceiling along this wall: ' + described(CEILING_SHAPES)),
  points: z.array(z.tuple([cm('From the wall\'s left end inside (from the wall, for a sloped ceiling)'), cm('Height of the underside above the floor')]))
    .min(2).describe('Its own profile, left to right, instead of the shape\'s; two points at one position make a vertical step').optional(),
  depth: cm('How far it reaches into the room from the wall').positive().optional(),
});

const needs = z.strictObject(Object.fromEntries(POSSESSIONS.map(p => [p.key, z.number().int().min(0).max(p.need.max).describe(p.label).optional()])))
  .describe('What it should hold, by item: ' + POSSESSION_KEYS.join(', '));

const cache = new WeakMap<KnownItems, z.ZodType<DesignSpec>>();

export function designSpecSchemaFor(known: KnownItems): z.ZodType<DesignSpec> {
  const existing = cache.get(known);
  if (existing) return existing;
  const wardrobe = z.strictObject({
    against: wall.describe('The wall it stands against; without it, it stands on the open floor beside the others').optional(),
    fill: z.boolean().describe("Fill the wall's free stretch, as wide as it allows (the default when no width is given)").optional(),
    from: cm("From the wall's left end inside to the wardrobe's left side").min(0).optional(),
    width: cm('Width').optional(),
    height: cm('Height').optional(),
    depth: cm('Depth').optional(),
    shape: z.enum(names(SHAPE_TEMPLATES)).describe('Its top: ' + described(SHAPE_TEMPLATES) + '. Under a ceiling that comes down, it follows the ceiling').optional(),
    for: needs.optional(),
    autoDesign: z.boolean().describe('Plan its fittings with Auto design (on by default when "for" is given)').optional(),
    layout: sketchNodeSchema.describe('Its front as drawn: the boards inside it and what each space holds and how it closes, instead of Auto design. Its doors follow the spaces').optional(),
    corners: cornersSchema.describe(`Its rounded corners: "r" the leg in cm, "curve" (${CORNER_CURVES.map(c => `"${c.key}" (${c.label})`).join(', ')}) `
      + 'and which corners are rounded ("topLeft", "topRight", "bottomLeft", "bottomRight": true). Only where the workshop makes them').optional(),
    doors: z.enum(['none', 'hinged', 'glass']).describe('Its doors: "none" (open, the default), "hinged", or "glass"').optional(),
    fronts: frontsSchemaFor(known).optional(),
    handle: z.strictObject({
      kind: collectionId(known, 'handles').describe('The handle: ' + known.offered('handles').map(h => `"${h.id}" (${h.label})`).join(', ')).optional(),
      size: z.union([z.number().int().positive(), z.literal('full')]).describe('Centre-to-centre in mm, or "full" for a full-height handle').optional(),
      finish: collectionId(known, 'handle-finishes').describe('Its finish: ' + known.offered('handle-finishes').map(f => `"${f.id}" (${f.label})`).join(', ')).optional(),
    }).describe('Its handles; left out, a 128 mm bar').optional(),
    steps: z.array(step).max(MAX_SPEC_STEPS).describe('What is done to it after the rest is built, one action each, in order, as a person does it in the editor. '
      + 'Each has "do" and that step\'s own fields: ' + SPEC_STEPS.map(s => `"${s.key}" (${Object.keys(s.fields).join(', ')})`).join(', ')
      + '. A bay and a fitting are given by number from 1, as the report lists them; a door by its opening, "bay.row" from 0').optional(),
  }).superRefine((w, context) => {
    if (w.fronts) for (const message of frontsProblems(w.fronts, undefined, known)) context.addIssue({ code: 'custom', path: ['fronts'], message });
    const kind = w.handle?.kind ?? 'bar';
    // A kind `known` does not know is refused by its own field (`collectionId`): no size to check here.
    const def: HandleDef | undefined = known.get('handles', kind)?.item;
    if (!def) return;
    const sizes = def.sizes as readonly HandleSize[];
    if (w.handle?.size !== undefined && !handleSizeFits(def, w.handle.size)) context.addIssue({ code: 'custom', path: ['handle', 'size'],
      message: sizes.length ? `A ${def.name.toLowerCase()} comes in ${sizes.map(s => s === 'full' ? 'full height' : s + ' mm').join(', ')}.` : `A ${def.name.toLowerCase()} has no size.` });
  });
  const schema = z.strictObject({
    specVersion: z.literal(DESIGN_SPEC_VERSION),
    name: z.string().trim().min(1).max(120).optional(),
    room: room.optional(),
    ceilings: z.array(ceiling).optional(),
    wardrobes: z.array(wardrobe).max(20).optional(),
  }).describe('A wardrobe design described by its result: the room, what comes down from its ceiling, and the wardrobes') as unknown as z.ZodType<DesignSpec>;
  cache.set(known, schema);
  return schema;
}

/** Checks a spec; throws with every problem, each with its path. */
export function parseDesignSpec(value: unknown, known: KnownItems): DesignSpec {
  const result = designSpecSchemaFor(known).safeParse(value);
  if (!result.success) throw new Error(result.error.issues.map(i => `${i.path.join('.') || 'spec'}: ${i.message}`).join('\n'));
  return result.data;
}

/** The spec's JSON Schema for the items a business knows, for agents' tool definitions and for a backend's validation. */
export const designSpecJsonSchema = (known: KnownItems) => z.toJSONSchema(designSpecSchemaFor(known));
