import type { createSceneCommands } from '../commands/scene-commands';
import type { EditorScene } from '../projects/editor-scene';
import type { SpecProblem, SpecRoom, SpecRoomPiece, SpecStep } from '../../domain/spec/design-spec';
import { wallFace } from '../../domain/studio/studio';
import { removeWall, splitWall } from '../../domain/studio/studio-edit';
import { paintWalls } from '../../domain/studio/studio-paint';
import { FINISHES, FIXTURES, fixtureKind } from '../../domain/studio/fixtures/fixture-kinds';
import { FURNISHINGS, FURNISHING_FINISHES, furnishingKind } from '../../domain/studio/furnishings/furnishing-kinds';
import type { StudioContext } from '../../domain/catalog/studio-context';

/**
 * The parts of a spec's room that a person adds and changes in Studio, built by the editor's own room commands: walls
 * split or taken out (`room.steps`), wall paint, fixtures on the walls and furnishings on the floor. Each is refused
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
}

const wallId = (n: number) => 'w' + n;
const numbers = (scene: EditorScene) => (scene.studio?.walls ?? []).map(w => w.id.replace(/^w/, '')).join(', ');

/** The wall a spec names, or a problem at `path` naming the walls there are. */
function wallOf({ scene, problems }: RoomBuild, n: number | undefined, path: string): string | undefined {
  if (n === undefined) return undefined;
  if (scene.studio?.walls.some(w => w.id === wallId(n))) return wallId(n);
  problems.push({ path, message: scene.studio ? `The room has no wall ${n}; its walls are ${numbers(scene)}.` : 'This needs a room: add one under "room".' });
  return undefined;
}

/** What a person does to a room's walls, one action each: the step, its fields and the room edit it runs. */
export const ROOM_STEPS: readonly { readonly key: string; readonly does: string; readonly fields: readonly string[]; readonly tools: readonly string[];
  run(build: RoomBuild, room: NonNullable<EditorScene['studio']>, wall: string, step: SpecStep): NonNullable<EditorScene['studio']> | null }[] = [
  { key: 'split-wall', does: 'Splits a wall in two at a point along it (`at` cm from its left end inside; its middle when left out), so each part is its own wall, numbered after the others.',
    fields: ['wall', 'at'], tools: ['wall:split'], run: (build, room, wall, step) => {
      // Along a wall is measured inside the room, as everywhere in a spec; the wall itself is split along its own line.
      const face = wallFace(room, room.walls.find(w => w.id === wall)!);
      return splitWall(build.studioCtx, room, wall, typeof step.at === 'number' && face ? face.start + step.at : undefined);
    } },
  { key: 'remove-wall', does: 'Takes a wall out, with its doors and windows.',
    fields: ['wall'], tools: ['wall:remove'], run: (build, room, wall, _step) => removeWall(build.studioCtx, room, wall) },
];

/** The room's own steps, before anything stands in it. Stops at the first that fails. */
export function buildRoomSteps(build: RoomBuild, steps: readonly SpecStep[] | undefined): void {
  for (const [k, step] of (steps ?? []).entries()) {
    const path = `room.steps[${k}]`, def = ROOM_STEPS.find(s => s.key === step.do);
    if (!def) return void build.problems.push({ path: path + '.do', message: `There is no room step "${String(step.do)}". The room's steps are: ${ROOM_STEPS.map(s => s.key).join(', ')}.` });
    const extra = Object.keys(step).find(key => key !== 'do' && !def.fields.includes(key));
    if (extra) return void build.problems.push({ path: `${path}.${extra}`, message: `"${def.key}" takes ${def.fields.map(f => `"${f}"`).join(', ')}.` });
    const before = build.problems.length, wall = wallOf(build, typeof step.wall === 'number' ? step.wall : -1, path + '.wall');
    if (build.problems.length > before || !wall) return;
    build.listen();
    if (!build.commands.editStudio(room => def.run(build, room, wall, step))) {
      return void build.problems.push({ path, message: build.heard() ?? (def.key === 'split-wall' ? 'The wall cannot be split there: each part must keep its least length.' : 'That wall cannot be taken out.') });
    }
  }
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
    if (existing && (p.wall !== undefined || p.at !== undefined || (p.kind !== undefined && p.kind !== existing.kind))) {
      return problems.push({ path, message: 'One already in the room keeps its kind and its place: give its "type", "setup", sizes, "turn", "finish", or "remove".' });
    }
    if (existing && p.remove) return void (family === 'fixture' ? commands.removeStudioFixture(existing.id) : commands.removeStudioFurnishing(existing.id));
    if (!existing && family === 'fixture' && p.wall === undefined) return problems.push({ path: path + '.wall', message: `A ${kind.name.toLowerCase()} is fitted to a wall: give "wall".` });
    const before = problems.length, wall = wallOf(build, p.wall, path + '.wall');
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
