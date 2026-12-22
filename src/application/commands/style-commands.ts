import type { EditorCabinet, EditorScene } from '../projects/editor-scene';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import type { PieceStyle } from '../../domain/furniture/piece-styles';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { createStyleChanges, type StyleNote } from './style-changes';

interface StyleOptions {
  checkpoint(): void;
  discardCheckpoint(): void;
  report(message: string): void;
  /** Whether the piece runs into something where it stands. */
  collides(cabinet: EditorCabinet): boolean;
}
/** The style some pieces are in together, and what of it they took otherwise or not at all; no style: null. */
export interface StyleMark { readonly style: string | null; readonly notes: readonly StyleNote[] }

/**
 * A finished style on one piece or several, as one undo step (style-changes.ts). Each piece takes what it can, one after
 * another, so each knows where the one before it now ends; a kitchen unit among them stays as it is.
 */
export function createStyleCommands(studioCtx: StudioContext, getScene: () => EditorScene, { checkpoint, discardCheckpoint, report, collides }: StyleOptions) {
  requireStudioCtx(studioCtx, 'createStyleCommands');
  const { stylesFor, withStyle, styleOf } = createStyleChanges({ studioCtx });
  const where = (cabinet: EditorCabinet) => ({ y: cabinet.y || 0, fits: (design: EditorDesign) => !collides({ ...cabinet, state: { ...cabinet.state, ...design } }) });
  const takers = (ids: readonly number[]) => getScene().wardrobes.filter(piece => ids.includes(piece.id) && stylesFor(piece.state).length > 0);
  /** What each piece was last found to be in, by everything that was asked: asked again on every change of the panel. */
  const found = new Map<number, { readonly key: string; readonly mark: StyleMark }>();
  function markOf(piece: EditorCabinet): StyleMark {
    const { wardrobes, studio } = getScene();
    const key = JSON.stringify([piece.id, wardrobes.map(({ state: { sel: _sel, item: _item, divider: _divider, space: _space, open: _open, ...state }, ...at }) => [at, state]), studio]), known = found.get(piece.id);
    if (known?.key === key) return known.mark;
    const styled = styleOf(piece.state, where(piece)), mark = { style: styled?.style.key ?? null, notes: styled?.notes ?? [] };
    found.set(piece.id, { key, mark });
    return mark;
  }
  return {
    /** Puts the pieces `ids` in the style; those it took something of, with what each could not take as it is. */
    setPieceStyle(ids: readonly number[], key: string): readonly { readonly id: number; readonly notes: readonly StyleNote[] }[] {
      const pieces = takers(ids), styled: { id: number; notes: readonly StyleNote[] }[] = [];
      if (!pieces.length || !stylesFor(pieces[0]!.state).some(style => style.key === key)) { report('This style is not offered here.'); return []; }
      const before = JSON.stringify(pieces.map(piece => piece.state));
      checkpoint();
      for (const piece of pieces) {
        const { design, notes } = withStyle(piece.state, stylesFor(piece.state).find(style => style.key === key)!, where(piece));
        for (const field of Object.keys(piece.state)) if (!(field in design)) delete (piece.state as unknown as Record<string, unknown>)[field];
        Object.assign(piece.state, design);
        styled.push({ id: piece.id, notes });
      }
      if (JSON.stringify(pieces.map(piece => piece.state)) === before) { discardCheckpoint(); return []; }
      return styled;
    },
    /** The styles the pieces `ids` may be put in: none where none of them takes one. */
    pieceStyles: (ids: readonly number[]): readonly PieceStyle[] => { const first = takers(ids)[0]; return first ? stylesFor(first.state) : []; },
    /** The style those of the pieces that take one are all in, worked out from how they are. */
    styleMark(ids: readonly number[]): StyleMark {
      const marks: StyleMark[] = [];
      for (const piece of takers(ids)) {
        const mark = markOf(piece);
        if (mark.style === null || marks.some(other => other.style !== mark.style)) return { style: null, notes: [] };
        marks.push(mark);
      }
      const notes = new Map(marks.flatMap(mark => mark.notes.map(note => [JSON.stringify(note), note] as const)));
      return { style: marks[0]?.style ?? null, notes: [...notes.values()] };
    },
  };
}
