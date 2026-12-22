import { derivingOnce } from '../../domain/drawings/derive-once';
import { settledCableHoles } from '../../domain/make/cable-hole-check';
import type { CableHole } from '../../domain/wardrobe/cable-hole';
import { setCableHoles } from '../../domain/wardrobe/cable-hole';
import type { EditorCabinet, EditorScene } from './editor-scene';
import { designKey } from './misfit';
import type { StudioContext } from '../../domain/catalog/studio-context';
import { requireStudioCtx } from '../../domain/catalog/studio-context';

/** A cable hole an edit left no room for, and why. */
export interface LostCableHole { readonly piece: EditorCabinet; readonly hole: CableHole; readonly reason: string }

/** What is said of it. */
export const cableHoleLost = ({ hole, reason }: LostCableHole): string => `The cable hole in section ${hole.bay + 1}'s ${hole.in} is taken out: ${reason}.`;

/**
 * Every edit passes here (editor/reporting-history.ts, spec/build-from-spec.ts): a cable hole the edit left no room for (a
 * drawer put behind it, a section made too narrow, a top cut to a slope) is taken out and said, never kept in the design as
 * a hole nobody makes. Only a piece the edit added or changed is looked at: a design saved before opens as it was.
 */
export function createCableSettling({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createCableSettling');

  /** Takes those holes out of `after`, and gives each with why. */
  function settleCableHoles(before: EditorScene | null, after: EditorScene): LostCableHole[] {
    const holed = after.wardrobes.filter(piece => piece.state.cableHoles?.length);
    if (!holed.length) return [];
    const old = new Map(before?.wardrobes.map(piece => [piece.id, piece]) ?? []);
    return holed.filter(piece => { const was = old.get(piece.id); return !was || designKey(was) !== designKey(piece); }).flatMap(piece => {
      const { kept, lost } = derivingOnce(() => settledCableHoles(studioCtx, piece.state));
      if (lost.length) setCableHoles(piece.state, kept);
      return lost.map(one => ({ piece, ...one }));
    });
  }
  return { settleCableHoles };
}
