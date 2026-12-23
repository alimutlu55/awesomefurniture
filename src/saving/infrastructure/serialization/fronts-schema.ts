import { type DesignFronts, DOOR_JOINS, type FrontTypeKey, type HingeRole, type LeafHandleOverride, MAX_SLIDING_LEAVES, SLIDING_TRACKS } from '../../../design/domain/wardrobe/front-settings';
import { FRONT_TYPE_KEYS } from '../../../furniture/domain/wardrobe/front-types';
import { z } from 'zod';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { hingeRoleProblem } from '../../../furniture/domain/wardrobe/front-styles';
import { frontRevealSteps } from '../../../furniture/domain/wardrobe/front-values';
import { parameter } from '../../../furniture/domain/construction/parameters';
import { HINGE_RULES } from '../../../furniture/domain/wardrobe/hinge-rules';
import { createCollectionIds } from './collection-id';

/**
 * A cabinet's fronts, as saved in a project and written in a design spec. Collection IDs are checked against the
 * catalog's known items; how they combine (a style's overlays, leaf keys within the bays) is `frontsProblems`, which
 * both codecs run with the cabinet in hand. The texts (an unknown id's "use …", the descriptions) name what the catalog
 * offers, so on the platform they list the registries in their order.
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

/** One front's own handle, a door leaf's or a fitting's: what it leaves out is the cabinet's. */
export function createHandleOverrideSchema(studioCtx: StudioContext): z.ZodType<LeafHandleOverride> {
  const { collectionId } = createCollectionIds({ studioCtx });
  const ids = (collection: 'handles' | 'handle-finishes') => studioCtx.offered(collection).map(entry => entry.id);
  return z.strictObject({
    kind: collectionId('handles', { message: oneOfMessage('handle', ids('handles')) }).optional(),
    size: z.union([z.number().int().positive(), z.literal('full')]).optional(),
    finish: collectionId('handle-finishes', { message: oneOfMessage('handle finish', ids('handle-finishes')) }).optional(),
  }) as unknown as z.ZodType<LeafHandleOverride>;
}

interface FrontsSchemas { readonly saved: z.ZodType<DesignFronts>; readonly asked: z.ZodType<DesignFronts> }
const cache = new WeakMap<StudioContext, FrontsSchemas>();

/** A cabinet's fronts as saved in a project. */
export const createFrontsSchema = (studioCtx: StudioContext): z.ZodType<DesignFronts> => createFrontsSchemas(studioCtx).saved;
/** A cabinet's fronts as a design spec asks for them: what the app sets by itself (`fixedTop`) is not asked for. */
export const createAskedFrontsSchema = (studioCtx: StudioContext): z.ZodType<DesignFronts> => createFrontsSchemas(studioCtx).asked;

function createFrontsSchemas(studioCtx: StudioContext): FrontsSchemas {
  const { collectionId } = createCollectionIds({ studioCtx });
  const existing = cache.get(studioCtx);
  if (existing) return existing;
  const ids = (collection: Parameters<StudioContext['offered']>[0]) => studioCtx.offered(collection).map(entry => entry.id);
  const hinges = studioCtx.offered('hinges'), styles = studioCtx.offered('front-styles');
  const styleMessage = oneOfMessage('front style', ids('front-styles'));
  const leaf = z.strictObject({
    leaves: z.number().int().min(0).describe('How many leaves this opening is split into; 0 leaves it open, with no door').optional(),
    hinge: z.enum(['left', 'right']).describe('The side the leaf hinges on').optional(),
    stop90: z.boolean().describe('Fit a 90° opening stop on each hinge of this leaf').optional(),
    hingeKind: collectionId('hinges', { message: oneOfMessage('hinge', ids('hinges')) })
      .describe('The hinge it hangs on: ' + hinges.map(h => `"${h.id}" (${h.label}${h.item.use ? ': ' + h.item.use.toLowerCase() : ''})`).join(', ')).optional(),
    decor: z.string().describe('Its own front decor id (a glass or mirror leaf among wood ones); left out, the cabinet\'s front decor').optional(),
    style: collectionId('front-styles', { message: styleMessage })
      .describe('Its own front style; left out, the cabinet\'s front style').optional(),
    handle: createHandleOverrideSchema(studioCtx).describe('Its own handle override; left out, the cabinet\'s handle').optional(),
    join: z.array(z.enum(DOOR_JOINS, oneOf('join side', DOOR_JOINS)))
      .describe('Only on an opening ("bay.row"): its door carries on over the opening above ("up") and/or to its right ("right"), across the board between').optional(),
    type: z.enum(FRONT_TYPE_KEYS as unknown as [FrontTypeKey, ...FrontTypeKey[]])
      .describe('The type of the front over the opening: ' + FRONT_TYPE_KEYS.join(', ') + '; left out, its fitting\'s own, or a hinged door').optional(),
  });
  // The reveals the frontReveal parameter's platform range offers (2, 3, 4 mm): a number on one of its steps.
  const reveals = frontRevealSteps(parameter('frontReveal').platform);
  const asked = z.strictObject({
    style: collectionId('front-styles', { message: styleMessage })
      .describe('How the fronts are made: ' + styles.map(s => `"${s.id}" (${s.label})`).join(', ')).optional(),
    overlay: collectionId('front-overlays', { message: oneOfMessage('front overlay', ids('front-overlays')) })
      .describe('How the fronts sit on the carcass: ' + studioCtx.offered('front-overlays').map(o => `"${o.id}" (${o.label})`).join(', ')).optional(),
    reveal: z.number().refine(mm => reveals.includes(mm), oneOf('reveal (mm)', reveals))
      .describe('The gap round each leaf, in millimetres: ' + reveals.join(', ')).optional(),
    leaves: z.record(z.string(), leaf).describe('Settings per door opening, keyed "bay.row" (bays from 0 on the left, rows from 0 at the bottom), or per leaf "bay.row.leaf"').optional(),
    openByDefault: z.boolean().describe('true: an opening without its own "leaves" has no door, so doors go only where set; left out, every opening has doors').optional(),
    hinges: z.strictObject(Object.fromEntries(
      // An unknown hinge for a role lists the offered hinges of that role, as hingeRoleProblem does.
      HINGE_RULES.map(r => [r.role, collectionId('hinges', { message: oneOfMessage('hinge', hinges.filter(h => h.item.role === r.role).map(h => h.id)) })
        .superRefine((id, ctx) => {
          const problem = hingeRoleProblem(studioCtx, r.role, id);
          if (problem) ctx.addIssue({ code: 'custom', message: problem });
        }).optional()]),
    ) as Record<HingeRole, z.ZodOptional<z.ZodType<string>>>).describe('Which hinge fills each rule role on this piece').optional(),
    sliding: sliding.optional(),
  }).describe('The fronts: style, overlay, reveal, per-opening settings, and sliding doors; leave out what should stay the default');
  const saved = asked.extend({ fixedTop: z.record(z.string().regex(/^\d$/), z.number().positive()).optional() });
  const schemas = { saved, asked } as unknown as FrontsSchemas;
  cache.set(studioCtx, schemas);
  return schemas;
}
