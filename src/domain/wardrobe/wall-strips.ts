import { furnitureModule } from '../furniture/furniture';
import { hangsOnWall } from '../furniture/piece-stand';
import type { EditorDesign } from './editor-design';
import { isRegularShape } from './shape/wardrobe-shape';
import { topPastSides } from './top-reach';

/**
 * Filler strips (scribe strips): narrow boards that close the gap between a floor-standing piece and the wall beside it,
 * or the ceiling over it. The piece keeps its outer size (`w`, `h` are its carcass); each strip is as wide as the gap it
 * closes, which is what the design saves. Which kinds of piece may have them is their module's to say
 * (`FurnitureModule.wallStrips`); a kitchen unit has its installation strips instead.
 *
 * The boards are drawings/strip-boards.ts, how they are held make/strip-joints.ts, and what keeps each as wide as its gap
 * application/projects/strips-follow.ts.
 */
export interface WallStrips { readonly left?: number | undefined; readonly right?: number | undefined; readonly top?: number | undefined }
export type StripSide = keyof WallStrips;
export const STRIP_SIDES = ['left', 'right', 'top'] as const satisfies readonly StripSide[];

/** The gaps a strip closes, in whole millimetres, and what it is when it is turned on: narrower than its batten and a
 * hand's play, the L does not go in; wider, it is a panel. */
export const WALL_STRIP_MM = { min: 30, max: 150, step: 1, usual: 50 } as const;
/** How much wider than its gap a strip is cut when the piece saves nothing, in whole millimetres: what is cut away on
 * site along the line of a wall that is not straight. To confirm with a workshop. */
export const STRIP_OVER_MM = 15;

/** How deep the batten behind a strip is, front to back: room for a row of screws well inside both its edges and a glue
 * face behind the strip. To confirm with a workshop. */
export const BATTEN_DEPTH_CM = 6;

/** Whether a piece of this kind may have filler strips at all. */
export const takesWallStrips = (design: Pick<EditorDesign, 'product'>): boolean => furnitureModule(design).wallStrips;

/** Why this side of the piece takes no strip as it is made; none: it does. */
export function stripProblem(design: EditorDesign, side: StripSide): string | null {
  if (!takesWallStrips(design)) return 'This piece takes no filler strips.';
  if (hangsOnWall(design)) return 'A piece on the wall takes no filler strips.';
  const { topLeft, topRight, bottomLeft, bottomRight } = design.corners ?? {};
  if (side === 'left' ? topLeft || bottomLeft : side === 'right' ? topRight || bottomRight : topLeft || topRight) return 'A side with a rounded corner takes no filler strip.';
  if (side !== 'top' && topPastSides(design)) return 'The top stands out past the sides here, so no filler strip goes beside them.';
  if (side === 'top' && !isRegularShape(design.shape)) return 'Under a sloped or stepped top there is no filler strip.';
  return null;
}

/** Whether a gap (centimetres) is one a strip closes. */
export const stripCloses = (gap: number): boolean => Math.round(gap * 100) >= WALL_STRIP_MM.min * 10 && Math.round(gap * 100) <= WALL_STRIP_MM.max * 10;

/** The strips a piece is built with, each as wide as the gap it closes (centimetres). */
export function wallStripsOf(design: EditorDesign): WallStrips {
  const saved = design.wallStrips;
  if (!saved) return {};
  return Object.fromEntries(STRIP_SIDES.flatMap(side => saved[side] !== undefined && stripCloses(saved[side]) && !stripProblem(design, side) ? [[side, saved[side]]] : []));
}

/** The saved setting with this side's strip `gap` wide, or without one: nothing where no side has one, as an old design
 * has it. */
export function withStrip(strips: WallStrips | undefined, side: StripSide, gap: number | undefined): WallStrips | undefined {
  const next = Object.fromEntries(STRIP_SIDES.flatMap(at => { const v = at === side ? gap : strips?.[at]; return v === undefined ? [] : [[at, v]]; }));
  return Object.keys(next).length ? next : undefined;
}

/** Sets it on a live design: one with no strip keeps no setting. */
export function setWallStrips(design: { wallStrips?: WallStrips | undefined }, strips: WallStrips | undefined): void {
  if (strips && STRIP_SIDES.some(side => strips[side] !== undefined)) design.wallStrips = { ...strips }; else delete design.wallStrips;
}

/** How much wider than that the strips at the side walls are cut, centimetres: how far apart the widths are of the wall
 * behind the piece, measured at three heights (studio/wall-widths.ts). A tape does not say which of the two side walls
 * leans, so each strip can follow all of it. */
export interface StripsWider { readonly left?: number | undefined; readonly right?: number | undefined }
/** How much wider than its gap the strip on this side is cut (centimetres): the piece's own, else the platform's, and what
 * the walls lean. */
export const stripOverOf = (design: Pick<EditorDesign, 'construction' | 'stripsWider'>, side: StripSide): number =>
  Math.round((design.construction?.wallStripOverMm ?? STRIP_OVER_MM) + (side === 'top' ? 0 : design.stripsWider?.[side] ?? 0) * 10) / 10;
