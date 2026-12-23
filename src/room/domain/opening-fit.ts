/**
 * Where a door, window, archway or wall item can sit on its wall. Plain data, scene centimetres, measured along the
 * wall from its corner `a` as an opening's `offset` is.
 *
 * An opening is built inside its wall: wall above it (its margin, a lintel's worth) and beside it, over its whole
 * width. On a plain wall that is its height; on a shaped wall it is the wall's drawn outline over the opening's span,
 * so a sloped top or a step never runs through a door. A door or archway stands on the floor; a window is a hole with
 * wall below it too.
 */
import { headroomAbove } from '../../basics/domain/geometry/profile-clearance';
import { STUDIO_LIMITS as L, wallLine, type OpeningKind, type Studio, type StudioOpening, type StudioWall } from '../../design/domain/studio/studio';
import { isWallUtility, openingLimits } from '../../design/domain/studio/wall-utilities';

/** How far along the wall an opening may sit, given the wall's length. */
export function openingRange(length: number, width: number, margin: number = L.openingMargin) {
  const half = width / 2 + margin;
  return { min: half, max: length - half };
}

/** The trim round a door, window or archway, on both faces of the wall (the renderer draws it this wide). */
export const CASING_WIDTH = 7;

/** An opening lower than this stands on the floor: a door or archway is a notch in the wall, not a hole. */
export const standsOnFloor = (o: Pick<StudioOpening, 'sill'>) => o.sill < 1;

type Place = Pick<StudioOpening, 'kind' | 'offset' | 'width' | 'sill'>;

/** The wall an opening keeps above and beside it. On a shaped wall a door, window or archway keeps at least its trim's
 * width, so the trim sits on wall and never stands out past a slope; a plain wall keeps its own margins. */
function margins(w: StudioWall, kind: OpeningKind) {
  const lim = openingLimits(kind), trim = isShapedWall(w) && !isWallUtility(kind) ? CASING_WIDTH : 0;
  return { side: Math.max(lim.endMargin, trim), top: Math.max(lim.topMargin, trim) };
}

/** How high the wall reaches over an opening: its top over the opening's width and the margin beside it. Plain, its
 * height. Shaped, as low as its outline comes there above the opening's foot (the floor, or just under a window's sill),
 * and no higher than its cross-section when it is shaped from the side. The opening's own sill when it is not on it. */
export function wallTopOver(w: StudioWall, o: Place): number {
  let top = w.height;
  if (w.outline) {
    const half = o.width / 2 + margins(w, o.kind).side, base = standsOnFloor(o) ? 0 : o.sill - 1;
    top = headroomAbove(w.outline.map(p => ({ x: p.t, y: p.y })), o.offset - half, o.offset + half, base);
  }
  return w.section ? Math.min(top, Math.max(...w.section.map(p => p.y))) : top;
}

/** The highest an opening's top may be: the wall over it less the wall it keeps above it. */
export const openingTopLimit = (w: StudioWall, o: Place) => wallTopOver(w, o) - margins(w, o.kind).top;

/** The wall an opening keeps above it on this wall, cm. */
export const openingTopMargin = (w: StudioWall, kind: OpeningKind) => margins(w, kind).top;

/** Whether the wall's shape keeps it from the plain rule of its height. */
export const isShapedWall = (w: StudioWall) => !!(w.outline || w.section);

export interface OpeningSize { readonly width: number; readonly height: number; readonly sill: number }
const fits = (w: StudioWall, kind: OpeningKind, size: OpeningSize, offset: number) =>
  size.sill + size.height <= openingTopLimit(w, { kind, offset, width: size.width, sill: size.sill }) + .01;

/** Where along a wall `length` long an opening of `kind` and `size` can go, nearest `prefer` first: on the wall, clear
 * of the other openings on it (a wall item only of those at its height) and, unless `anyHeight`, inside its shape.
 * `skip` leaves one opening out. A shaped wall is tried every centimetre too, as its room changes along it. */
export function openingPlaces(studio: Studio, w: StudioWall, length: number, kind: OpeningKind, size: OpeningSize, prefer: number,
  skip?: string, anyHeight = false): number[] {
  const lim = openingLimits(kind), range = openingRange(length, size.width, lim.endMargin);
  const margin = isWallUtility(kind) ? lim.gap : L.openingMargin;
  const taken = studio.openings
    .filter(o => o.id !== skip && o.wall === w.id
      && (!isWallUtility(kind) && !isWallUtility(o.kind) || Math.min(o.sill + o.height, size.sill + size.height) - Math.max(o.sill, size.sill) > -margin))
    .map(o => [o.offset - o.width / 2 - margin, o.offset + o.width / 2 + margin] as const)
    .sort((p, q) => p[0] - q[0]);
  const free = (c: number) => taken.every(([s, e]) => c + size.width / 2 <= s + .01 || c - size.width / 2 >= e - .01);
  const along = w.outline && range.max >= range.min ? Array.from({ length: Math.floor(range.max - range.min) + 1 }, (_, i) => range.min + i).concat(range.max) : [];
  return [prefer, ...taken.flatMap(([s, e]) => [s - size.width / 2, e + size.width / 2]), ...along]
    .filter(c => c >= range.min - .01 && c <= range.max + .01 && free(c) && (anyHeight || fits(w, kind, size, c)))
    .sort((p, q) => Math.abs(p - prefer) - Math.abs(q - prefer));
}

const round = (n: number) => Math.round(n * 10) / 10;
const floor = (n: number) => Math.floor(n * 10 + 1e-6) / 10;

/** Openings that stick out of their wall's shape (rooms saved before this rule, when a shape could be drawn through a
 * door) are put back inside it: moved along the wall to the nearest place where they fit as they are; else, where the
 * wall is tallest for them, lowered to fit; else, with no room anywhere, left out. Every other opening is kept as it
 * is, so a room that was already valid comes back exactly as it was. */
export function fitOpenings(studio: Studio): Studio {
  let room = studio;
  for (const o of studio.openings) {
    const w = room.walls.find(x => x.id === o.wall), line = w && wallLine(room, w);
    if (!w || !line || !isShapedWall(w) || fits(w, o.kind, o, o.offset)) continue;
    const size = { width: o.width, height: o.height, sill: o.sill };
    const placed = openingPlaces(room, w, line.length, o.kind, size, o.offset, o.id).map(round).find(c => fits(w, o.kind, size, c));
    let next: StudioOpening | null = placed === undefined ? null : { ...o, offset: placed };
    if (!next) {
      const minHeight = isWallUtility(o.kind) ? openingLimits(o.kind).minHeight : 30;
      const tallest = openingPlaces(room, w, line.length, o.kind, size, o.offset, o.id, true).map(round)
        .map(offset => ({ offset, height: floor(openingTopLimit(w, { ...o, offset }) - o.sill) }))
        .reduce<{ offset: number; height: number } | null>((best, c) => !best || c.height > best.height + .01 ? c : best, null);
      if (tallest && tallest.height >= minHeight) next = { ...o, offset: tallest.offset, height: Math.min(o.height, tallest.height) };
    }
    room = { ...room, openings: next ? room.openings.map(x => x.id === o.id ? next! : x) : room.openings.filter(x => x.id !== o.id) };
  }
  return room;
}
