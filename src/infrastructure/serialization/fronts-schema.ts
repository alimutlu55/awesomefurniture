import { z } from 'zod';
import { DOOR_JOINS, FRONT_OVERLAYS, FRONT_REVEALS_MM, FRONT_STYLES, MAX_SLIDING_LEAVES, SLIDING_TRACKS, type DesignFronts } from '../../domain/wardrobe/front-styles';
import { HINGES } from '../../domain/wardrobe/hinges';
import { HANDLES, HANDLE_FINISH_DEFS } from '../../domain/wardrobe/handles';

/**
 * A cabinet's fronts, as saved in a project and written in a design spec. The allowed values come from the front
 * registry (domain/wardrobe/front-styles.ts); how they combine (a style's overlays, leaf keys within the bays) is
 * `frontsProblems`, which both codecs run with the cabinet in hand.
 */
const oneOf = (what: string, keys: readonly (string | number)[]) =>
  ({ error: (issue: { input?: unknown }) => `Unknown ${what} ${JSON.stringify(issue.input)}: use ${keys.join(', ')}.` });

const leaf = z.strictObject({
  leaves: z.number().int().min(0).describe('How many leaves this opening is split into; 0 leaves it open, with no door').optional(),
  hinge: z.enum(['left', 'right']).describe('The side the leaf hinges on').optional(),
  hingeKind: z.enum(HINGES.map(h => h.key) as [string, ...string[]], oneOf('hinge', HINGES.map(h => h.key)))
    .describe('The hinge it hangs on: ' + HINGES.map(h => `"${h.key}" (${h.name}: ${h.use.toLowerCase()})`).join(', ')).optional(),
  decor: z.string().describe('Its own front decor id (a glass or mirror leaf among wood ones); left out, the cabinet\'s front decor').optional(),
  style: z.enum(FRONT_STYLES.map(s => s.key) as [string, ...string[]], oneOf('front style', FRONT_STYLES.map(s => s.key)))
    .describe('Its own front style; left out, the cabinet\'s front style').optional(),
  handle: z.strictObject({
    kind: z.enum(HANDLES.map(h => h.key) as [string, ...string[]], oneOf('handle', HANDLES.map(h => h.key))).optional(),
    size: z.union([z.number().int().positive(), z.literal('full')]).optional(),
    finish: z.enum(HANDLE_FINISH_DEFS.map(f => f.key) as [string, ...string[]], oneOf('handle finish', HANDLE_FINISH_DEFS.map(f => f.key))).optional(),
  }).describe('Its own handle override; left out, the cabinet\'s handle').optional(),
  join: z.array(z.enum(DOOR_JOINS, oneOf('join side', DOOR_JOINS)))
    .describe('Only on an opening ("bay.row"): its door carries on over the opening above ("up") and/or to its right ("right"), across the board between').optional(),
});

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

export const frontsSchema = z.strictObject({
  style: z.enum(FRONT_STYLES.map(s => s.key) as [string, ...string[]], oneOf('front style', FRONT_STYLES.map(s => s.key)))
    .describe('How the fronts are made: ' + FRONT_STYLES.map(s => `"${s.key}" (${s.name})`).join(', ')).optional(),
  overlay: z.enum(FRONT_OVERLAYS.map(o => o.key) as [string, ...string[]], oneOf('front overlay', FRONT_OVERLAYS.map(o => o.key)))
    .describe('How the fronts sit on the carcass: ' + FRONT_OVERLAYS.map(o => `"${o.key}" (${o.name})`).join(', ')).optional(),
  reveal: z.union(FRONT_REVEALS_MM.map(r => z.literal(r)) as unknown as [z.ZodLiteral<number>, z.ZodLiteral<number>], oneOf('reveal (mm)', FRONT_REVEALS_MM))
    .describe('The gap round each leaf, in millimetres: ' + FRONT_REVEALS_MM.join(', ')).optional(),
  leaves: z.record(z.string(), leaf).describe('Settings per door opening, keyed "bay.row" (bays from 0 on the left, rows from 0 at the bottom), or per leaf "bay.row.leaf"').optional(),
  openByDefault: z.boolean().describe('true: an opening without its own "leaves" has no door, so doors go only where set; left out, every opening has doors').optional(),
  sliding: sliding.optional(),
}).describe('The fronts: style, overlay, reveal, per-opening settings, and sliding doors; leave out what should stay the default') as unknown as z.ZodType<DesignFronts>;
