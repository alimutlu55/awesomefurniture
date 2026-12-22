import { BOLT_ENTRY, CAM_ENTRY, DOWEL_ENTRY } from '../hardware/connectors-hardware';
import { hasDrawers } from '../make/board-values';
import { defineMethodFamily, methodsWithMaking } from './method-registry';

/**
 * How a drawer's box is put together at its corners: knock-down, with cams at the front and expanding dowels hammered
 * through the back (every kind's default, so no saved piece changes), or with wooden dowels glued in at all four corners.
 * Whatever runners carry it. Keys are permanent.
 *
 * Make sets the corners out by the method's entry in `BOX_CORNERS` (make/drawer-box-corners.ts). Every other reader asks
 * what the method is (its `making`, read by `drawerBoxMaking`), never its key.
 */
export const DRAWER_BOX = defineMethodFamily({
  key: 'drawer-box', label: 'Drawer boxes',
  appliesTo: () => true, builds: hasDrawers,
  default: 'knock-down', inMake: true,
});

/** The steps a drawer box goes together in, before it meets its runners. */
export const BOX_STAGES = ['drawer-boxes', 'drawer-sides', 'drawer-back'] as const;
export type BoxStage = typeof BOX_STAGES[number];
export const isBoxStage = (stage: string): stage is BoxStage => (BOX_STAGES as readonly string[]).includes(stage);

/** One of those steps in words: in a sentence, all of it as someone at the bench does it, beside the film, and what not to do. */
export interface BoxStepWords {
  readonly summary: string;
  readonly bench: string;
  readonly caption: string;
  readonly avoid: readonly string[];
}
/** And how its board goes on (`part`, named by its number). */
interface JoinedStepWords extends BoxStepWords { readonly place: (part: string) => string }

interface Range { readonly min: number; readonly max: number }
/** From the thinnest wall one of a fastener's sizes joins to the thickest. */
const span = (ranges: readonly Range[]): Range => ({ min: Math.min(...ranges.map(r => r.min)), max: Math.max(...ranges.map(r => r.max)) });

/** What a way of building a box is to its readers. */
export interface DrawerBoxMaking {
  /** Glue holds it, so it is held square in clamps while the glue sets. */
  readonly glued: boolean;
  /** How its back goes on: hooked over the bottom's edge and swung shut, or pressed straight on. */
  readonly backGoesOn: 'swung' | 'straight';
  /** The walls it joins, millimetres, as the fastener that needs the most of them says, and that fastener's `HARDWARE` key. */
  readonly wallMm: Range;
  readonly wallsBy: string;
  /** What it is called in the middle of a sentence. */
  readonly named: string;
  readonly steps: { readonly 'drawer-boxes': BoxStepWords; readonly 'drawer-sides': JoinedStepWords; readonly 'drawer-back': JoinedStepWords };
}

const SOFT_MAT = 'Do not build a drawer on a hard floor: its front lies face down on a soft mat.';
const BOTTOM_IN = 'Do not push the bottom in flat or bend it: set it in the groove at an angle and swing it up.';

const ENTRIES = methodsWithMaking<'drawer-box', DrawerBoxMaking>([
  { family: 'drawer-box', key: 'knock-down', label: 'Cam fittings', short: 'Cams', model3d: 'joint-connectors', hardware: [DOWEL_ENTRY.key, BOLT_ENTRY.key, CAM_ENTRY.key],
    making: {
      glued: false, backGoesOn: 'swung', named: 'cam fittings',
      wallMm: span([CAM_ENTRY.rules.boardThicknessMm]), wallsBy: CAM_ENTRY.key,
      steps: {
        'drawer-boxes': {
          summary: 'Lay each drawer front face down on a soft mat, screw in its cam bolts, and slide the bottom into its groove, centred.',
          bench: 'Lay each drawer front face down on a soft mat. Screw the cam bolts into its inner face, then slide the bottom into the front\'s groove: the same gap at both ends. Do not bend the bottom.',
          caption: 'Front face down on a soft mat · cam bolts in · bottom slid into the groove, centred.',
          avoid: [SOFT_MAT, BOTTOM_IN],
        },
        'drawer-sides': {
          summary: 'Push the dowels in, set each side over the cam bolts with the bottom in its groove, and turn the cams to lock.',
          bench: 'Tap the wooden dowels in. Set each side over the cam bolts and dowels with the bottom in its groove, then turn the cams clockwise to pull the joint tight.',
          caption: 'Dowels in · sides over the bolts, bottom in their grooves · turn the cams to lock.',
          avoid: ['Do not turn a cam before its side sits tight against the front.'],
          place: part => `Set ${part} over the bolts and dowels of its front, the bottom in its groove.`,
        },
        'drawer-back': {
          summary: 'Hook the back over the edge of the bottom, swing it into place, and hammer the expanding dowels through it into the sides.',
          bench: 'Hook the back\'s groove over the edge of the bottom, swing the back into place against the sides, and hammer the expanding dowels through it into the sides.',
          caption: 'Hook the back over the bottom · swing it in · hammer the expanding dowels.',
          avoid: ['Do not hammer the dowels in before the back sits square against both sides.'],
          place: part => `Hook ${part} over the back edge of the bottom and swing it up against the ends of the sides.`,
        },
      },
    } },
  { family: 'drawer-box', key: 'dowelled', label: 'Glued dowels', short: 'Dowels', model3d: 'joint-connectors', hardware: [DOWEL_ENTRY.key],
    making: {
      glued: true, backGoesOn: 'straight', named: 'glued dowels',
      wallMm: span(DOWEL_ENTRY.variants!.flatMap(v => v.boxCorner ? [v.boxCorner.wallMm] : [])), wallsBy: DOWEL_ENTRY.key,
      steps: {
        'drawer-boxes': {
          summary: 'Lay each drawer front face down on a soft mat and slide the bottom into its groove, centred.',
          bench: 'Lay each drawer front face down on a soft mat and slide the bottom into its groove: the same gap at both ends. No glue in the groove, and do not bend the bottom.',
          caption: 'Front face down on a soft mat · bottom slid into the groove, centred, without glue.',
          avoid: [SOFT_MAT, BOTTOM_IN],
        },
        'drawer-sides': {
          summary: 'Glue the dowels into the front ends of the sides, put glue in the front\'s holes, and press each side home with the bottom in its groove.',
          bench: 'Put glue in the holes in the front ends of the sides and tap the wooden dowels in. Put a drop of glue in each hole in the front, then press each side home with the bottom in its groove. Wipe off what comes out.',
          caption: 'Dowels glued into the sides · glue in the front\'s holes · press the sides home, the bottom in their grooves.',
          avoid: ['Do not start before the clamps are to hand: the glue does not wait.', 'Do not glue the bottom in: it lies loose in its grooves.'],
          place: part => `Press ${part} onto its front, its glued dowels in the front's holes, the bottom in its groove.`,
        },
        'drawer-back': {
          summary: 'Glue the dowels into the rear ends of the sides, put glue in the back\'s holes, press the back home and clamp the box square.',
          bench: 'Put glue in the holes in the rear ends of the sides and tap the wooden dowels in. Put a drop of glue in each hole in the back and press it home. '
            + 'Close the box in two bar clamps, front to back along each side, measure its two diagonals until they are the same, and leave it clamped until the glue holds.',
          caption: 'Dowels glued into the sides · press the back home · clamp the box, its two diagonals the same.',
          avoid: ['Do not take the clamps off before the glue holds (the glue maker\'s clamping time).'],
          place: part => `Press ${part} onto the ends of the sides, their glued dowels in its holes.`,
        },
      },
    } },
]);

export const DRAWER_BOX_METHODS = ENTRIES.methods;

/** What the drawer-box method `key` is. */
export function drawerBoxMakingOf(key: string): DrawerBoxMaking {
  const making = Object.hasOwn(ENTRIES.making, key) ? ENTRIES.making[key] : undefined;
  if (!making) throw new Error(`Unknown drawer-box method ${key}`);
  return making;
}
