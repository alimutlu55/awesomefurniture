import type { EditorCabinet, EditorScene } from '../projects/editor-scene';
import { pieceUser, type PieceUser, settledUser, userText } from '../../domain/ergonomics/piece-users';
import { standsInRuns } from '../../domain/furniture/furniture';
import { applyMaxReach } from '../../domain/wardrobe/max-reach';

interface Ports { checkpoint(): void; report(message: string): void }

/** Whether a piece can have a user of its own: a kitchen is one thing for the whole home. */
export const takesUser = (piece: Pick<EditorCabinet, 'state'>): boolean => !standsInRuns(piece.state);
/** Why a kitchen has none. */
export const KITCHEN_USER = 'A kitchen is made for the whole home: set your height in the menu.';
const same = (a: PieceUser | undefined, b: PieceUser | undefined) => (a && userText(a)) === (b && userText(b));

/** Who uses a piece (ergonomics/piece-users.ts). Its reach follows at once (max-reach.ts); its size and what is in it stay
 * as they are, and what suits its user better is offered (editor/height-offer.ts, the comfort check). */
export function createPieceUserCommands(getScene: () => EditorScene, { checkpoint, report }: Ports) {
  return {
    /** Who uses each of `ids`, or the chosen piece: null, the person the home is for. One undo step; false, with the reason
     * said, where none of them can have one, and where nothing changes. */
    setPieceUser(user: PieceUser | null, ids: readonly number[] = [getScene().activeWardrobe]): boolean {
      const scene = getScene(), next = user ? settledUser(user) : undefined;
      const picked = scene.wardrobes.filter(piece => ids.includes(piece.id)), taking = picked.filter(takesUser);
      if (picked.length && !taking.length) { report(KITCHEN_USER); return false; }
      const changing = taking.filter(piece => !same(pieceUser(piece.state), next));
      if (!changing.length) return false;
      checkpoint();
      for (const { state } of changing) {
        delete state.usedBy;
        state.profile = { ...state.profile, accessible: false };
        if (next) state.usedBy = next;
        applyMaxReach(state, scene.maxReach);
      }
      return true;
    },
  };
}
