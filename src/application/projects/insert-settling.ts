import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import { derivingOnce } from '../../domain/drawings/derive-once';
import { lostInserts, type LostInsert } from '../../domain/make/insert-fit';
import { insertIn } from '../../domain/wardrobe/drawer-inserts';
import type { EditorCabinet, EditorScene } from './editor-scene';
import { designKey } from './misfit';

/** An insert an edit left no room for in its drawer. */
export interface LostDrawerInsert extends LostInsert { readonly piece: EditorCabinet }

/** What is said of it. */
export const insertLost = ({ name, reason }: LostDrawerInsert): string => `Drawer insert taken out. ${name}: ${reason}.`;

/**
 * Every edit passes here (editor/reporting-history.ts, spec/build-from-spec.ts): a drawer's insert the edit left no room for
 * (the piece made narrower, the drawer lower, another runner under it) is taken out and said, never kept as one nobody
 * makes. Only a piece the edit added or changed is looked at: a design saved before opens as it was.
 */
export function createInsertSettling({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createInsertSettling');

  /** Takes those inserts out of `after`, and gives each with why. */
  function settleInserts(before: EditorScene | null, after: EditorScene): LostDrawerInsert[] {
    const holding = after.wardrobes.filter(piece => piece.state.secs.some(items => items.some(insertIn)));
    if (!holding.length) return [];
    const old = new Map(before?.wardrobes.map(piece => [piece.id, piece]) ?? []);
    return holding.filter(piece => { const was = old.get(piece.id); return !was || designKey(was) !== designKey(piece); }).flatMap(piece => {
      const lost = derivingOnce(() => lostInserts(studioCtx, piece.state));
      for (const { bay, item } of lost) delete piece.state.secs[bay]![item]!.insert;
      return lost.map(one => ({ piece, ...one }));
    });
  }
  return { settleInserts };
}
