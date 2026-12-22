import type { EditorCabinet } from '../projects/editor-scene';
import { takesTopLoad, topLoad, type TopLoadKey, topLoadOf, topLoadsFor, usualTopLoad } from '../../domain/engine/physics/top-loads';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';

/** One thing the piece's top may be asked to carry (engine/physics/top-loads.ts). With `lengthCm` its length follows its
 * label, in the person's unit. `blocked`: why it does not go on this top. */
export interface TopLoadOption { readonly key: TopLoadKey; readonly label: string; readonly lengthCm?: number | undefined; readonly chosen: boolean; readonly blocked?: string | undefined }

/** What may be put on a piece's top, under the studio's presets. */
export function createTopLoadChoices({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createTopLoadChoices');
  return {
    /** What Size and an agent offer to stand, or sit, on the piece's top; empty where nothing is put on it. `y`: how high the
     * piece is over the floor. */
    topLoadOffer(design: EditorDesign, y = 0): readonly TopLoadOption[] {
      const now = topLoadOf(studioCtx, design, y)?.key;
      return topLoadsFor(studioCtx, design, y).map(({ key, label, lengthCm }) => ({ key, label, lengthCm, chosen: key === now,
        ...(lengthCm !== undefined && lengthCm > design.w ? { blocked: 'It is longer than the top.' } : {}) }));
    },
  };
}

interface TopLoadOptions {
  checkpoint(): void;
  /** Why it was not set. */
  refused(reason: string): void;
  active(): EditorCabinet;
}
/** What stands, or sits, on the chosen piece's top: one undo step, saved only where it is not what the piece is for already. */
export function createTopLoadCommands(studioCtx: StudioContext, { checkpoint, refused, active }: TopLoadOptions) {
  const { topLoadOffer } = createTopLoadChoices({ studioCtx });
  return {
    setOnTop(key: TopLoadKey): boolean {
      const { state, y } = active(), offer = topLoadOffer(state, y || 0), option = offer.find(o => o.key === key);
      if (!option || option.blocked) { refused(option?.blocked ?? (offer.length || !takesTopLoad(state) ? 'That does not go on this top.' : 'This top is too high to put things on.')); return false; }
      if (option.chosen) return false;
      checkpoint();
      if (key === usualTopLoad(studioCtx, state)) delete state.onTop; else state.onTop = topLoad(key).key;
      return true;
    },
  };
}
