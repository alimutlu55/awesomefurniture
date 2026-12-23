/**
 * Filler strips (scribe strips): narrow boards that close the gap between a floor-standing piece and the wall beside it,
 * or the ceiling over it. The piece keeps its outer size (`w`, `h` are its carcass); each strip is as wide as the gap it
 * closes, which is what the design saves. Which kinds of piece may have them is their module's to say
 * (`FurnitureModule.wallStrips`); a kitchen unit has its installation strips instead.
 *
 * The boards are drawings/strip-boards.ts, how they are held make/strip-joints.ts, and what keeps each as wide as its gap
 * layout/application/projects/strips-follow.ts.
 */
export interface WallStrips { readonly left?: number | undefined; readonly right?: number | undefined; readonly top?: number | undefined }

export type StripSide = keyof WallStrips;

export const STRIP_SIDES = ['left', 'right', 'top'] as const satisfies readonly StripSide[];
