import { madeIn } from '../../catalogue/domain/wardrobe/front-style-items';
import type { HandleFinish } from '../../design/domain/wardrobe/material-choices';
import type { DesignFronts, SlidingFronts } from '../../design/domain/wardrobe/front-settings';
import type { CollectionKey } from '../../catalogue/domain/collection-items';
import type { SpecProblem } from '../domain/design-spec';
import { offeredItem } from '../../catalogue/domain/offered-item';
import { resolveMaterials } from '../../catalogue/domain/materials/configured-materials';
import { DEFAULT_FRONT, frontsProblems, offeredIds, savedFronts } from '../../furniture/domain/wardrobe/front-styles';
import { resolveHandle } from '../../catalogue/domain/wardrobe/handles';
import { SLIDING_START_CARRIAGE, slidingStart, slidingSystem } from '../../furniture/domain/wardrobe/sliding-doors';
import { createDesignCommands } from '../../planner/application/commands/design-commands';
import type { EditorCabinet } from '../../editing/application/projects/editor-scene';
import type { SpecOffer } from './spec-offer';
import type { AskedPiece } from './spec-piece-checks';

/**
 * How a spec's piece is closed: its doors, its handles and its fronts' settings, each kept to what the business offers
 * (B68, B69) and refused at its path in the spec where the editor's own commands would refuse it.
 */

type Asked = Pick<AskedPiece, 'w' | 'path'>;
/** A piece's fronts, read before anything is put on it: what is wrong with them, and what its sliding doors start on. */
interface ReadFronts { readonly wrong: readonly string[]; readonly start: SlidingFronts | undefined }

/** Reads a piece's fronts as it is laid out. Sliding doors start on what the business offers (slidingStart), as the command
 * turns them on (B83). */
export function readFronts(offer: Pick<SpecOffer, 'studioCtx'>, cabinet: EditorCabinet, fronts: DesignFronts | undefined): ReadFronts {
  const { studioCtx } = offer, wrong = fronts ? frontsProblems(studioCtx, fronts, cabinet.state.n) : [];
  const start = fronts?.sliding && !wrong.length
    ? slidingStart(studioCtx.offered('sliding-leaf-builds').map(entry => entry.id), studioCtx.offered('sliding-systems').map(entry => entry.item)) : undefined;
  return { wrong, start };
}

/** What the business does not offer of a piece's doors and handles: sliding doors at all, then every handle, finish, style,
 * overlay, hinge or decor it knows but does not offer (B68), then the reveal. As the commands refuse them. */
export function frontsNotOffered(offer: SpecOffer, cabinet: EditorCabinet, { w, path }: Asked, { wrong, start }: ReadFronts): readonly SpecProblem[] {
  // Fronts with something wrong in them are not asked here: `dressFronts` says what it is.
  const fronts = wrong.length ? undefined : w.fronts;
  if (fronts?.sliding && !start) return [{ path: path + '.fronts.sliding', message: 'Sliding doors are not offered here.' }];
  const unoffered = [...handleItems(w.handle), ...(fronts ? frontItems(fronts, start) : [])]
    .map(({ at, collection, id, keep }) => notOffered(offer, path + at, collection, id, keep)).filter(p => p !== undefined);
  if (unoffered.length) return unoffered;
  // A reveal the business does not allow on this piece (B69), as setFrontReveal refuses it; a reveal off the platform's
  // steps is the fronts checks' own (`wrong`), as for a saved design.
  const refused = fronts?.reveal === undefined ? undefined : offer.limits.refusal(offer.studioCtx, 'frontReveal', cabinet.state, fronts.reveal);
  return refused ? [{ path: path + '.fronts.reveal', message: refused.message }] : [];
}

/** Puts a piece's doors and handles on with the editor's own commands, then its fronts' settings, or says what is wrong
 * with those. */
export function dressFronts(offer: SpecOffer, cabinet: EditorCabinet, { w, path }: Asked, { wrong, start }: ReadFronts): readonly SpecProblem[] {
  const design = createDesignCommands(offer.studioCtx, () => cabinet.state, {}, { fittings: offer.fittingLimit, items: offer.studioCtx, limits: offer.limits });
  // A drawn layout's doors follow its spaces; "glass" still glazes them.
  if (w.doors && (!w.layout || (w.doors === 'glass' && cabinet.state.doors !== 'none'))) cabinet.state.doors = w.doors;
  // A size alone keeps the handle the wardrobe has (the studio's, or the platform's bar).
  if (w.handle?.kind || w.handle?.size !== undefined) design.setHandle(w.handle.kind ?? resolveHandle(offer.studioCtx, resolveMaterials(cabinet.state)).kind.key, w.handle.size);
  if (w.handle?.finish) design.setHandleFinish(w.handle.finish as HandleFinish);
  if (!w.fronts) return [];
  if (wrong.length) return [{ path: path + '.fronts', message: wrong[0]! }];
  const given = w.fronts.sliding ? { ...w.fronts, sliding: { ...start, ...w.fronts.sliding } } : w.fronts;
  const fronts = savedFronts(offer.studioCtx, w.layout ? { ...given, leaves: drawnLeaves(offer, cabinet, given.style) } : given, cabinet.state);
  if (fronts) cabinet.state.fronts = fronts;
  return [];
}

/** The leaves a drawn layout hung, under the front style the spec gives. A profile applied after sketching belongs to the
 * surrounding wood. Save the flat style already used by Make for panes that cannot take that profile. */
function drawnLeaves(offer: Pick<SpecOffer, 'studioCtx'>, cabinet: EditorCabinet, style: string | undefined): NonNullable<DesignFronts['leaves']> {
  const { studioCtx } = offer, leaves = { ...cabinet.state.fronts?.leaves };
  if (!style || style === DEFAULT_FRONT.style) return leaves;
  const profile = studioCtx.get('front-styles', style)?.item;
  for (const [key, leaf] of Object.entries(leaves)) {
    const decor = leaf.decor && studioCtx.get('materials', leaf.decor)?.item;
    if (profile && decor && decor.category === 'glass_mirror' && !leaf.style && !madeIn(profile, decor)) leaves[key] = { ...leaf, style: DEFAULT_FRONT.style };
  }
  return leaves;
}

/** One item id a spec sets, at its path below the wardrobe's; `keep` narrows the "use …" list (hinges by role). */
interface SpecItem { readonly at: string; readonly collection: CollectionKey; readonly id: string; readonly keep?: ((item: never) => boolean) | undefined }

/** The item ids a spec's handles set. */
const handleItems = (handle: AskedPiece['w']['handle']): SpecItem[] => [
  ...(handle?.kind ? [{ at: '.handle.kind', collection: 'handles' as const, id: handle.kind }] : []),
  ...(handle?.finish ? [{ at: '.handle.finish', collection: 'handle-finishes' as const, id: handle.finish }] : []),
];

/** The item ids a spec's fronts set: their style, overlay and hinges, each leaf's style, decor, hinge and handle, and the
 * sliding leaves' build and gear (the system its carriage and track count name, over where sliding starts) and decors. */
function frontItems(fronts: DesignFronts, start: SlidingFronts | undefined): SpecItem[] {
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
function notOffered(offer: Pick<SpecOffer, 'studioCtx'>, path: string, collection: CollectionKey, id: string, keep?: (item: never) => boolean): SpecProblem | undefined {
  const { studioCtx } = offer;
  const found = offeredItem(studioCtx, collection, id);
  if (found.ok === true) return undefined;
  const use = offeredIds(studioCtx, collection, keep as never);
  return { path, message: found.message.replace(/\.$/, use ? `: use ${use}.` : '.') };
}
