/** The registry for front styles, overlays and reveals. 3D, drawings and Make share these choices.
 * Style fields are in millimetres. Door geometry works in centimetres. */
import { FRONT_STYLES, type FrontStyleDef, madeIn } from '../../../catalogue/domain/wardrobe/front-style-items';
import { type DesignFronts, DOOR_JOINS, FRONT_OVERLAYS, type FrontOverlay, type FrontOverlayDef, type FrontStyle, type HingeRole, MAX_LEAVES, MAX_SLIDING_LEAVES, SLIDING_TRACKS, type SlidingFronts } from '../../../design/domain/wardrobe/front-settings';
import type { CollectionItems, CollectionKey } from '../../../catalogue/domain/collection-items';
import { findDecor, type BoardDecorSKU } from '../../../catalogue/domain/materials/decor-catalog';
import { HINGE_RULES } from './hinge-rules';
import { frontRevealFallbackMm, frontRevealMmOf, frontRevealSteps, isFrontRevealIn, type RevealDesign } from './front-values';
import { fittedStyle, frontGeometry, type FrontLeaf } from './front-geometries';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

/** A style by id: `from`'s when given (a server request's catalog, B90), else the installed catalog's known items (a
 * business's own style included). */
export function frontStyle(studioCtx: StudioContext, key: string | undefined): FrontStyleDef | undefined {
  if (key === undefined) return undefined;
  return studioCtx.get('front-styles', key)?.item;
}
/** A design's style by id, or the platform slab where the id is not known here (a style of another business's catalog). */
const styleOrSlab = (studioCtx: StudioContext, key: string | undefined): FrontStyleDef =>
  frontStyle(studioCtx, key) ?? (FRONT_STYLES as readonly FrontStyleDef[]).find(s => s.key === DEFAULT_FRONT.style)!;
/**
 * The overlays a style can be hung with, in the order of `from` (FRONT_OVERLAYS, or a catalog's): those its geometry hangs
 * with (a frame refuses a part cover, an edge detail refuses inset), narrowed by the style's own list. The first is its
 * default.
 */
export function styleOverlays<O extends FrontOverlayDef>(style: Pick<FrontStyleDef, 'geometry' | 'numbers' | 'overlays'>,
  from: readonly O[] = FRONT_OVERLAYS as readonly FrontOverlayDef[] as readonly O[]): O[] {
  const geometry = frontGeometry(style.geometry);
  return from.filter(o => (geometry?.overlays(o, style.numbers) ?? false) && (!style.overlays || style.overlays.includes(o.key)));
}
const styleOverlayKeys = (style: FrontStyleDef): FrontOverlay[] => styleOverlays(style).map(o => o.key as FrontOverlay);
/** The front is its own grip (its geometry's): no handle on it anywhere. */
export const styleGrips = (style: Pick<FrontStyleDef, 'geometry'>): boolean => frontGeometry(style.geometry)?.grips ?? false;
export const frontOverlay = (key: string | undefined): FrontOverlayDef | undefined => (FRONT_OVERLAYS as readonly FrontOverlayDef[]).find(o => o.key === key);

/** What a design has when it says nothing about its fronts: today's slab leaves, full overlay. Its reveal is the
 * piece's own (front-values.ts frontRevealMmOf: 2 mm on a wardrobe, 3 mm on a kitchen unit). */
export const DEFAULT_FRONT = Object.freeze({ style: 'slab', overlay: 'full' } as const satisfies {
  style: FrontStyle; overlay: FrontOverlay });

/** A stable key for a door opening (bay index from the left, row from the bottom) or one leaf of it. */
export const leafKey = (bay: number, row: number, leaf?: number) => leaf === undefined ? `${bay}.${row}` : `${bay}.${row}.${leaf}`;
const LEAF_KEY = /^(\d)\.(\d{1,2})(?:\.(\d))?$/;
export const parseLeafKey = (key: string): { bay: number; row: number; leaf?: number } | undefined => {
  const m = LEAF_KEY.exec(key);
  return m ? { bay: Number(m[1]), row: Number(m[2]), ...(m[3] === undefined ? {} : { leaf: Number(m[3]) }) } : undefined;
};

/** The ids `known` offers in `collection`, joined for a "use …" text. */
export function offeredIds<K extends CollectionKey>(studioCtx: StudioContext, collection: K, keep?: (item: CollectionItems[K]) => boolean): string {
  return studioCtx.offered(collection).filter(entry => !keep || keep(entry.item)).map(entry => entry.id).join(', ');
}

/** Problem with one `fronts.hinges[role]` entry: unknown hinge id, or a hinge whose role does not match the rule. */
export function hingeRoleProblem(studioCtx: StudioContext, role: string, id: string): string | undefined {
  const def = studioCtx.get('hinges', id)?.item;
  if (!def) return `Hinge for "${role}": unknown hinge "${id}": use ${offeredIds(studioCtx, 'hinges', h => h.role === role)}.`;
  if (def.role !== role) return `Hinge for "${role}": "${id}" has role "${def.role}", not "${role}".`;
  return undefined;
}

/** What is wrong with saved fronts, each as a sentence naming the bad value and what is allowed. `bays` is the cabinet's
 * bay count, when known; `known` the items of the catalog the fronts belong to (what is wrong is checked against what it
 * knows, and the "use …" lists name what it offers). */
export function frontsProblems(studioCtx: StudioContext, fronts: DesignFronts, bays: number | undefined): string[] {
  const problems: string[] = [], list = (keys: readonly (string | number)[]) => keys.join(', ');
  const styleKey = fronts.style ?? DEFAULT_FRONT.style;
  const style = studioCtx.get('front-styles', styleKey)?.item;
  const lookupDecor = (id: string) => studioCtx.get('materials', id)?.item;
  if (!style) problems.push(`Unknown front style "${fronts.style}": use ${offeredIds(studioCtx, 'front-styles')}.`);
  if (fronts.overlay !== undefined && !studioCtx.has('front-overlays', fronts.overlay)) problems.push(`Unknown front overlay "${fronts.overlay}": use ${offeredIds(studioCtx, 'front-overlays')}.`);
  else if (style && fronts.overlay !== undefined && !styleOverlays(style, [studioCtx.get('front-overlays', fronts.overlay)!.item]).length) {
    problems.push(`A ${style.name.toLowerCase()} front cannot be hung ${fronts.overlay}: use ${list(styleOverlays(style, studioCtx.offered('front-overlays').map(o => o.item)).map(o => o.key))}.`);
  }
  if (fronts.reveal !== undefined && !isFrontRevealIn(fronts.reveal)) problems.push(`A reveal of ${fronts.reveal} mm is not offered: use ${list(frontRevealSteps())} mm.`);
  for (const [key, leaf] of Object.entries(fronts.leaves ?? {})) {
    const at = parseLeafKey(key);
    if (!at) { problems.push(`"${key}" is not a door opening: write bay.row (0.0 is the bottom opening of the left bay), or bay.row.leaf.`); continue; }
    if (bays !== undefined && at.bay >= bays) problems.push(`"${key}": the cabinet has no bay ${at.bay}; its bays are 0 to ${bays - 1}.`);
    if (leaf.leaves !== undefined) {
      if (at.leaf !== undefined) problems.push(`"${key}": set the number of leaves on the opening (${leafKey(at.bay, at.row)}), not on one leaf.`);
      if (!Number.isInteger(leaf.leaves) || leaf.leaves < 0 || leaf.leaves > MAX_LEAVES) problems.push(`"${key}": an opening has 0 (left open) to ${MAX_LEAVES} leaves.`);
    }
    if (leaf.join !== undefined) {
      if (at.leaf !== undefined) problems.push(`"${key}": join an opening (${leafKey(at.bay, at.row)}) to its neighbour, not one leaf.`);
      for (const side of leaf.join) if (!(DOOR_JOINS as readonly string[]).includes(side)) problems.push(`"${key}": a door joins "up" or "right", not "${side}".`);
    }
    if (at.leaf !== undefined && at.leaf >= MAX_LEAVES) problems.push(`"${key}": an opening has at most ${MAX_LEAVES} leaves.`);
    if (leaf.hingeKind !== undefined && !studioCtx.has('hinges', leaf.hingeKind)) problems.push(`"${key}": unknown hinge "${leaf.hingeKind}": use ${offeredIds(studioCtx, 'hinges')}.`);
    if (leaf.decor !== undefined) {
      const decor = lookupDecor(leaf.decor);
      const leafStyle = leaf.style === undefined ? style : studioCtx.get('front-styles', leaf.style)?.item;
      if (leaf.style && !leafStyle) problems.push(`"${key}": unknown front style "${leaf.style}".`);
      if (!decor || !decor.allowedZones.includes('fronts')) problems.push(`"${key}": "${leaf.decor}" is not a front decor.`);
      else if (leafStyle && !madeIn(leafStyle, decor)) problems.push(`"${key}": a ${leafStyle.name.toLowerCase()} front cannot be made in ${decor.name}.`);
    }
  }
  const validRoles = new Set<string>(HINGE_RULES.map(r => r.role));
  for (const [role, id] of Object.entries(fronts.hinges ?? {})) {
    if (!validRoles.has(role)) problems.push(`Unknown hinge role "${role}": use ${list(HINGE_RULES.map(r => r.role))}.`);
    else if (id !== undefined) {
      const problem = hingeRoleProblem(studioCtx, role, id);
      if (problem) problems.push(problem);
    }
  }
  if (fronts.sliding) problems.push(...slidingProblems(fronts.sliding, style, lookupDecor));
  return problems;
}

/** What is wrong with saved sliding fronts, each as a sentence. How many leaves fit a particular piece is
 * sliding-doors.ts's to say (slidingProblem). */
function slidingProblems(
  sliding: SlidingFronts,
  style: FrontStyleDef | undefined,
  findDecor: (id: string) => BoardDecorSKU | undefined,
): string[] {
  const problems: string[] = [];
  if (sliding.leaves !== undefined && (!Number.isInteger(sliding.leaves) || sliding.leaves < 2 || sliding.leaves > MAX_SLIDING_LEAVES))
    problems.push(`Sliding doors have 2 to ${MAX_SLIDING_LEAVES} leaves, not ${sliding.leaves}.`);
  if (sliding.tracks !== undefined && !(SLIDING_TRACKS as readonly number[]).includes(sliding.tracks))
    problems.push(`Sliding doors run on ${SLIDING_TRACKS.join(' or ')} tracks, not ${sliding.tracks}.`);
  else if (sliding.tracks === 3 && sliding.leaves !== undefined && sliding.leaves !== 3) problems.push('Three tracks carry three leaves, one on each: set "leaves" to 3 or "tracks" to 2.');
  if (sliding.carriage !== undefined && sliding.carriage !== 'bottom' && sliding.carriage !== 'top') problems.push(`Sliding doors are carried "bottom" or "top", not "${sliding.carriage}".`);
  if (sliding.build !== undefined && sliding.build !== 'aluminium' && sliding.build !== 'board') problems.push(`A sliding leaf is "aluminium" (framed) or "board", not "${sliding.build}".`);
  for (const [key, split] of Object.entries(sliding.panels ?? {})) {
    if (!/^\d$/.test(key) || Number(key) >= MAX_SLIDING_LEAVES) { problems.push(`"${key}" is not a sliding leaf: write its place from the left, 0 to ${MAX_SLIDING_LEAVES - 1}.`); continue; }
    if (split.at.some(h => !Number.isFinite(h) || h <= 0)) problems.push(`Sliding leaf ${key}: a transom stands above the leaf's bottom edge (cm).`);
    if ((split.decors?.length ?? 0) > split.at.length + 1) problems.push(`Sliding leaf ${key}: ${split.at.length + 1} panels take at most ${split.at.length + 1} decors.`);
    for (const id of split.decors ?? []) if (id !== undefined && id !== null && !findDecor(id)?.allowedZones.includes('fronts')) problems.push(`Sliding leaf ${key}: "${id}" is not a front decor.`);
  }
  for (const [key, id] of Object.entries(sliding.decors ?? {})) {
    if (!/^\d$/.test(key) || Number(key) >= MAX_SLIDING_LEAVES) { problems.push(`"${key}" is not a sliding leaf: write its place from the left, 0 to ${MAX_SLIDING_LEAVES - 1}.`); continue; }
    const decor = findDecor(id);
    if (!decor || !decor.allowedZones.includes('fronts')) problems.push(`Sliding leaf ${key}: "${id}" is not a front decor.`);
    else if (style && decor.category !== 'glass_mirror' && !madeIn(style, decor)) problems.push(`Sliding leaf ${key}: a ${style.name.toLowerCase()} front cannot be made in ${decor.name}.`);
  }
  return problems;
}

/** The fronts as they are saved: defaults left out, and nothing at all when everything is the default. The reveal is left
 * out only when it is the piece's own fallback (front-values.ts): 2 mm on a wardrobe, 3 mm on a kitchen unit. What was set
 * on a bay the piece no longer has is left out too: a design that kept it could never be saved again. */
export function savedFronts(studioCtx: StudioContext, fronts: DesignFronts | undefined, design: RevealDesign): DesignFronts | undefined {
  if (!fronts) return undefined;
  const leaves = Object.fromEntries(Object.entries(fronts.leaves ?? {}).filter(([key]) => (parseLeafKey(key)?.bay ?? 0) < (design.n ?? Infinity))
    .map(([key, leaf]) => [key, Object.fromEntries(Object.entries(leaf).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length)))] as const)
    .filter(([, leaf]) => Object.keys(leaf).length > 0).sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })));
  const style = fronts.style === undefined || fronts.style === DEFAULT_FRONT.style ? undefined : fronts.style;
  const firstOverlay = styleOverlays(styleOrSlab(studioCtx, style ?? DEFAULT_FRONT.style))[0]?.key;
  const hinges = Object.fromEntries(Object.entries(fronts.hinges ?? {})
    .filter(([, id]) => id !== undefined).sort(([a], [b]) => a.localeCompare(b)));
  const fixedTop = Object.fromEntries(Object.entries(fronts.fixedTop ?? {}).filter(([bay]) => Number(bay) < (design.n ?? Infinity)));
  const saved = {
    ...(style ? { style } : {}),
    ...(fronts.overlay === undefined || fronts.overlay === firstOverlay ? {} : { overlay: fronts.overlay }),
    ...(fronts.reveal === undefined || fronts.reveal === frontRevealFallbackMm(design) ? {} : { reveal: fronts.reveal }),
    ...(Object.keys(leaves).length ? { leaves } : {}),
    ...(fronts.openByDefault ? { openByDefault: true } : {}),
    ...(Object.keys(hinges).length ? { hinges } : {}),
    ...(Object.keys(fixedTop).length ? { fixedTop } : {}),
    ...(fronts.sliding ? { sliding: savedSliding(fronts.sliding) } : {}),
  };
  return Object.keys(saved).length ? saved : undefined;
}

/** Sliding fronts as saved: absent fields left out, decors in leaf order. An empty object still says the doors slide. */
function savedSliding(sliding: SlidingFronts): SlidingFronts {
  const decors = Object.entries(sliding.decors ?? {}).filter(([, id]) => id).sort(([a], [b]) => Number(a) - Number(b));
  const panels = Object.entries(sliding.panels ?? {}).filter(([, p]) => p.at.length).sort(([a], [b]) => Number(a) - Number(b))
    .map(([k, p]) => [k, { at: [...p.at], ...(p.decors?.some(d => d) ? { decors: [...p.decors] } : {}) }] as const);
  return {
    ...(sliding.leaves === undefined ? {} : { leaves: sliding.leaves }),
    ...(sliding.tracks === undefined || sliding.tracks === 2 ? {} : { tracks: sliding.tracks }),
    ...(decors.length ? { decors: Object.fromEntries(decors) } : {}),
    ...(sliding.carriage === undefined || sliding.carriage === 'bottom' ? {} : { carriage: sliding.carriage }),
    ...(sliding.build === undefined || sliding.build === 'board' ? {} : { build: sliding.build }),
    ...(sliding.softClose === false ? { softClose: false } : {}),
    ...(panels.length ? { panels: Object.fromEntries(panels) } : {}),
  };
}

/** A design's fronts with every default filled in. A design saved before styles keeps the style its materials name. */
export function resolveFronts(studioCtx: StudioContext,
  design: RevealDesign & { fronts?: DesignFronts | undefined; materials?: { frontProfile?: string | undefined } | undefined }) {
  const fronts = design.fronts ?? {}, profile = design.materials?.frontProfile;
  const style = fronts.style ?? (FRONT_STYLES as readonly FrontStyleDef[]).find(s => profile && s.materialProfile === profile)?.key as FrontStyle | undefined ?? DEFAULT_FRONT.style;
  return { style, overlay: fronts.overlay ?? styleOverlayKeys(styleOrSlab(studioCtx, style))[0]!, reveal: frontRevealMmOf(design), leaves: fronts.leaves ?? {},
    openByDefault: !!fronts.openByDefault, ...(fronts.sliding ? { sliding: fronts.sliding } : {}) };
}

type FrontDesign = Parameters<typeof resolveFronts>[1];
type FrontSettings = Pick<DesignFronts, 'style' | 'overlay' | 'reveal'>;

/** The design with its fronts' style, overlay and reveal changed. The reveal is written only when it is given or the
 * design already saved one, so a style or overlay alone never pins a reveal the piece did not have. */
export function withFrontSettings<D extends FrontDesign>(studioCtx: StudioContext, design: D, settings: FrontSettings): D {
  const now = resolveFronts(studioCtx, design), next = { ...now, ...settings };
  if (next.style === now.style && next.overlay === now.overlay && next.reveal === now.reveal) return design;
  const reveal = settings.reveal ?? design.fronts?.reveal;
  return { ...design, fronts: { ...design.fronts, style: next.style, overlay: next.overlay, ...(reveal === undefined ? {} : { reveal }) } };
}

/** A style that cannot take the current overlay uses its first. */
export function withFrontStyle<D extends FrontDesign>(studioCtx: StudioContext, design: D, id: string): D {
  const style = frontStyle(studioCtx, id);
  if (!style) return design;
  const { overlay } = resolveFronts(studioCtx, design), overlays = styleOverlayKeys(style);
  return withFrontSettings(studioCtx, design, { style: style.key, overlay: overlays.includes(overlay) ? overlay : overlays[0]! });
}

export function withFrontOverlay<D extends FrontDesign>(studioCtx: StudioContext, design: D, id: string): D {
  const overlay = styleOverlayKeys(styleOrSlab(studioCtx, resolveFronts(studioCtx, design).style)).find(key => key === id);
  return overlay === undefined ? design : withFrontSettings(studioCtx, design, { overlay });
}

export function withFrontHinge<D extends FrontDesign>(design: D, role: HingeRole, id: string): D {
  if (design.fronts?.hinges?.[role] === id) return design;
  return { ...design, fronts: { ...design.fronts, hinges: { ...design.fronts?.hinges, [role]: id } } };
}

/** The style a door leaf is made in: its own override or the cabinet's, when its decor is one that style is made in, and
 * when its geometry fits the leaf (`fittedStyle`); else what it falls back to. The 3D view, the hardware list and Make all
 * ask this, so a handle-rail door has no handle anywhere. With no leaf, the style is not fitted (a picture prompt). */
export function madeStyle(studioCtx: StudioContext,
  design: { fronts?: DesignFronts | undefined; materials?: { frontProfile?: string | undefined; frontDecorId?: string | undefined } | undefined; doors?: string | undefined },
  decorId?: string | undefined, styleOverride?: FrontStyle | undefined, leaf?: FrontLeaf | undefined): FrontStyleDef {
  const style = styleOrSlab(studioCtx, styleOverride ?? resolveFronts(studioCtx, design).style), id = decorId ?? design.materials?.frontDecorId;
  const decor = id === undefined ? undefined : findDecor(studioCtx, id);
  const made = design.doors !== 'glass' && decor && madeIn(style, decor) ? style : styleOrSlab(studioCtx, DEFAULT_FRONT.style);
  return fittedStyle(made, leaf, key => styleOrSlab(studioCtx, key));
}
