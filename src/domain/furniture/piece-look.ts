import type { StudioContext } from '../catalog/studio-context';
import { constructionOf, isDefaultConstruction } from '../make/make-construction';
import { resolveMaterials } from '../materials/configured-materials';
import type { EditorDesign } from '../wardrobe/editor-design';
import { resolveFronts, savedFronts, type DesignFronts, type LeafSettings } from '../wardrobe/front-styles';
import { plinthOf } from '../wardrobe/plinth-values';

/**
 * What a piece looks like, read from it: whether two are the same (which finished style a piece is in,
 * application/commands/style-changes.ts), and its fronts without what single ones were given of their own.
 */

/** The fronts with nothing of their own but what they are (hinges, leaves, joined doors) and their glass. */
export function plainFronts(fronts: DesignFronts, isGlass: (decor: string | null | undefined) => boolean): DesignFronts {
  const keep = (decor: string | null | undefined) => isGlass(decor) ? decor : undefined;
  const leaves = Object.fromEntries(Object.entries(fronts.leaves ?? {}).flatMap(([key, leaf]) => {
    const { style: _style, handle: _handle, decor, ...rest } = leaf, own: LeafSettings = keep(decor) ? { ...rest, decor } : rest;
    return Object.keys(own).length ? [[key, own]] : [];
  }));
  const { leaves: _leaves, sliding, ...rest } = fronts;
  const decors = Object.fromEntries(Object.entries(sliding?.decors ?? {}).filter(([, decor]) => isGlass(decor)));
  const panels = Object.fromEntries(Object.entries(sliding?.panels ?? {}).map(([key, panel]) => [key, { ...panel, ...(panel.decors ? { decors: panel.decors.map(decor => keep(decor) ?? null) } : {}) }]));
  return { ...rest, ...(fronts.leaves ? { leaves } : {}), ...(sliding ? { sliding: { ...sliding, ...(sliding.decors ? { decors } : {}), ...(sliding.panels ? { panels } : {}) } } : {}) };
}
export const hasGlassDoors = (design: EditorDesign, isGlass: (decor: string | null | undefined) => boolean): boolean => {
  const { leaves = {}, sliding } = design.fronts ?? {};
  return [...Object.values(leaves).map(leaf => leaf.decor), ...Object.values(sliding?.decors ?? {}), ...Object.values(sliding?.panels ?? {}).flatMap(panel => panel.decors ?? [])].some(isGlass);
};
/** What is a default is saved as nothing, so a style after another leaves what it would have left alone. */
export function savedPlain(studioCtx: StudioContext, design: EditorDesign): EditorDesign {
  const { construction: _set, fronts: _fronts, ...rest } = design, construction = constructionOf(design), fronts = savedFronts(studioCtx, design.fronts, design);
  return { ...rest, ...(isDefaultConstruction(construction) ? {} : { construction }), ...(fronts ? { fronts } : {}) };
}

/** Keys in one order, what says nothing left out: two designs are the same when these are. */
const sorted = (value: unknown): unknown => Array.isArray(value) ? value.map(sorted)
  : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined && v !== null).sort(([a], [b]) => a < b ? -1 : 1).map(([k, v]) => [k, sorted(v)])) : value;
/** What a piece looks like: its boards, fronts and handles, as they are saved. */
function lookParts(studioCtx: StudioContext, design: EditorDesign) {
  const { linkedDecors: _linked, frontProfile: _profile, ...materials } = resolveMaterials(design), { style, overlay } = resolveFronts(studioCtx, design);
  return { materials, fronts: savedFronts(studioCtx, { ...design.fronts, style, overlay }, design) };
}
/** The same as one text, with what single drawers and fittings have of their own. */
export const lookOf = (studioCtx: StudioContext, design: EditorDesign) => JSON.stringify(sorted({ ...lookParts(studioCtx, design), own: design.secs.map(bay => bay.map(it => [it.style, it.handle, it.decor, it.f])) }));
/** The whole piece as it is built, without what is only being looked at. */
export const builtOf = (studioCtx: StudioContext, design: EditorDesign) => {
  const { sel: _sel, item: _item, divider: _divider, space: _space, open: _open, proposal: _proposal, plinthHeight: _plinth, fin: _fin, ...rest } = design as EditorDesign & Record<string, unknown>;
  return JSON.stringify(sorted({ ...rest, ...lookParts(studioCtx, design), plinth: plinthOf(design), construction: constructionOf(design) }));
};
