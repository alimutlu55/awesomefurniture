import type { createSceneCommands } from '../commands/scene-commands';
import type { EditorCabinet, EditorScene } from '../projects/editor-scene';
import type { SpecProblem, SpecRoom, SpecRoomPiece } from '../../domain/spec/design-spec';
import { wallFace } from '../../domain/studio/studio';
import { paintWalls } from '../../domain/studio/studio-paint';
import { setSkirting } from '../../domain/studio/skirting';
import { moveFixture } from '../../domain/studio/fixtures/fixture-edit';
import { moveFurnishing, setFurnishingSize } from '../../domain/studio/furnishings/furnishing-edit';
import { FINISHES, FIXTURES, fixtureKind } from '../../domain/studio/fixtures/fixture-kinds';
import { FURNISHINGS, FURNISHING_FINISHES, furnishingKind } from '../../domain/studio/furnishings/furnishing-kinds';
import type { StudioContext } from '../../domain/catalog/studio-context';
import type { PieceContext } from './spec-step-types';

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
/** A piece in the room being built, for its steps (spec-step-types.ts). */
export const inBuild = ({ scene, commands, heard, listen, notes }: RoomBuild, cabinet: EditorCabinet): PieceContext =>
  ({ scene, cabinet, commands, heard, listen, tell: said => { notes.push({ piece: cabinet, said }); } });

const wallId = (n: number) => 'w' + n;
const numbers = (scene: EditorScene) => (scene.studio?.walls ?? []).map(w => w.id.replace(/^w/, '')).join(', ');

/** The wall a spec names, or a problem at `path` naming the walls there are. */
function wallOf({ scene, problems }: RoomBuild, n: number | undefined, path: string): string | undefined {
  if (n === undefined) return undefined;
  if (scene.studio?.walls.some(w => w.id === wallId(n))) return wallId(n);
  problems.push({ path, message: scene.studio ? `The room has no wall ${n}; its walls are ${numbers(scene)}.` : 'This needs a room: add one under "room".' });
  return undefined;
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

type Family = 'fixture' | 'furnishing';
const KINDS = {
  fixture: { list: FIXTURES, of: fixtureKind, at: 'room.fixtures', finishes: FINISHES },
  furnishing: { list: FURNISHINGS, of: furnishingKind, at: 'room.furnishings', finishes: FURNISHING_FINISHES },
} as const;

/** Fixtures (on a wall) or furnishings (on the floor), each added by the editor's command, or one already there named by
 * `change`, then fitted, sized, turned and finished by the same edits its toolbar makes, or taken out. */
export function buildRoomPieces(build: RoomBuild, family: Family, pieces: readonly SpecRoomPiece[] | undefined): void {
  const { commands, scene, problems } = build, registry = KINDS[family];
  // The ones already there keep the numbers the report gave them, whatever this spec takes out before.
  const there = [...((family === 'fixture' ? scene.studio?.fixtures : scene.studio?.furnishings) ?? [])];
  pieces?.forEach((p, k) => {
    const path = `${registry.at}[${k}]`, room = scene.studio, existing = p.change === undefined ? undefined : there[p.change - 1];
    if (p.change !== undefined && !existing) {
      return problems.push({ path: path + '.change', message: there.length ? `The room has no ${family} ${p.change}; it has 1 to ${there.length}, as the report lists them.` : `The room has no ${family} to change.` });
    }
    const name = existing?.kind ?? p.kind, kind = name === undefined ? undefined : registry.of(name);
    if (!kind || !name) return problems.push({ path: path + '.kind', message: `There is no ${family} "${p.kind}": use ${registry.list.map(x => `"${x.key}" (${x.name})`).join(', ')}.` });
    if (!room) return problems.push({ path, message: `A ${kind.name.toLowerCase()} needs a room: add one under "room".` });
    if (existing && p.kind !== undefined && p.kind !== existing.kind) return problems.push({ path: path + '.kind', message: 'One already in the room keeps its kind: take it out and add the other.' });
    // One already there moves as a person moves it: a fixture along its own wall, a furnishing anywhere on the floor.
    if (existing && family === 'fixture' && p.wall !== undefined && wallId(p.wall) !== (existing as { wall?: string }).wall) {
      return problems.push({ path: path + '.wall', message: 'A fixture moves along its own wall ("at"): to put it on another wall, take it out and add one there.' });
    }
    if (existing && family === 'furnishing' && (p.wall !== undefined || p.at !== undefined)) {
      return problems.push({ path: path + (p.wall !== undefined ? '.wall' : '.at'), message: 'A furnishing already in the room is moved with "place": its middle on the floor (x, z) and its turn.' });
    }
    if (p.place && family === 'fixture') return problems.push({ path: path + '.place', message: 'A fixture is fitted to a wall: give "wall" and "at".' });
    if (p.place && (p.wall !== undefined || p.at !== undefined)) return problems.push({ path: path + '.place', message: 'A furnishing goes by a wall or at a place: give one.' });
    if (existing && p.remove) return void (family === 'fixture' ? commands.removeStudioFixture(existing.id) : commands.removeStudioFurnishing(existing.id));
    if (!existing && family === 'fixture' && p.wall === undefined) return problems.push({ path: path + '.wall', message: `A ${kind.name.toLowerCase()} is fitted to a wall: give "wall".` });
    const before = problems.length, wall = existing && family === 'fixture' ? (existing as { wall: string }).wall : wallOf(build, p.wall, path + '.wall');
    if (problems.length > before) return;
    const types = kind.types.map(t => t.id);
    if (p.type !== undefined && !types.includes(p.type)) return problems.push({ path: path + '.type', message: `A ${kind.name.toLowerCase()} comes as ${types.map(t => `"${t}"`).join(', ')}.` });
    const face = wall ? wallFace(room, room.walls.find(w => w.id === wall)!) : null, near = face && p.at !== undefined ? face.start + p.at : undefined;
    build.listen();
    const id = existing?.id ?? (family === 'fixture' ? commands.addStudioFixture(name, wall, near) : commands.addStudioFurnishing(name, wall, near));
    if (!id) return problems.push({ path, message: build.heard() ?? `There is no room for the ${kind.name.toLowerCase()}.` });
    const key = { family, id } as const;
    const edit = (at: string, done: boolean, fallback: string) => { if (!done) problems.push({ path: path + at, message: build.heard() ?? fallback }); return done; };
    build.listen();
    if (p.type !== undefined) commands.commitPiece(key, { action: 'type', id: p.type });
    if (p.setup !== undefined) {
      const setups = 'setups' in kind ? (kind.setups ?? []).map(s => s.id) : [];
      if (family !== 'fixture' || !setups.includes(p.setup)) {
        const noun = kind.name.toLowerCase();
        return problems.push({ path: path + '.setup', message: setups.length ? `A ${noun} is fitted as ${setups.map(s => `"${s}"`).join(', ')}.` : `A ${noun} has no setups: choose its "type".` });
      }
      commands.setFixtureSetup(id, p.setup);
    }
    // One that is given a place goes there at the size it is given, in one edit: where it was first set down has no say in either.
    const to = p.place && { x: p.place.x, z: p.place.z, angle: p.place.turn ?? scene.studio?.furnishings?.find(f => f.id === id)?.angle ?? 0 };
    if (to && !existing) {
      const size = Object.fromEntries((['width', 'depth', 'height'] as const).filter(axis => p[axis] !== undefined).map(axis => [axis, p[axis]]));
      commands.editFurnishing(id, studio => { const sized = Object.keys(size).length ? setFurnishingSize(build.studioCtx, studio, id, size) : studio; return sized && moveFurnishing(sized, id, to); });
      const now = scene.studio?.furnishings?.find(f => f.id === id);
      if (!edit('.place', !!now && Math.abs(now.x - to.x) < .1 && Math.abs(now.z - to.z) < .1, 'It does not fit there: a wall or another piece is in the way.')) return;
    }
    const list = () => (family === 'fixture' ? scene.studio?.fixtures : scene.studio?.furnishings)?.find(x => x.id === id);
    for (const axis of ['width', 'depth', 'height'] as const) {
      const value = p[axis];
      if (value === undefined || list()?.[axis] === value) continue;
      build.listen();
      commands.commitPiece(key, { action: 'size', axis, value });
      if (!edit('.' + axis, list()?.[axis] === value, `A ${kind.name.toLowerCase()} cannot be ${value} cm in ${axis} there.`)) return;
    }
    if (p.turn !== undefined) {
      if (family !== 'furnishing') return problems.push({ path: path + '.turn', message: 'A fixture stays square to its wall: only a furnishing is turned.' });
      build.listen();
      commands.turnStudioFurnishing(id, p.turn);
    }
    // Moved: a fixture already there along its wall, a furnishing to its place on the floor.
    if (existing && family === 'fixture' && near !== undefined) {
      build.listen();
      commands.editFixture(id, studio => moveFixture(studio, id, near));
      const now = scene.studio?.fixtures?.find(f => f.id === id);
      if (!edit('.at', !!now && Math.abs(now.offset - near) < .1, 'It does not fit there on its wall.')) return;
    }
    if (to) {
      build.listen();
      commands.editFurnishing(id, studio => moveFurnishing(studio, id, to));
      const now = scene.studio?.furnishings?.find(f => f.id === id);
      if (!edit('.place', !!now && Math.abs(now.x - to.x) < .1 && Math.abs(now.z - to.z) < .1, 'It does not fit there: a wall or another piece is in the way.')) return;
    }
    for (const [group, choice] of Object.entries(p.finish ?? {})) {
      const groups = kind.finishes as readonly string[];
      if (!groups.includes(group)) return problems.push({ path: `${path}.finish.${group}`, message: `A ${kind.name.toLowerCase()}'s finishes are ${groups.map(g => `"${g}"`).join(', ') || 'none'}.` });
      // The finishes of that group, from the registry the editor's swatches are drawn from.
      const offered = (registry.finishes as Readonly<Record<string, readonly { id: string }[]>>)[group]!.map(f => f.id);
      if (!offered.includes(choice)) return problems.push({ path: `${path}.finish.${group}`, message: `There is no ${group} finish "${choice}": use ${offered.map(f => `"${f}"`).join(', ')}.` });
      commands.commitPiece(key, { action: 'finish', group, id: choice });
    }
    // Where it was asked for: the command puts it at the free spot nearest, so say when that is somewhere else.
    const placed = list();
    if (family === 'fixture' && near !== undefined && placed && 'offset' in placed && Math.abs(placed.offset - near) > 1) {
      problems.push({ path: path + '.at', message: `There is no room for the ${kind.name.toLowerCase()} there: the nearest free place is at ${Math.round((placed.offset - face!.start) * 10) / 10} cm.` });
    }
  });
}
