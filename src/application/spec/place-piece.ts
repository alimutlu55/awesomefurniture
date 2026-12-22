import type { SpecPlace } from '../../domain/spec/design-spec';
import { flushAgainst } from '../../domain/studio/studio-placement';
import type { EditorCabinet } from '../projects/editor-scene';
import type { RoomBuild } from './build-spec-room';

/** How a spec's piece is stood in the room: against a wall or anywhere on the floor, by the editor's own moves. */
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
  const before = { x: cabinet.x, y: cabinet.y, z: cabinet.z, angle: cabinet.angle };
  if (turn(cabinet.angle) !== turn(pose.angle)) commands.commitCabinetTurn(cabinet, turn(pose.angle));
  if (!(near(cabinet.x, pose.x) && near(cabinet.z, pose.z))) commands.commitCabinetMove(cabinet, { ...pose, y: cabinet.y });
  if (there()) return settle(commands, cabinet, pose);
  // Where it stood left it no room to turn on the spot (in a corner, beside another piece): it is lifted to its new
  // place, and stays only if the piece itself finds nothing in its way there.
  commands.restorePose(cabinet.id, { x: pose.x, z: pose.z, angle: turn(pose.angle) });
  const clash = commands.pieceProblem({ family: 'cabinet', id: String(cabinet.id) });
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
