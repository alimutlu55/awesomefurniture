/**
 * Where a door, window, archway or wall item can sit on its wall. Plain data, scene centimetres, measured along the
 * wall from its corner `a` as an opening's `offset` is.
 */
import { STUDIO_LIMITS as L, type OpeningKind, type Studio, type StudioWall } from './studio';
import { isWallUtility, openingLimits } from './wall-utilities';

/** How far along the wall an opening may sit, given the wall's length. */
export function openingRange(length: number, width: number, margin: number = L.openingMargin) {
  const half = width / 2 + margin;
  return { min: half, max: length - half };
}

export interface OpeningSize { readonly width: number; readonly height: number; readonly sill: number }

/** Where along a wall `length` long an opening of `kind` and `size` can go, nearest `prefer` first: on the wall and
 * clear of the other openings on it (a wall item only of those at its height). `skip` leaves one opening out. */
export function openingPlaces(studio: Studio, w: StudioWall, length: number, kind: OpeningKind, size: OpeningSize, prefer: number, skip?: string): number[] {
  const lim = openingLimits(kind), range = openingRange(length, size.width, lim.endMargin);
  const margin = isWallUtility(kind) ? lim.gap : L.openingMargin;
  const taken = studio.openings
    .filter(o => o.id !== skip && o.wall === w.id
      && (!isWallUtility(kind) && !isWallUtility(o.kind) || Math.min(o.sill + o.height, size.sill + size.height) - Math.max(o.sill, size.sill) > -margin))
    .map(o => [o.offset - o.width / 2 - margin, o.offset + o.width / 2 + margin] as const)
    .sort((p, q) => p[0] - q[0]);
  const free = (c: number) => taken.every(([s, e]) => c + size.width / 2 <= s + .01 || c - size.width / 2 >= e - .01);
  return [prefer, ...taken.flatMap(([s, e]) => [s - size.width / 2, e + size.width / 2])]
    .filter(c => c >= range.min - .01 && c <= range.max + .01 && free(c))
    .sort((p, q) => Math.abs(p - prefer) - Math.abs(q - prefer));
}
