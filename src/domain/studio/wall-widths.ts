import { STUDIO_LIMITS, wallFace, type Studio, type StudioWall } from './studio';

/**
 * A wall measured at three heights. Walls are not straight, so a carpenter measures an alcove (the space between two side
 * walls) at the top, in the middle and at the bottom: the piece is made for the narrowest, and what the walls lean is cut
 * into its filler strips (wardrobe/wall-strips.ts). The room is drawn straight, at the narrowest: the wall is as long inside
 * as that. The three hold only while it still is; another length makes them measures of another wall. What drops them then,
 * and what makes the strips wider, is application/projects/widths-follow.ts.
 *
 * They are measured along the wall's room side, as its Length is; the other face of a wall between two rooms has none.
 */
export interface WallWidths { readonly top: number; readonly middle: number; readonly bottom: number }
export const WIDTH_HEIGHTS = ['top', 'middle', 'bottom'] as const satisfies readonly (keyof WallWidths)[];
/** More between the widest and the narrowest than this (centimetres) is a wrong reading, or a wall to be drawn as it runs.
 * To confirm with a workshop. */
export const WIDTHS_APART_MAX = 10;
/** Corners are kept to a tenth of a centimetre, so a wall that is not square to the room can end up this far from the length
 * it was given: less than the least a person can change it by. */
const SAME = .095;

const round = (n: number) => Math.round(n * 10) / 10;
const each = (widths: WallWidths) => WIDTH_HEIGHTS.map(at => widths[at]);
/** What the room is drawn at and the piece is made for. */
export const narrowest = (widths: WallWidths): number => Math.min(...each(widths));
/** From the narrowest to the widest, centimetres: how far the walls beside a piece here lean. */
export const widthsApart = (widths: WallWidths): number => round(Math.max(...each(widths)) - narrowest(widths));

/** Why a wall cannot have been measured so; none: it can. */
export function widthsProblem(widths: WallWidths): string | null {
  if (each(widths).some(v => !(v >= STUDIO_LIMITS.minWallLength && v <= STUDIO_LIMITS.maxWallLength))) return 'That is not a length a wall can have.';
  return widthsApart(widths) > WIDTHS_APART_MAX ? 'The three widths are too far apart for one wall. Measure again, or set the wall\'s length first.' : null;
}

/** The wall's three widths while they hold: the narrowest still is how long it is drawn. */
export function wallWidthsOf(studio: Studio, wall: StudioWall): WallWidths | undefined {
  const face = wall.widths && wallFace(studio, wall);
  return face && Math.abs(face.length - narrowest(wall.widths!)) < SAME ? wall.widths : undefined;
}

/** The room without the widths that no longer hold; the same room where they all do. */
export function withoutStaleWidths(studio: Studio): Studio {
  if (studio.walls.every(w => !w.widths || wallWidthsOf(studio, w))) return studio;
  return { ...studio, walls: studio.walls.map(w => { const { widths, ...wall } = w; return widths && !wallWidthsOf(studio, w) ? wall : w; }) };
}
