import type { SpecEdit, SpecPlace, SpecProblem } from '../domain/design-spec';
import type { StudioContext } from '../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';
import { hangsOnWall } from '../../design/domain/furniture/piece-stand';
import { cabinetBox, pieceOf } from '../../layout/domain/pieces/pieces';
import { r1 } from '../../room/domain/wall-place';
import { roomHeight } from '../../design/domain/studio/studio';
import { ceilingClearance } from '../../layout/domain/studio/studio-clearance';
import { flushAgainst } from '../../room/domain/studio/studio-placement';
import { resolveShape } from '../../furniture/domain/wardrobe/shape/wardrobe-shape';
import type { EditorCabinet } from '../../editing/application/projects/editor-scene';
import { isWorktopFixture } from '../../design/domain/kitchen/kitchen-units';
import type { RoomBuild } from './build-spec-room';
import { createSpecWorktop } from './build-spec-worktop';
import { createPlaceRefusal } from './place-refusal';
import { wallId } from './spec-walls';

/**
 * How a spec's piece is sized, stood in the room (against a wall or anywhere on the floor) and hung, by the editor's own
 * commands. What a change gives together is judged together: a piece given a new place is sized away from the others and
 * then stood there, so a new width is not refused by what was beside the old place. A refusal says what is in the way and
 * what fits (place-refusal.ts). A sink or hob is held to its worktop instead (build-spec-worktop.ts).
 */
type PlaceAsk = Pick<SpecEdit, 'against' | 'side' | 'from' | 'place' | 'width' | 'height' | 'depth' | 'bottom'>;
/** How a refusal names the piece: "Its width", "It does not fit"; or by its kind, where it is being added. `set`: a set lays
 * it out, so a sink or hob takes the nearest place that holds it. `isNew`: it is being added, not changed. */
interface Named { readonly its: string; readonly it: string; readonly set?: boolean; readonly isNew?: boolean }
/** What adding and taking away leaves on a number (66.39999999999998 for 66.4), cm: such a size is the one meant. */
const SUM = 1e-6;
const AXES = [['width', 'w'], ['height', 'h'], ['depth', 'd']] as const;

export function createPiecePlacing({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createPiecePlacing');
  const { whyNotThere, whyNotWider, whyNotHung } = createPlaceRefusal({ studioCtx }), { standOnWorktop } = createSpecWorktop({ studioCtx });
  const overCeiling = ({ scene }: RoomBuild, cabinet: EditorCabinet) => ceilingClearance(scene.studio, cabinetBox(studioCtx, cabinet))(resolveShape(studioCtx, cabinet.state));

  /** Runs `size` with the piece alone in its room. */
  function alone<T>({ scene }: RoomBuild, cabinet: EditorCabinet, size: () => T): T {
    const { wardrobes, activeWardrobe } = scene;
    Object.assign(scene, { wardrobes: [cabinet], activeWardrobe: cabinet.id });
    try { return size(); } finally { Object.assign(scene, { wardrobes, activeWardrobe }); }
  }
  /** Runs `size` on an open floor: neither a wall nor the ceiling over the old place says how big it is at the new one. */
  function onOpenFloor<T>({ scene }: RoomBuild, size: () => T): T {
    const { studio } = scene;
    scene.studio = undefined;
    try { return size(); } finally { scene.studio = studio; }
  }

  /** Sizes a piece, stands it and hangs it as asked. Null when it is all as asked, else the first thing that is not. */
  function placePiece(build: RoomBuild, cabinet: EditorCabinet, ask: PlaceAsk, path: string, named: Named): SpecProblem | null {
    const { scene, commands, listen, heard } = build, moves = ask.against !== undefined || ask.place !== undefined, room = scene.studio, onTop = isWorktopFixture(cabinet.state);
    const free: (typeof AXES)[number][0][] = [], stood = cabinet.state.h;
    for (const [name, key] of AXES) {
      const asked = ask[name], value = asked !== undefined && Math.abs(asked - r1(asked)) < SUM ? r1(asked) : asked;
      const range = pieceOf(studioCtx, cabinet).limits()[name], outside = value !== undefined && range && (value < range[0]! || value > range[1]!);
      // A sink or hob is made at the size asked for, so its limits are asked here; anything else is sized to it.
      if (value === undefined || (cabinet.state[key] === value && !(onTop && outside))) continue;
      const size = () => { listen(); commands.setCabinetSize(key, value, false, cabinet); return cabinet.state[key] === value; };
      const sizeAway = () => size() || (onOpenFloor(build, size) && !!free.push(name));
      if (!(onTop && outside) && (moves ? alone(build, cabinet, sizeAway) : size())) continue;
      if (outside) return { path: `${path}.${name}`, message: `${named.its} ${name} is ${range[0]}–${range[1]} cm.` };
      // The size command stops under a ceiling without a word (a dragged edge just stops): the room's height is the reason.
      const refused = heard() ?? `It cannot be ${value} cm in ${name} there.${name === 'height' && room && value > cabinet.state.h ? ceilingSays(build) : ''}`;
      return { path: `${path}.${name}`, message: name === 'width' ? whyNotWider(build, cabinet, value, refused) : refused };
    }
    const { bottom } = ask, { w: width, h: height } = cabinet.state;
    if (bottom !== undefined) {
      if (!hangsOnWall(cabinet.state)) return { path: path + '.bottom', message: `${named.it} stands on ${onTop ? 'a worktop' : 'the floor'}: only a piece that hangs on its wall is hung at a height.` };
      const most = room ? r1(roomHeight(room) - height) : Infinity;
      if (bottom > most) return { path: path + '.bottom', message: `${named.it} is ${height} cm high: its underside can be ${most} cm at the most under the ceiling.` };
      commands.restorePose(cabinet.id, { y: bottom });
    }
    if (onTop) {
      const wall = ask.against === undefined ? undefined : { id: wallId(ask.against), number: ask.against as number, from: ask.from, side: ask.side };
      const off = wall ? standOnWorktop(build, cabinet, { wall, anyWidth: !!named.isNew && ask.width === undefined }) : ask.place ? standOnWorktop(build, cabinet, { place: ask.place, set: !!named.set }) : null;
      return off && { path: named.set ? path : `${path}.${off.field}`, message: off.message };
    }
    if (ask.against !== undefined) {
      const refused = standOnWall(build, cabinet, wallId(ask.against), ask.from, ask.side);
      if (refused) {
        const why = whyNotThere(build, { wall: ask.against, side: ask.side, from: ask.from, width, height, bottom: cabinet.y || 0 }, refused, cabinet);
        return { path: path + (ask.from === undefined ? '.against' : '.from'), message: `${named.it} does not fit there on wall ${ask.against}: ${why}` };
      }
    } else if (ask.place) {
      const refused = standAt(build, cabinet, placePose(ask.place));
      if (refused) return { path: path + '.place', message: `${named.it} does not fit there: ${refused}` };
    } else if (bottom !== undefined) {
      const refused = commands.pieceProblem({ family: 'cabinet', id: String(cabinet.id) });
      if (refused) return { path: path + '.bottom', message: `${named.it} does not hang there: ${whyNotHung(build, cabinet, bottom, refused)}` };
    }
    // Sized away from the ceiling it now stands under, or hung nearer to it: asked here what the size command asks.
    if ((free.length || bottom !== undefined) && overCeiling(build, cabinet)) {
      const name = bottom !== undefined ? 'bottom' : cabinet.state.h !== stood ? 'height' : free[0]!;
      return { path: `${path}.${name}`, message: `It cannot be ${ask[name]} cm ${name === 'bottom' ? 'off the floor' : 'in ' + name} there.${ceilingSays(build)}` };
    }
    return null;
  }
  const ceilingSays = ({ scene }: RoomBuild) => ` The ceiling is in the way: the room is ${roomHeight(scene.studio!)} cm high.`;
  return { placePiece };
}

const CLASH = 'it would run into a wall, a door, a fixture or another piece.';

/** A spec's floor place as a piece's pose. */
export const placePose = (place: SpecPlace) => ({ x: place.x, z: place.z, angle: place.turn ?? 0 });

/** Stands a piece against a wall as a person does: turned to face out of it and moved flush, its left side `from` cm
 * from the wall's left end inside (left out, the wall's free stretch); on the wall's back with `side`. Null when it
 * stands there, else why it does not. */
export function standOnWall(build: RoomBuild, cabinet: EditorCabinet, wall: string, from: number | undefined, side: 'front' | 'back' = 'front'): string | null {
  const { scene, commands, listen, heard } = build;
  const size = { w: cabinet.state.w, d: cabinet.state.d };
  listen();
  const pose = from !== undefined ? flushAgainst(scene.studio!, wall, from, size, side) : commands.fillWall(cabinet, wall, size.w, undefined, side)?.pose;
  if (!pose) return heard() ?? CLASH;
  return standAt(build, cabinet, pose);
}

/** Stands a piece at a pose on the floor as a person turns and moves it there (its height kept). Null when it stands
 * there, else why it does not: a wall, a door, a fixture or another piece in the way. */
export function standAt({ commands }: RoomBuild, cabinet: EditorCabinet, pose: { readonly x: number; readonly z: number; readonly angle: number }): string | null {
  const turn = (a: number) => ((a % 360) + 360) % 360, near = (a: number, b: number) => Math.abs(a - b) < .5;
  const there = () => near(cabinet.x, pose.x) && near(cabinet.z, pose.z) && turn(cabinet.angle) === turn(pose.angle);
  const before = { x: cabinet.x, y: cabinet.y, z: cabinet.z, angle: cabinet.angle }, problem = () => commands.pieceProblem({ family: 'cabinet', id: String(cabinet.id) });
  // It stands there already (sized on its own, it came out just there): no move finds what is in its way, so it is asked.
  if (there()) {
    settle(commands, cabinet, pose);
    const clash = problem();
    if (clash) commands.restorePose(cabinet.id, before);
    return clash;
  }
  if (turn(cabinet.angle) !== turn(pose.angle)) commands.commitCabinetTurn(cabinet, turn(pose.angle));
  if (!(near(cabinet.x, pose.x) && near(cabinet.z, pose.z))) commands.commitCabinetMove(cabinet, { ...pose, y: cabinet.y });
  if (there()) return settle(commands, cabinet, pose);
  // Where it stood left it no room to turn on the spot (in a corner, beside another piece): it is lifted to its new
  // place, and stays only if the piece itself finds nothing in its way there.
  commands.restorePose(cabinet.id, { x: pose.x, z: pose.z, angle: turn(pose.angle) });
  const clash = problem();
  if (!clash) return null;
  commands.restorePose(cabinet.id, before);
  return clash;
}

/** A move slides a piece until it touches what is in its way, so it can stop a hair short of the place asked (59.99996
 * for 60): the next piece stood flush beside it would then overlap it by that hair and be refused. It is set exactly where
 * it was asked to stand, unless that is in the way of something. */
function settle(commands: RoomBuild['commands'], cabinet: EditorCabinet, pose: { readonly x: number; readonly z: number; readonly angle: number }): null {
  if (cabinet.x === pose.x && cabinet.z === pose.z) return null;
  const moved = { x: cabinet.x, z: cabinet.z, angle: cabinet.angle };
  commands.restorePose(cabinet.id, { x: pose.x, z: pose.z, angle: cabinet.angle });
  if (commands.pieceProblem({ family: 'cabinet', id: String(cabinet.id) })) commands.restorePose(cabinet.id, moved);
  return null;
}
