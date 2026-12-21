import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { drawingInputOf } from '../../src/application/engine/scene-input';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import { studioContext } from '../../src/domain/catalog/studio-context';
import type { Catalog } from '../../src/domain/catalog/resolve-catalog';
import { PLATFORM_CATALOG } from '../helpers/platform-catalog';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import type { DrawingInput } from '../../src/domain/drawings/room-pieces';
import { assemblyGate } from '../../src/domain/engine/assembly-gate';
import { inspect } from '../../src/domain/engine/inspect';
import { createDrawingRelease } from '../../src/presentation/drawings/drawing-release';

/** B32: the live check (D6) of one piece, as the editor reads it: the engine's evaluation, the assembly gate and the
 * drawing release, over one scene. Each `live-check*.test.ts` installs its own catalog (one per process) and asserts all three. */
export interface LiveCheck {
  /** The evaluation's blocking findings about the piece, by id. */
  readonly blockers: readonly string[];
  /** The same findings, by title. */
  readonly titles: readonly string[];
  /** Whether the assembly gate is open for the piece. */
  readonly gate: boolean;
  /** Whether the drawing set is released for manufacture. */
  readonly ready: boolean;
  /** What the release's Manufacturing check lists as BLOCKING, by message. */
  readonly release: readonly string[];
}

/** The scene the editor holds for `input`: the release is made from a scene, the evaluation from its input. */
export function sceneOf(input: DrawingInput): EditorScene {
  return { studio: input.studio, activeWardrobe: input.pieces[0]?.id ?? 0, nextWardrobeId: Math.max(0, ...input.pieces.map(p => p.id)) + 1,
    wardrobes: input.pieces.map(p => ({ id: p.id, name: p.name ?? '', x: p.x, y: p.y, z: p.z, angle: p.angle, state: p.design as EditorScene['wardrobes'][number]['state'] })) };
}

export function liveCheck(input: DrawingInput, piece: number, catalog: Catalog = PLATFORM_CATALOG): LiveCheck {
  const known = studioContext(catalog);
  const { releaseDrawings } = createDrawingRelease({ studioCtx: known });
  const evaluation = inspect(known, input, { profiles: [] }).evaluation;
  const mine = evaluation.findings.filter(f => f.piece === piece && f.severity === 'blocking');
  const release = releaseDrawings(sceneOf(input), 'Live check', '11/12/2026');
  const blocking = release.pages.filter(page => page.title.startsWith('Manufacturing check'))
    .flatMap(page => page.table?.rows ?? []).filter(row => row[0] === 'BLOCKING').map(row => row[2]!);
  return { blockers: mine.map(f => f.id), titles: mine.map(f => f.title), gate: assemblyGate(evaluation, piece).open, ready: release.validation.ready, release: blocking };
}

/** A scene built as the editor builds it, under `catalog`: `add` adds pieces with the scene commands. */
export function sceneWith(add: (commands: ReturnType<typeof createSceneCommands>) => void, catalog: Catalog = PLATFORM_CATALOG): { scene: EditorScene; input: () => DrawingInput } {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  add(createSceneCommands(() => scene, { studioCtx: catalogPort(catalog) }));
  return { scene, input: () => drawingInputOf(scene) };
}

/** A sound piece: nothing blocks it in the evaluation, the gate or the release. */
export const passes = (check: LiveCheck) => ({ blockers: check.blockers, gate: check.gate, ready: check.ready, release: check.release });
export const PASSES = { blockers: [], gate: true, ready: true, release: [] };
