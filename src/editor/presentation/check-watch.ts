import type { EngineService } from '../../checks/application/engine-service';
import type { Changes } from '../../editing/application/changes';
import type { EditorScene } from '../../editing/application/projects/editor-scene';
import type { createEditorLifetime } from '../../kit/presentation/viewport/editor-lifetime.js';

/** How long a design stays the same before it is checked again (ms), so nothing waits for the check in the middle of an edit. */
const SETTLE_MS = 500;

export interface CheckWatchPorts {
  readonly engine: Pick<EngineService, 'current' | 'refresh'>;
  scene(): EditorScene;
  readonly changes: Pick<Changes, 'listen'>;
  readonly lifetime: Pick<ReturnType<typeof createEditorLifetime>, 'timeout' | 'cancelTimeout' | 'cleanup'>;
  /** Whether the business offers the design check: without it nothing is said to be wrong. */
  readonly checks: boolean;
}
export type CheckWatch = ReturnType<typeof createCheckWatch>;

/** The design check as the editor shows it all the time: it looks again a moment after each change, and says what must be put
 * right before the furniture can be built, on which pieces, and how many parts a piece has. */
export function createCheckWatch({ engine, scene, changes, lifetime, checks }: CheckWatchPorts) {
  const heard = new Set<() => void>();
  let timer: ReturnType<typeof lifetime.timeout> = 0;
  function look() {
    timer = 0;
    engine.refresh(scene());
    for (const hear of heard) hear();
  }
  function soon() {
    if (timer) lifetime.cancelTimeout(timer);
    timer = lifetime.timeout(look, SETTLE_MS);
  }
  lifetime.cleanup(changes.listen(soon));
  soon();
  const evaluation = () => checks && scene().wardrobes.length ? engine.current()?.evaluation : undefined;
  return {
    /** How many things must be put right; undefined: it has not looked yet, or there is nothing to look at. */
    toFix: (): number | undefined => evaluation()?.counts.blocking,
    /** The pieces they are about. */
    faulty: (): number[] => [...new Set((evaluation()?.findings ?? []).flatMap(({ severity, piece, pieces }) => severity !== 'blocking' ? [] : pieces ?? (piece === undefined ? [] : [piece])))],
    /** How many boards a piece is made of. */
    parts: (id: number): number | undefined => engine.current()?.model.pieces.find(({ piece }) => piece.id === id)?.make.boards.length,
    /** Hears of every look. Answers how to stop. */
    listen(hear: () => void) { heard.add(hear); return () => { heard.delete(hear); }; },
  };
}
