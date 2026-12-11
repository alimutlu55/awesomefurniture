import type { EditorScene } from '../../src/application/projects/editor-scene';
import type { DrawingInput } from '../../src/domain/drawings/room-pieces';
import { assemblyGate } from '../../src/domain/engine/assembly-gate';
import { inspect } from '../../src/domain/engine/inspect';
import { releaseDrawings } from '../../src/presentation/drawings/drawing-release';

/** B32: the live check (D6) of one piece, as the editor reads it: the engine's evaluation, the assembly gate and the
 * drawing release, over one scene. Each `live-check*.test.ts` installs its own catalog (one per process) and asserts all three. */
export interface LiveCheck {
  /** The evaluation's blocking findings about the piece, by id. */
  readonly blockers: readonly string[];
  /** Whether the assembly gate is open for the piece. */
  readonly gate: boolean;
  /** Whether the drawing set is released for manufacture. */
  readonly ready: boolean;
  /** The release's critical findings, by message (BLOCKING on its check sheet). */
  readonly release: readonly string[];
  /** The evaluation's blocking findings about the piece, by title. */
  readonly titles: readonly string[];
}

export function sceneOf(input: DrawingInput): EditorScene {
  return { studio: input.studio, activeWardrobe: input.pieces[0]?.id ?? 0, nextWardrobeId: Math.max(0, ...input.pieces.map(p => p.id)) + 1,
    wardrobes: input.pieces.map(p => ({ id: p.id, name: p.name ?? '', x: p.x, y: p.y, z: p.z, angle: p.angle, state: p.design })) } as EditorScene;
}

export function liveCheck(input: DrawingInput, piece: number): LiveCheck {
  const evaluation = inspect(input, { profiles: [] }).evaluation;
  const mine = evaluation.findings.filter(f => f.piece === piece && f.severity === 'blocking');
  const release = releaseDrawings(sceneOf(input), 'Live check', '11/12/2026').validation;
  return {
    blockers: mine.map(f => f.id), titles: mine.map(f => f.title), gate: assemblyGate(evaluation, piece).open,
    ready: release.ready, release: release.findings.filter(f => f.severity === 'critical').map(f => f.message),
  };
}

/** One piece `W1` at the origin. */
export const onePiece = (design: DrawingInput['pieces'][number]['design']): DrawingInput =>
  ({ pieces: [{ id: 1, name: 'W1', x: 0, y: 0, z: 0, angle: 0, design }] });
