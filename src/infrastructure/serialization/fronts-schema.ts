import { z } from 'zod';
import { platformKnownItems, type KnownItems } from '../../domain/catalog/known-items';
import { DOOR_JOINS, FRONT_OVERLAYS, FRONT_STYLES, MAX_SLIDING_LEAVES, SLIDING_TRACKS, hingeRoleProblem, type DesignFronts } from '../../domain/wardrobe/front-styles';
import { frontRevealSteps } from '../../domain/wardrobe/front-values';
import { parameter } from '../../domain/construction/parameters';
import { HINGES, HINGE_RULES, type HingeRole } from '../../domain/wardrobe/hinges';
import { HANDLES, HANDLE_FINISH_DEFS } from '../../domain/wardrobe/handles';
import { collectionId } from './collection-id';

/**
 * A cabinet's fronts, as saved in a project and written in a design spec. Collection IDs are checked against the
 * catalog's known items; how they combine (a style's overlays, leaf keys within the bays) is `frontsProblems`, which
 * both codecs run with the cabinet in hand.
 */
const oneOfMessage = (what: string, keys: readonly (string | number)[]) =>
  (input: unknown) => `Unknown ${what} ${JSON.stringify(input)}: use ${keys.join(', ')}.`;
const oneOf = (what: string, keys: readonly (string | number)[]) =>
  ({ error: (issue: { input?: unknown }) => oneOfMessage(what, keys)(issue.input) });

const sliding = z.strictObject({
  leaves: z.number().int().min(2).max(MAX_SLIDING_LEAVES).describe(`How many leaves run across the front, 2 to ${MAX_SLIDING_LEAVES}; left out, the fewest no wider than about a metre`).optional(),
  tracks: z.union(SLIDING_TRACKS.map(t => z.literal(t)) as unknown as [z.ZodLiteral<number>, z.ZodLiteral<number>], oneOf('track count', SLIDING_TRACKS))
    .describe('The tracks they run on: 2 (leaves alternate back and front, the default) or 3 (three leaves, one on each track)').optional(),
  decors: z.record(z.string(), z.string()).describe('A leaf\'s own front decor id (a mirror leaf), keyed by its place from the left: "0", "1", …').optional(),
  carriage: z.enum(['bottom', 'top']).describe('What carries the leaves: "bottom" (rollers on a bottom track, the default) or "top" (hung from the head track)').optional(),
  build: z.enum(['aluminium', 'board']).describe('How a leaf is made: "board" (a frameless slab, the default) or "aluminium" (a frame round its infill)').optional(),
  softClose: z.boolean().describe('Soft-close dampers on every leaf (left out: true)').optional(),
  panels: z.record(z.string(), z.strictObject({
    at: z.array(z.number().positive()).describe('Transom heights from the leaf\'s bottom edge, cm'),
    decors: z.array(z.string().nullable()).describe('Each panel\'s own decor id, from the bottom; left out, the leaf\'s').optional(),
  })).describe('An aluminium leaf split into panels, keyed by its place from the left').optional(),
}).describe('The doors slide on a track across the whole front instead of hinging; {} gives the default leaves');

const cache = new WeakMap<KnownItems, z.ZodType<DesignFronts>>();

export function frontsSchemaFor(known: KnownItems): z.ZodType<DesignFronts> {
  const existing = cache.get(known);
  if (existing) return existing;
  const leaf = z.strictObject({
    leaves: z.number().int().min(0).describe('How many leaves this opening is split into; 0 leaves it open, with no door').optional(),
    hinge: z.enum(['left', 'right']).describe('The side the leaf hinges on').optional(),
    hingeKind: collectionId(known, 'hinges', { message: oneOfMessage('hinge', HINGES.map(h => h.key)) })
      .describe('The hinge it hangs on: ' + HINGES.map(h => `"${h.key}" (${h.name}: ${h.use.toLowerCase()})`).join(', ')).optional(),
    decor: z.string().describe('Its own front decor id (a glass or mirror leaf among wood ones); left out, the cabinet\'s front decor').optional(),
    style: collectionId(known, 'front-styles', { message: oneOfMessage('front style', FRONT_STYLES.map(s => s.key)) })
      .describe('Its own front style; left out, the cabinet\'s front style').optional(),
    handle: z.strictObject({
      kind: collectionId(known, 'handles', { message: oneOfMessage('handle', HANDLES.map(h => h.key)) }).optional(),
      size: z.union([z.number().int().positive(), z.literal('full')]).optional(),
      finish: collectionId(known, 'handle-finishes', { message: oneOfMessage('handle finish', HANDLE_FINISH_DEFS.map(f => f.key)) }).optional(),
    }).describe('Its own handle override; left out, the cabinet\'s handle').optional(),
    join: z.array(z.enum(DOOR_JOINS, oneOf('join side', DOOR_JOINS)))
      .describe('Only on an opening ("bay.row"): its door carries on over the opening above ("up") and/or to its right ("right"), across the board between').optional(),
  });
  // The reveals the frontReveal parameter's platform range offers (2, 3, 4 mm), each a literal so the JSON schema lists them.
  const reveals = frontRevealSteps(parameter('frontReveal').platform);
  const schema = z.strictObject({
    style: collectionId(known, 'front-styles', { message: oneOfMessage('front style', FRONT_STYLES.map(s => s.key)) })
      .describe('How the fronts are made: ' + FRONT_STYLES.map(s => `"${s.key}" (${s.name})`).join(', ')).optional(),
    overlay: collectionId(known, 'front-overlays', { message: oneOfMessage('front overlay', FRONT_OVERLAYS.map(o => o.key)) })
      .describe('How the fronts sit on the carcass: ' + FRONT_OVERLAYS.map(o => `"${o.key}" (${o.name})`).join(', ')).optional(),
    reveal: z.union(reveals.map(r => z.literal(r)) as unknown as [z.ZodLiteral<number>, z.ZodLiteral<number>], oneOf('reveal (mm)', reveals))
      .describe('The gap round each leaf, in millimetres: ' + reveals.join(', ')).optional(),
    leaves: z.record(z.string(), leaf).describe('Settings per door opening, keyed "bay.row" (bays from 0 on the left, rows from 0 at the bottom), or per leaf "bay.row.leaf"').optional(),
    openByDefault: z.boolean().describe('true: an opening without its own "leaves" has no door, so doors go only where set; left out, every opening has doors').optional(),
    hinges: z.strictObject(Object.fromEntries(
      HINGE_RULES.map(r => [r.role, collectionId(known, 'hinges', { message: oneOfMessage('hinge', HINGES.map(h => h.key)) })
        .superRefine((id, ctx) => {
          const problem = hingeRoleProblem(r.role, id, known);
          if (problem) ctx.addIssue({ code: 'custom', message: problem });
        }).optional()]),
    ) as Record<HingeRole, z.ZodOptional<z.ZodType<string>>>).describe('Which hinge fills each rule role on this piece').optional(),
    sliding: sliding.optional(),
  }).describe('The fronts: style, overlay, reveal, per-opening settings, and sliding doors; leave out what should stay the default') as unknown as z.ZodType<DesignFronts>;
  cache.set(known, schema);
  return schema;
}

export const frontsSchema = frontsSchemaFor(platformKnownItems());
