import { z } from 'zod';
import { SERVICE_STATUSES } from '../../../design/domain/studio/service-status';
import { STUDIO_TEMPLATES, type StudioTemplateId } from '../../../design/domain/studio/studio-templates';
import { PAINT_ID } from '../../../room/domain/paints/paint-catalogue';
import { fixtureSchema, furnishingSchema } from './fixture-schema';
import { boundary, finite, id, nonnegative, openingKind, positive } from './project-schema-parts';

/** A saved room, field by field. Whether it can be built is checked once its fields are read, by the same rules the editor
 * uses (studioProblems), which take a room that has them all. */
export const roomSchema = z.strictObject({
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
});
