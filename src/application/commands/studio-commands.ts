import { addRoomBeside } from '../../domain/studio/studio-rooms';
import type { EditorCabinet, EditorScene } from '../projects/editor-scene';
import { createCabinetGeometry } from '../../domain/geometry/cabinet-geometry.js';
import { createStudio, studioTemplate } from '../../domain/studio/studio-templates';
import type { StudioTemplateId } from '../../domain/studio/studio-templates';
import { addOpening, setInsideLength, setWallWidths, suggestWall, translateStudio } from '../../domain/studio/studio-edit';
import { addCeiling } from '../../domain/studio/studio-ceiling';
import { studioProblems } from '../../domain/studio/studio-validation';
import { newWallClash } from '../../domain/studio/wall-solids';
import { sameStudioStructure } from '../../domain/studio/studio-paint';
import { studioObstacles } from '../../domain/studio/studio-obstacles';
import { flushAgainst, placeAgainstWall, pushOutOfWalls, snapToWall, wallSpot } from '../../domain/studio/studio-placement';
import type { Pose } from '../../domain/studio/studio-placement';
import { cornerDegree, STUDIO_LIMITS, wallFace, wallLine } from '../../domain/studio/studio';
import type { OpeningKind, Studio, StudioWall } from '../../domain/studio/studio';
import { narrowest, widthsProblem, type WallWidths } from '../../domain/studio/wall-widths';
import { isWallUtility, openingNoun } from '../../domain/studio/wall-utilities';
import { MIN_WARDROBE_WIDTH } from '../../domain/wardrobe/cabinet-limits';
import { cabinetBox } from '../../domain/pieces/pieces';
import type { StudioContext } from '../../domain/catalog/studio-context';

/** Wardrobes that go with a moving wall: where they stood, and the room before the move. */
export interface Carried { readonly from: Studio; readonly wall: string; readonly list: readonly { id: number; x: number; z: number }[] }

interface StudioCommandOptions {
  checkpoint: () => void;
  discardCheckpoint: () => void;
  report: (message: string) => void;
}

/** Room commands: place a built-in studio, edit its walls, and keep wardrobes out of the walls.
 * Every change is checked before it is committed and refused with a reason. */
export function createStudioCommands(studioCtx: StudioContext, getScene: () => EditorScene, { checkpoint, report }: StudioCommandOptions) {
  /** Collision against a given room (the current one, or one being considered). */
  const collisionWith = (room: Studio | undefined, others: () => readonly EditorCabinet[]) => createCabinetGeometry(studioCtx, others, () => studioObstacles(room));
  /** Wardrobes that a room's walls would cut through. */
  const blockedBy = (room: Studio) => {
    const walls = collisionWith(room, () => []);
    return getScene().wardrobes.filter(c => walls.cabinetCollides(c));
  };

  /** Puts a built-in studio around the wardrobes: its wardrobe wall behind them, centred on them.
   * Wardrobes caught in a wall move out to the room side. Refused if they cannot all fit. */
  function placeStudio(id: StudioTemplateId | 'none') {
    const scene = getScene();
    if (id === 'none') {
      if (!scene.studio) return false;
      checkpoint();
      delete scene.studio;
      return true;
    }
    if (id === 'custom' || !studioTemplate(id)) return false;
    const bounds = createCabinetGeometry(studioCtx, () => scene.wardrobes).sceneBounds();
    const room = translateStudio(createStudio(id), Math.round(bounds.x * 10) / 10, Math.round((bounds.z - bounds.d / 2) * 10) / 10);
    const poses = new Map<number, Pose>();
    for (const cabinet of scene.wardrobes) {
      const others = () => scene.wardrobes.filter(o => o.id !== cabinet.id).map(o => ({ ...o, ...poses.get(o.id) }));
      const collision = collisionWith(room, others);
      const freed = pushOutOfWalls(room, cabinet, cabinetBox(studioCtx, cabinet), pose => collision.cabinetCollides({ ...cabinet, ...pose }));
      if (!freed) {
        report('Your wardrobes do not fit in this room. Choose a bigger room, or move them apart first.');
        return false;
      }
      if (freed.x !== cabinet.x || freed.z !== cabinet.z) poses.set(cabinet.id, freed);
    }
    checkpoint();
    scene.studio = room;
    for (const cabinet of scene.wardrobes) Object.assign(cabinet, poses.get(cabinet.id) ?? {});
    if (poses.size) report(`${poses.size === 1 ? 'A wardrobe was' : poses.size + ' wardrobes were'} moved out of the wall`);
    return true;
  }

  /** Adds another room without changing the existing room or furniture. */
  function addStudioRoom(id: StudioTemplateId | 'none') {
    const room = getScene().studio;
    if (id === 'none' || !room?.walls.length) return placeStudio(id);
    if (id === 'custom' || !studioTemplate(id)) return false;
    const result = addRoomBeside(room, createStudio(id), studioProblem);
    if (!result.studio) { report(result.reason!); return false; }
    checkpoint();
    getScene().studio = result.studio;
    return true;
  }

  /** Why a room could not be built as it is, or null. Changes nothing: drags use it to go as far as
   * the room allows. Wardrobes `carried` with a moving wall are checked where they would stand. */
  function studioProblem(next: Studio, carried?: Carried): string | null {
    // Walls are solid: none may run into another (compared with the room as it is, so an old room stays editable).
    const first = studioProblems(studioCtx, next)[0] ?? newWallClash(getScene().studio, next);
    if (first) return first;
    if (!carried?.list.length) return blockedBy(next).length ? 'A wardrobe is in the way. Move it before moving this wall.' : null;
    const poses = carriedPoses(carried, next), moved = (c: EditorCabinet) => ({ ...c, ...poses.get(c.id) });
    const all = createCabinetGeometry(studioCtx, () => getScene().wardrobes.map(moved), () => studioObstacles(next));
    return getScene().wardrobes.some(c => all.cabinetCollides(moved(c))) ? 'A wardrobe is in the way. Move it before moving this wall.' : null;
  }

  /** Wardrobes standing flush and square against a wall, on either face: they go with it when it moves, as a built-in does. */
  function standingAgainst(wallId: string): Carried {
    const room = getScene().studio, w = room?.walls.find(x => x.id === wallId), line = room && w && wallLine(room, w);
    if (!room || !w || !line) return { from: room!, wall: wallId, list: [] };
    const list = getScene().wardrobes.filter(c => {
      const turn = ((c.angle - line.angle) % 360 + 360) % 360, a = c.angle * Math.PI / 180;
      const bx = c.x - Math.sin(a) * c.state.d / 2 - line.a.x, bz = c.z - Math.cos(a) * c.state.d / 2 - line.a.z;
      const along = bx * line.ux + bz * line.uz, across = bx * line.nx + bz * line.nz;
      // Against its room face, facing out of it, or against its back, facing the other way.
      const front = (turn < .5 || turn > 359.5) && Math.abs(across - w.thickness / 2) < 2, back = Math.abs(turn - 180) < .5 && Math.abs(across + w.thickness / 2) < 2;
      return (front || back) && along > 0 && along < line.length;
    }).map(c => ({ id: c.id, x: c.x, z: c.z }));
    return { from: room, wall: wallId, list };
  }
  /** Where carried wardrobes stand once their wall has moved from where it was to `next`. */
  function carriedPoses(carried: Carried, next: Studio) {
    const w = carried.from.walls.find(x => x.id === carried.wall), was = w && wallLine(carried.from, w), now = w && wallLine(next, w);
    const shift = was && now ? (now.a.x - was.a.x) * was.nx + (now.a.z - was.a.z) * was.nz : 0;
    return new Map(carried.list.map(c => [c.id, { x: Math.round((c.x + (was?.nx ?? 0) * shift) * 10) / 10, z: Math.round((c.z + (was?.nz ?? 0) * shift) * 10) / 10 }]));
  }
  /** Moves carried wardrobes to stand against their wall in `next`. */
  function carryWardrobes(carried: Carried, next: Studio) {
    const poses = carriedPoses(carried, next);
    for (const c of getScene().wardrobes) Object.assign(c, poses.get(c.id) ?? {});
  }

  /** Commits an edit to the room. `recordHistory` false is a live preview during a drag (the drag
   * takes one checkpoint when it ends). Refused, with the reason, if the room would not be valid or
   * a wall would cut through a wardrobe. `quiet` previews skip the message; the drag shows it itself. */
  function editStudio(edit: (room: Studio) => Studio | null, recordHistory = true, quiet = false) {
    const scene = getScene();
    if (!scene.studio) return false;
    const next = edit(scene.studio);
    if (!next) return false;
    const problem = sameStudioStructure(scene.studio, next) ? studioProblems(studioCtx, next)[0] : studioProblem(next);
    if (problem) { if (!quiet) report(problem); return false; }
    if (JSON.stringify(next) === JSON.stringify(scene.studio)) return false;
    if (recordHistory) checkpoint();
    scene.studio = next;
    return true;
  }

  /** The room with a wall as long inside as asked, or why it cannot be. A wall can grow or shrink at either end. Prefer a free
   * end so joined walls stay put; if that candidate is blocked, try the other end before refusing. */
  function withWallLength(room: Studio, wall: StudioWall, length: number): { next?: Studio; reason?: string | null } {
    const ends = cornerDegree(room, wall.a) < cornerDegree(room, wall.b) ? [true, false] : [false, true];
    let reason: string | null = null;
    for (const fromEnd of ends) {
      const next = setInsideLength(studioCtx, room, wall.id, length, fromEnd);
      if (!next) continue;
      const problem = studioProblem(next);
      if (!problem) return { next };
      reason ??= problem;
    }
    return { reason };
  }
  /** What the single Length field does. Rejected attempts never mutate the room. */
  function resizeWallLength(id: string, length: number, recordHistory = true, quiet = false) {
    const room = getScene().studio, wall = room?.walls.find(w => w.id === id), face = room && wall && wallFace(room, wall);
    if (!room || !wall || !face || !Number.isFinite(length)) return false;
    if (length < STUDIO_LIMITS.minWallLength || length > STUDIO_LIMITS.maxWallLength) return false;
    if (Math.abs(length - face.length) < .05) return false;
    const { next, reason } = withWallLength(room, wall, length);
    if (next) return editStudio(() => next, recordHistory, quiet);
    if (reason && !quiet) report(reason);
    return false;
  }

  /** A wall as it was measured at three heights (studio/wall-widths.ts): as long inside as the narrowest, by the rule its
   * Length has; none: its one length again. Whether the wall is so now; refused with the reason. */
  function measureWall(id: string, widths: WallWidths | null): boolean {
    const room = getScene().studio, wall = room?.walls.find(w => w.id === id), face = room && wall && wallFace(room, wall);
    if (!room || !wall || !face) return false;
    const problem = widths && widthsProblem(widths);
    if (problem) { report(problem); return false; }
    const length = widths ? narrowest(widths) : face.length;
    const { next, reason } = Math.abs(length - face.length) < .05 ? { next: room } : withWallLength(room, wall, length);
    if (!next) { if (reason) report(reason); return false; }
    const measured = setWallWidths(studioCtx, next, id, widths ?? undefined)!;
    return JSON.stringify(measured.walls) === JSON.stringify(room.walls) || editStudio(() => measured);
  }

  /** Adds a wall: from a free wall end (the selected wall's first), else free-standing in the room. With
   * no room yet, a wall behind the wardrobes. Returns the new wall's id, or null with the reason. */
  function addStudioWall(prefer?: string): string | null {
    const room = getScene().studio;
    if (!room?.walls.length) return placeStudio('wall') ? getScene().studio!.walls[0]!.id : null;
    // Prefer a spot that leaves the wardrobes room to open: no new wall within 70 cm of one.
    const clear = (next: Studio) => { const w = next.walls.at(-1)!; return !crowds(next, w.id) && !studioProblem(next); };
    const found = suggestWall(studioCtx, room, clear, prefer) ?? suggestWall(studioCtx, room, next => !studioProblem(next), prefer);
    if (!found) { report('There is no free space for another wall. Move a wall or a wardrobe first.'); return null; }
    checkpoint();
    getScene().studio = found.studio;
    return found.wall;
  }

  /** Puts a ceiling shape (stairs, a landing, a slope, a box) on the given wall, or else on the wall the most
   * wardrobe width stands against (the longest wall without wardrobes). Returns its id, or null with the reason. */
  function addStudioCeiling(shape: string, wallId?: string): string | null {
    const room = getScene().studio;
    if (!room) { report('Add a room first, then its stairs or sloped ceiling.'); return null; }
    const against = (id: string) => standingAgainst(id).list.reduce((n, c) => n + (getScene().wardrobes.find(w => w.id === c.id)?.state.w ?? 0), 0);
    const walls = wallId ? room.walls.filter(w => w.id === wallId)
      : room.walls.slice().sort((p, q) => against(q.id) - against(p.id) || (wallLine(room, q)?.length ?? 0) - (wallLine(room, p)?.length ?? 0));
    for (const w of walls) {
      const next = addCeiling(room, w.id, shape);
      if (!next || studioProblem(next)) continue;
      checkpoint();
      getScene().studio = next;
      return next.ceilings!.at(-1)!.id;
    }
    report('This wall is too short for that ceiling.');
    return null;
  }

  /** Adds a door, window, archway or wall utility: to the given wall, or else to the longest wall with room for it
   * where no wardrobe stands in front of it. Returns its id, or null with the reason. */
  function addStudioOpening(kind: OpeningKind, wallId?: string): string | null {
    const room = getScene().studio;
    if (!room) { report('Add a room first, then its doors, windows and wall items.'); return null; }
    const name = openingNoun(kind), utility = isWallUtility(kind);
    const walls = wallId ? room.walls.filter(w => w.id === wallId) : room.walls.slice().sort((p, q) => (wallLine(room, q)?.length ?? 0) - (wallLine(room, p)?.length ?? 0));
    let fallback: Studio | null = null;
    for (const w of walls) {
      const next = addOpening(studioCtx, room, w.id, kind);
      if (!next || studioProblem(next)) continue;
      if (utility || !inFrontOfOpening(next, next.openings.at(-1)!.id)) return commitOpening(next);
      fallback ??= next;
    }
    if (fallback && wallId) report(`A wardrobe stands in front of this ${name}. Move one of them.`);
    if (fallback) return commitOpening(fallback);
    report(wallId ? `This wall has no room for ${name}. Make it longer or move an opening.` : `No wall has room for ${name}.`);
    return null;
  }
  function commitOpening(next: Studio) {
    checkpoint();
    getScene().studio = next;
    return next.openings.at(-1)!.id;
  }
  /** Whether a wall comes within 70 cm of a wardrobe, on either side of it. */
  function crowds(room: Studio, id: string) {
    const box = studioObstacles(room).find(o => o.id === 'wall:' + id);
    if (!box) return false;
    const space = createCabinetGeometry(studioCtx, () => [], () => [{ ...box, state: { ...box.state, d: box.state.d + 140, w: box.state.w + 40 } }]);
    return getScene().wardrobes.some(c => space.cabinetCollides(c));
  }
  /** Whether a wardrobe stands in the half metre in front of an opening, where a person walks or looks. */
  function inFrontOfOpening(room: Studio, id: string) {
    const o = room.openings.find(x => x.id === id), w = o && room.walls.find(x => x.id === o.wall), line = w && wallLine(room, w);
    if (!o || !w || !line) return false;
    const off = w.thickness / 2 + 26, x = line.a.x + line.ux * o.offset + line.nx * off, z = line.a.z + line.uz * o.offset + line.nz * off;
    const space = createCabinetGeometry(studioCtx, () => [], () => [{ id: 'opening', x, y: 0, z, angle: line.angle, state: { w: o.width, d: 50, h: 400 } }]);
    return getScene().wardrobes.some(c => space.cabinetCollides(c));
  }

  /** Where a new wardrobe goes in the room: flush against the first free wall, facing in. Null when
   * there is no room (or no studio), so the caller places it beside the others. */
  function placeNewCabinet(cabinet: EditorCabinet): Pose | null {
    const room = getScene().studio;
    if (!room) return null;
    const collision = collisionWith(room, () => getScene().wardrobes);
    return placeAgainstWall(room, cabinetBox(studioCtx, cabinet), pose => collision.cabinetCollides({ ...cabinet, ...pose }));
  }

  /** A new wardrobe against a wall: filling its free stretch (studio-placement.ts `wallSpot`), exactly `width`
   * wide when given, or with its left side `from` cm from the wall's left end inside. Its pose, width and
   * depth, or null with the reason. */
  function fillWall(cabinet: EditorCabinet, wallId: string, width?: number, from?: number, side: 'front' | 'back' = 'front') {
    const room = getScene().studio, others = getScene().wardrobes.filter(c => c !== cabinet);
    // As wide as it stands on the wall: a copy's top may stand out past its sides.
    const standing = others.map(c => cabinetBox(studioCtx, c)), ends = cabinetBox(studioCtx, cabinet).w - cabinet.state.w;
    const at = room && from !== undefined ? flushAgainst(room, wallId, from, { w: width ?? cabinet.state.w, d: cabinet.state.d }, side) : null;
    const spot = at ? { pose: at, w: width ?? cabinet.state.w, d: cabinet.state.d }
      : room && from === undefined ? wallSpot(room, wallId, standing, { min: (width ?? MIN_WARDROBE_WIDTH) + ends, max: (width ?? 400) + ends, depth: cabinet.state.d }, side) : null;
    if (spot && !at) spot.w -= ends;
    const fits = spot && !collisionWith(room, () => others).cabinetCollides({ ...cabinet, ...spot.pose, state: { ...cabinet.state, w: spot.w, d: spot.d } });
    if (!fits) report(from !== undefined ? 'The wardrobe does not fit there on that wall: it would run into a wall, a door, a fixture or another wardrobe.'
      : 'This wall has no free stretch of ' + (width ?? MIN_WARDROBE_WIDTH) + ' cm for a wardrobe. It went where there is room.');
    return fits ? spot : null;
  }

  /** The flush, square pose against a wall for a wardrobe being dragged near it, if it is free. */
  function wallSnap(cabinet: EditorCabinet, pose: Pose, distance = 10, maxTurn = 20): Pose | null {
    const room = getScene().studio;
    if (!room) return null;
    const snapped = snapToWall(room, pose, cabinetBox(studioCtx, cabinet), distance, maxTurn);
    if (!snapped) return null;
    const collision = collisionWith(room, () => getScene().wardrobes);
    return collision.cabinetCollides({ ...cabinet, ...snapped }) ? null : snapped;
  }

  return { placeStudio, addStudioRoom, editStudio, resizeWallLength, measureWall, studioProblem, standingAgainst, carryWardrobes, addStudioWall, addStudioOpening, addStudioCeiling, placeNewCabinet, fillWall, wallSnap };
}
