import type { createSceneCommands } from '../../layout/application/commands/scene-commands';
import type { RoomUnder } from '../../layout/application/projects/room-under';
import type { EditorCabinet, EditorScene } from '../../editing/application/projects/editor-scene';
import type { SpecProblem, SpecRoom, SpecRoomPiece } from '../domain/design-spec';
import { wallFace } from '../../design/domain/studio/studio';
import { paintWalls } from '../../room/domain/studio-paint';
import { setSkirting } from '../../room/domain/skirting';
import { moveFixture } from '../../layout/domain/studio/fixtures/fixture-list';
import { moveFurnishing, setFurnishingSize } from '../../layout/domain/studio/furnishings/furnishing-edit';
import type { StudioContext } from '../../catalogue/domain/studio-context';
import { type AskedRoomPiece, type Family, KINDS, nounOf, roomPieceProblem, whichRoomPiece } from './spec-room-piece-checks';
import { noSuchWall, wallId, wallNumberOrId } from './spec-walls';

/**
 * The parts of a spec's room that a person adds and changes in Studio, built by the editor's own room commands: wall
 * paint, fixtures on the walls and furnishings on the floor (its walls, corners and openings: room-steps.ts). Each is refused
 * where the editor refuses it, with its reason, at its path in the spec.
 */
type Commands = ReturnType<typeof createSceneCommands>;
export interface RoomBuild {
  /** The studio context the spec is built under. */
  readonly studioCtx: StudioContext;
  readonly scene: EditorScene;
  readonly commands: Commands;
  /** Asked of every place a sink or hob may go; undefined for a design given before, which opens as it was given. */
  readonly roomUnder: RoomUnder | undefined;
  /** What the commands said since `listen()` was last called: the reason a command refused. */
  readonly heard: () => string | undefined;
  readonly listen: () => void;
  readonly problems: SpecProblem[];
  /** What was done to a piece that the spec did not ask for, for the report's warnings. */
  readonly notes: PieceNote[];
  /** A design given before, being opened: what cannot be built in it stays as it was given. */
  readonly opening: boolean;
  /** A piece's number in the design this change is made to (view_design's), by its id; one the change adds has none. */
  readonly numberOf: (id: number) => number | undefined;
  /** Where in the spec each piece it adds was asked for, by its id. */
  readonly askedAt: Map<number, string>;
}
export interface PieceNote { readonly piece: EditorCabinet; readonly said: string }

/** The wall a spec names, or a problem at `path` naming the walls there are. */
function wallOf({ scene, problems }: RoomBuild, n: number | undefined, path: string): string | undefined {
  const wrong = noSuchWall(scene.studio, n, path, { listed: wallNumberOrId });
  if (wrong) problems.push(wrong);
  return wrong || n === undefined ? undefined : wallId(n);
}

/** The room's skirting board: its size, or none. */
export function buildSkirting(build: RoomBuild, skirting: SpecRoom['skirting']): void {
  if (skirting === undefined || !build.scene.studio) return;
  build.listen();
  // The room may have that skirting already: refused only with a reason.
  if (!build.commands.editStudio(room => setSkirting(room, skirting)) && build.heard()) build.problems.push({ path: 'room.skirting', message: build.heard()! });
}

/** Wall paint, on one wall or on all. */
export function buildPaint(build: RoomBuild, paint: SpecRoom['paint']): void {
  paint?.forEach((p, k) => {
    const path = `room.paint[${k}]`, room = build.scene.studio;
    if (!room) return build.problems.push({ path, message: 'Paint needs a room: add one under "room".' });
    const before = build.problems.length, wall = wallOf(build, p.wall, path + '.wall') ?? room.walls[0]?.id;
    if (build.problems.length > before || !wall) return;
    const change = { color: p.color, ...(p.paint === undefined ? {} : { paint: p.paint }), ...(p.finish === undefined ? {} : { finish: p.finish as never }) };
    if (!paintWalls(room, wall, change, p.wall === undefined)) {
      return build.problems.push({ path, message: 'Give "color" as #rrggbb, "paint" as a maker\'s paint id with its colour, and "finish" as matte, eggshell or satin.' });
    }
    build.commands.editStudio(studio => paintWalls(studio, wall, change, p.wall === undefined));
  });
}

/** Fixtures (on a wall) or furnishings (on the floor), each added by the editor's command, or one already there named by
 * `change`, then fitted, sized, turned and finished by the same edits its toolbar makes, or taken out. */
export function buildRoomPieces(build: RoomBuild, family: Family, pieces: readonly SpecRoomPiece[] | undefined): void {
  const { commands, scene, problems } = build;
  // The ones already there keep the numbers the report gave them, whatever this spec takes out before.
  const there = [...((family === 'fixture' ? scene.studio?.fixtures : scene.studio?.furnishings) ?? [])];
  pieces?.forEach((p, k) => {
    const asked = whichRoomPiece(family, p, `${KINDS[family].at}[${k}]`, there, scene.studio);
    if ('refused' in asked) return problems.push(asked.refused);
    const misplaced = roomPieceProblem(asked), { existing } = asked;
    if (misplaced) return problems.push(misplaced);
    if (existing && p.remove) return void (family === 'fixture' ? commands.removeStudioFixture(existing.id) : commands.removeStudioFurnishing(existing.id));
    const piece = addRoomPiece(build, asked);
    if ('refused' in piece) return problems.push(piece.refused);
    const wrong = applySetup(build, piece) ?? placeRoomPiece(build, piece) ?? finishRoomPiece(build, piece) ?? notWhereAsked(build, piece);
    if (wrong) problems.push(wrong);
  });
}

/** A fixture or furnishing that is in the room, as the spec asks for it. */
interface RoomPiece extends AskedRoomPiece {
  readonly id: string;
  /** Where on its wall it was asked to stand: its middle, along the whole wall and from where the wall starts inside. */
  readonly along: { readonly near: number; readonly start: number } | undefined;
}
interface FloorPlace { readonly x: number; readonly z: number; readonly angle: number }
const AXES = ['width', 'depth', 'height'] as const;

/** Adds one to the room by the editor's own command, near where it is asked for; one already there is only read. */
function addRoomPiece(build: RoomBuild, asked: AskedRoomPiece): RoomPiece | { readonly refused: SpecProblem } {
  const { family, p, path, room, existing, name } = asked, { commands } = build;
  const wall = existing && family === 'fixture' ? (existing as { wall: string }).wall : p.wall === undefined ? undefined : wallId(p.wall);
  const face = wall ? wallFace(room, room.walls.find(w => w.id === wall)!) : null, along = face && p.at !== undefined ? { near: face.start + p.at, start: face.start } : undefined;
  build.listen();
  const id = existing?.id ?? (family === 'fixture' ? commands.addStudioFixture(name, wall, along?.near) : commands.addStudioFurnishing(name, wall, along?.near));
  return id ? { ...asked, id, along } : { refused: { path, message: build.heard() ?? `There is no room for the ${nounOf(asked)}.` } };
}

/** Its type, then how it is fitted: a fixture whose kind has setups. */
function applySetup(build: RoomBuild, piece: RoomPiece): SpecProblem | null {
  const { family, p, path, kind, id } = piece, { commands } = build;
  build.listen();
  if (p.type !== undefined) commands.commitPiece({ family, id }, { action: 'type', id: p.type });
  if (p.setup === undefined) return null;
  const setups = 'setups' in kind ? (kind.setups ?? []).map(s => s.id) : [], noun = nounOf(piece);
  if (family !== 'fixture' || !setups.includes(p.setup)) {
    return { path: path + '.setup', message: setups.length ? `A ${noun} is fitted as ${setups.map(s => `"${s}"`).join(', ')}.` : `A ${noun} has no setups: choose its "type".` };
  }
  commands.setFixtureSetup(id, p.setup);
  return null;
}

/** Its size, its turn and where it stands. One that is given a place goes there at the size it is given, in one edit: where
 * it was first set down has no say in either. */
function placeRoomPiece(build: RoomBuild, piece: RoomPiece): SpecProblem | null {
  // Read before it is turned, so a place without a turn of its own keeps the way it was set down.
  const { p, existing, id } = piece, to = p.place && { x: p.place.x, z: p.place.z, angle: p.place.turn ?? build.scene.studio?.furnishings?.find(f => f.id === id)?.angle ?? 0 };
  return (to && !existing ? setDownAt(build, piece, to) : null)
    ?? sizeRoomPiece(build, piece) ?? turnRoomPiece(build, piece) ?? moveAlongWall(build, piece) ?? (to ? moveTo(build, piece, to) : null);
}

/** A new furnishing at its place, at the size it is given. */
function setDownAt(build: RoomBuild, piece: RoomPiece, to: FloorPlace): SpecProblem | null {
  const { p, id } = piece, size = Object.fromEntries(AXES.filter(axis => p[axis] !== undefined).map(axis => [axis, p[axis]]));
  build.commands.editFurnishing(id, studio => {
    const sized = Object.keys(size).length ? setFurnishingSize(build.studioCtx, studio, id, size) : studio;
    return sized && moveFurnishing(sized, id, to);
  });
  return notAt(build, piece, to);
}

/** Each side of it that is given and is not so already. */
function sizeRoomPiece(build: RoomBuild, piece: RoomPiece): SpecProblem | null {
  const { family, p, path, id } = piece;
  for (const axis of AXES) {
    const value = p[axis];
    if (value === undefined || inRoom(build, piece)?.[axis] === value) continue;
    build.listen();
    build.commands.commitPiece({ family, id }, { action: 'size', axis, value });
    if (inRoom(build, piece)?.[axis] !== value) return { path: `${path}.${axis}`, message: build.heard() ?? `A ${nounOf(piece)} cannot be ${value} cm in ${axis} there.` };
  }
  return null;
}

/** The way it is turned: a furnishing. */
function turnRoomPiece(build: RoomBuild, { family, p, path, id }: RoomPiece): SpecProblem | null {
  if (p.turn === undefined) return null;
  if (family !== 'furnishing') return { path: path + '.turn', message: 'A fixture stays square to its wall: only a furnishing is turned.' };
  build.listen();
  build.commands.turnStudioFurnishing(id, p.turn);
  return null;
}

/** A fixture already there moved along its wall; a new one was added where it is asked for. */
function moveAlongWall(build: RoomBuild, { family, path, existing, id, along }: RoomPiece): SpecProblem | null {
  if (!existing || family !== 'fixture' || !along) return null;
  build.listen();
  build.commands.editFixture(id, studio => moveFixture(studio, id, along.near));
  const now = build.scene.studio?.fixtures?.find(f => f.id === id);
  return now && Math.abs(now.offset - along.near) < .1 ? null : { path: path + '.at', message: build.heard() ?? 'It does not fit there on its wall.' };
}

/** A furnishing moved to its place on the floor. */
function moveTo(build: RoomBuild, piece: RoomPiece, to: FloorPlace): SpecProblem | null {
  build.listen();
  build.commands.editFurnishing(piece.id, studio => moveFurnishing(studio, piece.id, to));
  return notAt(build, piece, to);
}

/** Its finishes, group by group, up to the first its kind does not have. */
function finishRoomPiece(build: RoomBuild, piece: RoomPiece): SpecProblem | null {
  const { family, p, path, kind, id } = piece, groups = kind.finishes as readonly string[];
  for (const [group, choice] of Object.entries(p.finish ?? {})) {
    if (!groups.includes(group)) return { path: `${path}.finish.${group}`, message: `A ${nounOf(piece)}'s finishes are ${groups.map(g => `"${g}"`).join(', ') || 'none'}.` };
    // The finishes of that group, from the registry the editor's swatches are drawn from.
    const offered = (KINDS[family].finishes as Readonly<Record<string, readonly { id: string }[]>>)[group]!.map(f => f.id);
    if (!offered.includes(choice)) return { path: `${path}.finish.${group}`, message: `There is no ${group} finish "${choice}": use ${offered.map(f => `"${f}"`).join(', ')}.` };
    build.commands.commitPiece({ family, id }, { action: 'finish', group, id: choice });
  }
  return null;
}

/** Where it was asked for: the command puts it at the free spot nearest, so say when that is somewhere else. */
function notWhereAsked(build: RoomBuild, piece: RoomPiece): SpecProblem | null {
  const { family, path, along } = piece, placed = inRoom(build, piece);
  return family === 'fixture' && along && placed && 'offset' in placed && Math.abs(placed.offset - along.near) > 1
    ? { path: path + '.at', message: `There is no room for the ${nounOf(piece)} there: the nearest free place is at ${Math.round((placed.offset - along.start) * 10) / 10} cm.` } : null;
}

/** It as the room has it now. */
const inRoom = ({ scene }: RoomBuild, { family, id }: RoomPiece) => (family === 'fixture' ? scene.studio?.fixtures : scene.studio?.furnishings)?.find(x => x.id === id);

/** Why a furnishing does not stand at `to` after an edit put it there: what the editor said. Null where it does. */
function notAt(build: RoomBuild, { path, id }: RoomPiece, to: FloorPlace): SpecProblem | null {
  const now = build.scene.studio?.furnishings?.find(f => f.id === id);
  return now && Math.abs(now.x - to.x) < .1 && Math.abs(now.z - to.z) < .1 ? null : { path: path + '.place', message: build.heard() ?? 'It does not fit there: a wall or another piece is in the way.' };
}
