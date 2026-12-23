import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { hardware } from '../../../catalogue/domain/hardware/hardware-registry';
import { isTallCargo } from '../../../furniture/domain/kitchen/cargo-sizes';
import type { EditorDesign, EditorItem } from '../../../design/domain/wardrobe/editor-design';
import { piecesContents } from '../../../furniture/domain/strength/contents';
import { ratedKg } from './structure';

/**
 * Whether a pull-out put in `bay` carries what it would keep there: the load check's own estimate (contents.ts) against the
 * rating of the set the piece uses, before anything is built. A frame at larder height has no rated set: yes.
 */
export function pulloutCarries(studioCtx: StudioContext, design: EditorDesign, bay: number, item: EditorItem): boolean {
  if (isTallCargo(item.h)) return true;
  const at = design.secs[bay]?.length ?? 0, trial = { ...design, secs: design.secs.map((bayItems, i) => i === bay ? [...bayItems, item] : bayItems) };
  const kept = piecesContents(studioCtx, trial, []).find(c => c.bay === bay && c.item === at);
  if (!kept || kept.carried.kind !== 'pullout' || !kept.carried.hardware) return true;
  const rated = ratedKg(studioCtx, design, hardware(kept.carried.hardware));
  return rated === undefined || kept.kg <= rated;
}
