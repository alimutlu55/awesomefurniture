import type { SpecProblem } from '../../domain/spec/design-spec';
import type { CollectionKey } from '../../domain/catalog/collections-section';
import { offeredItem } from '../../domain/catalog/offered-item';
import { offeredIds, type DesignFronts, type SlidingFronts } from '../../domain/wardrobe/front-styles';
import { SLIDING_START_CARRIAGE, slidingSystem } from '../../domain/wardrobe/sliding-doors';
import type { SpecOffer } from './build-from-spec';

/**
 * How a spec's piece is closed: its doors, its handles and its fronts' settings, each kept to what the business offers
 * (B68, B69) and refused at its path in the spec where the editor's own commands would refuse it.
 */

/** One item id a spec sets, at its path below the wardrobe's; `keep` narrows the "use …" list (hinges by role). */
interface SpecItem { readonly at: string; readonly collection: CollectionKey; readonly id: string; readonly keep?: ((item: never) => boolean) | undefined }

/** The item ids a spec's fronts set: their style, overlay and hinges, each leaf's style, decor, hinge and handle, and the
 * sliding leaves' build and gear (the system its carriage and track count name, over where sliding starts) and decors. */
export function frontItems(fronts: DesignFronts, start: SlidingFronts | undefined): SpecItem[] {
  const items: SpecItem[] = [];
  if (fronts.style !== undefined) items.push({ at: '.fronts.style', collection: 'front-styles', id: fronts.style });
  if (fronts.overlay !== undefined) items.push({ at: '.fronts.overlay', collection: 'front-overlays', id: fronts.overlay });
  for (const [role, id] of Object.entries(fronts.hinges ?? {})) {
    if (id !== undefined) items.push({ at: `.fronts.hinges.${role}`, collection: 'hinges', id, keep: ((h: { role: string }) => h.role === role) as never });
  }
  for (const [key, leaf] of Object.entries(fronts.leaves ?? {})) {
    const at = `.fronts.leaves.${key}`;
    if (leaf.style !== undefined) items.push({ at: at + '.style', collection: 'front-styles', id: leaf.style });
    if (leaf.decor !== undefined) items.push({ at: at + '.decor', collection: 'materials', id: leaf.decor });
    if (leaf.hingeKind !== undefined) items.push({ at: at + '.hingeKind', collection: 'hinges', id: leaf.hingeKind });
    if (leaf.handle?.kind !== undefined) items.push({ at: at + '.handle.kind', collection: 'handles', id: leaf.handle.kind });
    if (leaf.handle?.finish !== undefined) items.push({ at: at + '.handle.finish', collection: 'handle-finishes', id: leaf.handle.finish });
  }
  const sliding = fronts.sliding;
  if (sliding?.build !== undefined) items.push({ at: '.fronts.sliding.build', collection: 'sliding-leaf-builds', id: sliding.build });
  if (sliding?.carriage !== undefined || sliding?.tracks !== undefined) {
    const system = slidingSystem(sliding.carriage ?? start?.carriage ?? SLIDING_START_CARRIAGE, sliding.tracks === 3 ? 3 : 2);
    items.push({ at: '.fronts.sliding.carriage', collection: 'sliding-systems', id: system.key });
  }
  for (const [leaf, id] of Object.entries(fronts.sliding?.decors ?? {})) items.push({ at: `.fronts.sliding.decors.${leaf}`, collection: 'materials', id });
  for (const [leaf, split] of Object.entries(fronts.sliding?.panels ?? {})) {
    split.decors?.forEach((id, panel) => { if (id) items.push({ at: `.fronts.sliding.panels.${leaf}.decors.${panel}`, collection: 'materials', id }); });
  }
  return items;
}

/** A known item the business does not offer, as a spec problem naming what it offers (offeredItem); else undefined. */
export function notOffered(offer: Pick<SpecOffer, 'studioCtx'>, path: string, collection: CollectionKey, id: string, keep?: (item: never) => boolean): SpecProblem | undefined {
  const { studioCtx } = offer;
  const found = offeredItem(studioCtx, collection, id);
  if (found.ok === true) return undefined;
  const use = offeredIds(studioCtx, collection, keep as never);
  return { path, message: found.message.replace(/\.$/, use ? `: use ${use}.` : '.') };
}
