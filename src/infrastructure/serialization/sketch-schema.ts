import { z } from 'zod';
import type { SketchGlass, SketchNode } from '../../domain/sketch/sketch';
import { CABLE_BOARDS } from '../../domain/wardrobe/cable-hole';
import { FITTING_KINDS, type FittingKind } from '../../domain/wardrobe/fittings';

/**
 * A wardrobe's front as drawn (domain/sketch): a tree of boards, each splitting the space it is drawn in, and the
 * spaces they leave, each with what it holds and how it closes. The same tree the sketch sheet draws, so a design an
 * agent writes and one a person draws are built by the same code.
 */
const cell = z.strictObject({
  fill: z.enum(['empty', 'shelves', 'drawers', 'rail', 'fittings']).describe('What the space holds: nothing, shelves or drawers spread evenly, a hanging rail, or the fittings it names (items)'),
  count: z.number().int().min(1).max(40).describe('How many shelves or drawers').optional(),
  front: z.enum(['open', 'door', 'pair']).describe('How the space closes: open, one door, or a pair of doors'),
  floor: z.literal('open').describe('No floor board under it: open down to the room\'s floor (a desk\'s knee space). Only the space at the foot of a section, with nothing standing in it and no door').optional(),
  cable: z.array(z.enum(CABLE_BOARDS)).min(1).max(CABLE_BOARDS.length).describe('A cable hole with its grommet for this section, in its top, its back or both, where the piece\'s rule puts it. Said by one space of the section').optional(),
  shared: z.string().min(1).max(64).describe('Adjacent spaces with the same identifier share a continuous front').optional(),
  hinge: z.enum(['left', 'right']).describe('The side a single door hinges on').optional(),
  glass: z.enum(['glass', 'mirror'] satisfies readonly SketchGlass[]).describe("Glazed or mirrored doors (the decor catalogue's glass or mirror); left out: the piece's front decor").optional(),
  items: z.array(z.strictObject({
    k: z.enum(FITTING_KINDS as [FittingKind, ...FittingKind[]]).describe('The fitting kind'), h: z.number().finite().positive().describe('Its height, centimetres'),
    y: z.number().finite().nonnegative().describe("Its place up from the space's floor, centimetres"),
    tray: z.enum(['flat', 'angled']).describe("A shoe pull-out's tray: flat, or angled down towards the front (left out: flat)").optional(),
  })).max(40).describe('The fittings of a "fittings" space, bottom first (a shoe cabinet\'s racks)').optional(),
}).describe('A space between boards');

export const sketchNodeSchema: z.ZodType<SketchNode> = z.lazy(() => z.union([cell, z.strictObject({
  axis: z.enum(['v', 'h']).describe('An upright board ("v") or one across ("h")'),
  at: z.number().finite().positive().describe("The board's centre line, in centimetres: from the inside of the left side (an upright) or from the top of the base board (across)"),
  thicknessMm: z.number().int().min(16).max(40).describe('A board across of its own thickness, millimetres (a long shelf of thicker board); left out: the piece\'s shelves').optional(),
  a: sketchNodeSchema.describe('What is left of the board, or below it'),
  b: sketchNodeSchema.describe('What is right of the board, or above it'),
}).describe('A board across a space')]));
