import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import type { QualityLevel } from '../../domain/quality/quality-levels';
import type { EditorCabinet, EditorScene, EditorState } from '../projects/editor-scene';
import { createMisfit } from '../projects/misfit';
import type { LevelPartKey } from '../quality/level-parts';
import { createPieceLevels, type LevelTaken } from '../quality/piece-levels';
import { keptSaid } from '../quality/kept-said';

interface Ports {
  readonly studioCtx: StudioContext;
  getScene(): EditorScene;
  checkpoint(): void;
  report(message: string): void;
  /** What a person has to know of a level that was taken: what some of it could not be put on. */
  announce(message: string): void;
}
interface Taken extends LevelTaken { readonly piece: EditorCabinet; readonly without: readonly LevelPartKey[] }

/** What stays, where a part of a level would stop the piece from working. */
const STAYS: Readonly<Record<LevelPartKey, string>> = {
  back: 'The back stays as it is', runners: 'The drawer runners stay as they are', boxes: 'The drawer boxes stay as they are',
  hinges: 'The hinges stay as they are', edges: 'The edges stay as they are',
};

/** A quality level put on pieces: the five choices of each in one undo step (application/quality). */
export function createQualityCommands({ studioCtx, getScene, checkpoint, report, announce }: Ports) {
  requireStudioCtx(studioCtx, 'createQualityCommands');
  const levels = createPieceLevels({ studioCtx }), { newMisfit } = createMisfit({ studioCtx });

  const withStates = (scene: EditorScene, taken: readonly Taken[]): EditorScene =>
    ({ ...scene, wardrobes: scene.wardrobes.map(c => { const at = taken.find(t => t.piece.id === c.id); return at ? { ...c, state: at.design as EditorState } : c; }) });

  const works = (one: Taken) => !newMisfit(getScene(), withStates(getScene(), [one]));
  /** The pieces with whatever would stop one from standing shut, opening or shutting left out of it, and why. */
  function fitting(level: QualityLevel, taken: readonly Taken[]): readonly Taken[] {
    const misfit = newMisfit(getScene(), withStates(getScene(), taken)), at = misfit && taken.find(t => t.piece.id === misfit.piece.id && t.changed.length);
    if (!at) return taken;
    const less = at.changed.map((part): Taken => {
      const without = [...at.without, part], but = levels.take(at.piece.state, level, without);
      return { ...but, piece: at.piece, without, kept: [...but.kept, { part, why: `${STAYS[part]}: ${misfit.what}.` }] };
    });
    const best = less.find(works) ?? less[0]!;
    return fitting(level, taken.map(t => t === at ? best : t));
  }

  return {
    /**
     * The pieces `ids` at a quality level, in one undo step: each takes what it can through the rule that makes that choice
     * alone, and what one cannot take is said in one line. Their size, what is in them, their finish and their fronts' style
     * stay. Returns how many changed.
     */
    setQuality(ids: readonly number[], id: string): number {
      const level = levels.offered().find(one => one.id === id), pieces = getScene().wardrobes.filter(c => ids.includes(c.id));
      if (!level) { report('That quality level is not offered.'); return 0; }
      const taken = fitting(level.level, pieces.map(piece => ({ piece, without: [], ...levels.take(piece.state, level.level) }))), changed = taken.filter(t => t.design !== t.piece.state);
      const kept = keptSaid(taken.map(t => t.kept.map(k => k.why)));
      if (!changed.length) { if (kept) report(kept); return 0; }
      checkpoint();
      for (const { piece: { state }, design } of changed) {
        for (const key of Object.keys(state) as (keyof EditorState)[]) if (!(key in design)) delete state[key];
        Object.assign(state, design);
      }
      if (kept) announce(kept);
      return changed.length;
    },
  };
}
