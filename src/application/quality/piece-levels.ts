import type { StudioContext } from '../../domain/catalog/studio-context';
import { requireStudioCtx } from '../../domain/catalog/studio-context';
import { isDefaultConstruction, constructionOf } from '../../domain/make/make-construction';
import { hasCarcass } from '../../domain/make/board-values';
import { type OfferedLevel, offeredLevels } from '../../domain/quality/offered-levels';
import type { QualityLevel } from '../../domain/quality/quality-levels';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { createLevelParts, type LevelPartKey } from './level-parts';

/** Something a level asks for that a piece could not take. */
export interface KeptPart { readonly part: LevelPartKey; readonly why: string }
/** A piece taken to a level: the piece, which parts of it changed, and what it could not take. */
export interface LevelTaken { readonly design: EditorDesign; readonly changed: readonly LevelPartKey[]; readonly kept: readonly KeptPart[] }
/** Which level pieces are at: the one they all have, or none and the one they are nearest. */
export interface LevelRead { readonly at?: OfferedLevel | undefined; readonly near?: OfferedLevel | undefined }

/**
 * The quality levels of a piece, worked out from the piece: what a level makes of it, and which level it is at. A piece is at
 * a level when taking it would change nothing, so a level is never saved and a single choice made elsewhere is seen at once.
 */
export function createPieceLevels({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createPieceLevels');
  const parts = createLevelParts({ studioCtx });

  let shown: readonly OfferedLevel[] | undefined;
  /** The levels a person chooses among, in the business's order. */
  const offered = () => shown ??= offeredLevels(studioCtx);

  /** The piece at `level`: every part it can take, put on one after the other, but those `without`. */
  function take(design: EditorDesign, level: QualityLevel, without: readonly LevelPartKey[] = []): LevelTaken {
    let next = design;
    const changed: LevelPartKey[] = [], kept: KeptPart[] = [];
    for (const part of parts) {
      if (without.includes(part.key) || !part.concerns(next)) continue;
      const put = part.put(next, level);
      if (put.design !== next) changed.push(part.key);
      if (put.kept !== undefined) kept.push({ part: part.key, why: put.kept });
      next = put.design;
    }
    // A piece built the way the app builds one saves nothing of it.
    if (next !== design && next.construction && isDefaultConstruction(constructionOf(next))) { const { construction: _usual, ...rest } = next; next = rest as EditorDesign; }
    return { design: next, changed, kept };
  }

  /** The level pieces are at together: the first that every one of them has. */
  const shared = (designs: readonly EditorDesign[]): OfferedLevel | undefined =>
    designs.length ? offered().find(({ level }) => designs.every(design => take(design, level).design === design)) : undefined;

  /** That level, or where the pieces are a mix the one they differ least from. */
  function read(designs: readonly EditorDesign[]): LevelRead {
    const at = shared(designs);
    if (at) return { at };
    // How many of the five answers of each piece are another than the level's, each asked alone: boxes that would come with a runner count too.
    const other = (design: EditorDesign, level: QualityLevel) => parts.filter(part => part.concerns(design) && part.put(design, level).design !== design).length;
    const steps = offered().map(level => ({ level, others: designs.reduce((sum, design) => sum + other(design, level.level), 0) }));
    return { near: steps.sort((a, b) => a.others - b.others)[0]?.level };
  }

  /** A new piece of a kitchen at the level the kitchen's cabinets are at; as it is where they are at none together. */
  function joining<D extends EditorDesign>(design: D, kitchen: readonly EditorDesign[]): D {
    const level = shared(kitchen.filter(hasCarcass));
    return level ? take(design, level.level).design as D : design;
  }
  return { offered, take, read, joining };
}
