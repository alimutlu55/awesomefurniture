import { CEILING_SHAPES, addCeiling, removeCeiling, type CeilingShapeId } from './studio-ceiling';
import { mapBoundary } from './surface-outline';
import { openingPlaces } from './opening-fit';
import { setWallSize } from './studio-edit';
import { STUDIO_LIMITS as L, nextId, roomHeight, wall, wallFace, wallLine } from '../../design/domain/studio/studio';
import type { Studio, StudioCeiling, StudioOpening } from '../../design/domain/studio/studio';

import type { StudioContext } from '../../catalogue/domain/studio-context';
/**
 * What a room part's own tools do beyond sizing it: which built-in a ceiling shape is (it is saved as a profile, never
 * as a kind), a copy of a door, window or built-in beside its original, a sloped ceiling moved to another wall, and
 * the whole room's inside size. Each edit returns the edited studio, or null when it does not apply; the caller validates.
 */

const round = (n: number) => Math.round(n * 10) / 10, EPS = .05;
const custom = (studio: Studio, part: Partial<Studio>): Studio => ({ ...studio, ...part, template: 'custom' });

/** The built-in a ceiling shape is, read from how it is built: a roof across the room, a drawn outline on the floor
 * (a pillar to the ceiling, a boxing below it) or hung (a stepped boxing), else a level beam, a flight or a flight
 * with a landing. */
export function builtInKind(studio: Studio, c: StudioCeiling): CeilingShapeId {
  if (c.run === 'across') return 'slope';
  if (c.outline) {
    const ys = c.outline.map(p => p.y), low = Math.min(...ys), high = Math.max(...ys);
    return low > EPS ? 'stepped' : high >= roomHeight(studio) - EPS ? 'pillar' : 'boxing';
  }
  if (c.profile.length > 2) return 'landing';
  return Math.abs(c.profile[0]!.y - c.profile.at(-1)!.y) < EPS ? 'box' : 'stairs';
}
export const builtInName = (kind: CeilingShapeId) => CEILING_SHAPES.find(s => s.id === kind)!.name;

/** The sizes a person measures of a built-in, in centimetres: how wide it is along its wall and from where, how far it
 * comes into the room, and its lowest and highest point. */
export function builtInSize(studio: Studio, c: StudioCeiling) {
  const w = wall(studio, c.wall), face = w && wallFace(studio, w), points = c.outline ?? c.profile;
  const ts = points.map(p => p.t), ys = points.map(p => p.y);
  return { from: Math.min(...ts) - (c.run === 'along' ? face?.start ?? 0 : 0), width: Math.max(...ts) - Math.min(...ts), depth: c.depth,
    low: Math.min(...c.profile.map(p => p.y)), high: Math.max(...ys), top: roomHeight(studio) };
}

/** A copy of a door, a window or a wall utility at the nearest free place on the same wall. */
export function duplicateOpening(studio: Studio, id: string): Studio | null {
  const o = studio.openings.find(x => x.id === id), w = o && wall(studio, o.wall), line = w && wallLine(studio, w);
  if (!o || !w || !line) return null;
  const place = openingPlaces(studio, w, line.length, o.kind, o, o.offset + o.width + L.openingMargin)[0];
  if (place === undefined) return null;
  const copy: StudioOpening = { ...o, id: nextId('o', studio.openings), offset: round(place) };
  return custom(studio, { openings: [...studio.openings, copy] });
}

/** A copy of a built-in beside its original along the wall: after it where the wall has the room, else before it. */
export function duplicateCeiling(studio: Studio, id: string): Studio | null {
  const c = studio.ceilings?.find(x => x.id === id), w = c && wall(studio, c.wall), face = w && wallFace(studio, w);
  if (!c || !face || c.run !== 'along') return null;
  const ts = (c.outline ?? c.profile).map(p => p.t), from = Math.min(...ts), to = Math.max(...ts), width = to - from;
  const taken = studio.ceilings!.filter(x => x.wall === c.wall && x.run === 'along').map(x => { const t = (x.outline ?? x.profile).map(p => p.t); return [Math.min(...t), Math.max(...t)] as const; });
  const free = (start: number) => start >= face.start - EPS && start + width <= face.end + EPS && taken.every(([a, b]) => start + width <= a + EPS || start >= b - EPS);
  const starts = [...taken.map(([, b]) => b), ...taken.map(([a]) => a - width)].filter(free).sort((p, q) => Math.abs(p - from) - Math.abs(q - from));
  if (!starts.length) return null;
  const shift = round(starts[0]! - from);
  const copy = { ...mapBoundary(c, p => ({ ...p, t: round(p.t + shift) }), roomHeight(studio)), id: nextId('k', studio.ceilings!) };
  return custom(studio, { ceilings: [...studio.ceilings!, copy] });
}

/** A sloped ceiling taken to another wall: it comes down to that wall at the height it had, as far into the room as it
 * reached where the room there is deep enough. It keeps its id. */
export function moveSlope(studio: Studio, id: string, wallId: string): Studio | null {
  const c = studio.ceilings?.find(x => x.id === id);
  if (!c || c.run !== 'across' || c.wall === wallId) return null;
  const without = removeCeiling(studio, id), placed = without && addCeiling(without, wallId, 'slope'), fresh = placed?.ceilings?.at(-1);
  if (!placed || !fresh) return null;
  const depth = Math.min(c.depth, fresh.depth), low = c.profile[0]!.y, high = fresh.profile.at(-1)!.y;
  const moved: StudioCeiling = { ...fresh, id, depth, profile: [{ t: 0, y: low }, { t: depth, y: high }] };
  return custom(placed, { ceilings: placed.ceilings!.map(x => x === fresh ? moved : x) });
}

/** A room of four walls square to each other, as its inside length (along its first wall) and width; null for any
 * other plan, whose walls are sized one at a time. */
export function rectangleRoom(studio: Studio): { length: number; width: number; along: string; across: string } | null {
  if (studio.walls.length !== 4) return null;
  const lines = studio.walls.map(w => ({ w, line: wallLine(studio, w), face: wallFace(studio, w) }));
  if (lines.some(x => !x.line || !x.face)) return null;
  const [a, b, c, d] = lines as { w: typeof lines[number]['w']; line: NonNullable<ReturnType<typeof wallLine>>; face: NonNullable<ReturnType<typeof wallFace>> }[];
  const square = (p: typeof a, q: typeof a) => Math.abs(p!.line.ux * q!.line.ux + p!.line.uz * q!.line.uz) < 1e-3;
  const closed = lines.every((x, k) => { const next = lines[(k + 1) % 4]!.w; return x.w.b === next.a || x.w.a === next.b || x.w.a === next.a || x.w.b === next.b; });
  if (!closed || !square(a, b) || !square(b, c) || !square(c, d)) return null;
  if (Math.abs(a!.face.length - c!.face.length) > .2 || Math.abs(b!.face.length - d!.face.length) > .2) return null;
  return { length: a!.face.length, width: b!.face.length, along: a!.w.id, across: b!.w.id };
}

/** Every wall at one height: the room's ceiling height. A shaped wall keeps its shape in proportion. */
export function setRoomHeight(studioCtx: StudioContext, studio: Studio, height: number): Studio | null {
  if (!Number.isFinite(height)) return null;
  return studio.walls.reduce<Studio | null>((room, w) => room && setWallSize(studioCtx, room, w.id, { height: round(height) }), studio);
}

/** The bar a chosen part of the room has (contextual-actions.js): the room with nothing chosen, a door among the
 * openings, and of the built-ins the sloped ceiling and those that turn round along their wall. */
export function roomPartContext(studio: Studio | undefined, chosen: { readonly kind: string; readonly id: string } | null | undefined): string {
  if (!chosen) return 'studio';
  if (chosen.kind === 'fixture' || chosen.kind === 'furnishing') return 'room-' + chosen.kind;
  if (chosen.kind === 'opening') return studio?.openings.find(o => o.id === chosen.id)?.kind === 'door' ? 'door' : 'opening';
  const ceiling = chosen.kind === 'ceiling' ? studio?.ceilings?.find(c => c.id === chosen.id) : undefined;
  if (!studio || !ceiling) return chosen.kind;
  const kind = builtInKind(studio, ceiling);
  return kind === 'slope' ? 'slope' : kind === 'stairs' || kind === 'landing' || kind === 'stepped' ? 'stairs' : 'ceiling';
}
