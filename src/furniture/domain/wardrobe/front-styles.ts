/** The registry for front styles, overlays and reveals. 3D, drawings and Make share these choices.
 * Style fields are in millimetres. Door geometry works in centimetres. */
import type { DecorCategory } from '../../../catalogue/domain/materials/decor-types';
import type { FrontTypeKey } from './front-types';
import type { CollectionItem, CollectionKey } from '../../../setup/domain/collections-section';
import { findDecor, type BoardDecorSKU } from '../../../catalogue/domain/materials/decor-catalog';
import { HINGE_RULES, type HingeRole } from './hinge-rules';
import { frontRevealFallbackMm, frontRevealMmOf, frontRevealSteps, isFrontRevealIn, type RevealDesign } from './front-values';
import type { HandleFinish } from '../../../catalogue/domain/materials/configured-materials';
import type { HandleKind, HandleSize } from '../../../catalogue/domain/wardrobe/handles';
import { fittedStyle, frontGeometry, type FrontLeaf, type FrontNumbers } from './front-geometries';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

/** How a leaf sits on the carcass: what share of the side board's front edge it covers, and whether it sits inside the
 * carcass faces instead of in front of them. */
export interface FrontOverlayDef {
  readonly key: string;
  readonly name: string;
  /** Share of an outer board's thickness the leaf covers: 1 covers it (less half a reveal), .5 shares a board with the
   * next leaf, 0 leaves it showing. */
  readonly cover: number;
  /** The leaf sits between the carcass faces, flush with their front edges, with a reveal all round. */
  readonly inset: boolean;
}

export const FRONT_OVERLAYS = [
  { key: 'full', name: 'Full overlay', cover: 1, inset: false },
  { key: 'half', name: 'Half overlay', cover: .5, inset: false },
  { key: 'inset', name: 'Inset', cover: 0, inset: true },
] as const satisfies readonly FrontOverlayDef[];
export type FrontOverlay = typeof FRONT_OVERLAYS[number]['key'];

export interface FrontStyleDef {
  readonly key: string;
  readonly name: string;
  /** Its geometry (front-geometries.ts FRONT_GEOMETRIES): how it is shaped. */
  readonly geometry: string;
  /** Its geometry's numbers and choices, each within the geometry's platform limits. */
  readonly numbers: FrontNumbers;
  /** The overlays an own style narrows its geometry's to (front-overlays ids); absent: every overlay its geometry hangs with. */
  readonly overlays?: readonly string[] | undefined;
  /**
   * The material families it can be made in (`material-families` ids: a platform family, or a business's own, B82): a frame
   * and panel, or a routed edge, needs a board that can be machined. Asked through `madeIn`.
   */
  readonly decors: readonly string[];
  /** The platform style it is made as on a leaf its geometry does not fit; absent: the platform slab. */
  readonly fallback?: string | undefined;
  /** A framed infill geometry's infill: a material allowed on fronts (glass, mirror, cane). */
  readonly infill?: string | undefined;
  /** An own style's product code, supplier and picture (OWN_PRODUCT_FIELDS). */
  readonly code?: string | undefined;
  readonly supplier?: string | undefined;
  readonly picture?: string | undefined;
  /** The `frontProfile` value in saved materials that already means this style (designs saved before styles). */
  readonly materialProfile?: 'slab' | 'micro_shaker';
}

/**
 * Whether a style is made in a material: the style names the material's own family (B82) or the platform family it is
 * made as. The one rule every reader asks.
 */
export const madeIn = (style: Pick<FrontStyleDef, 'decors'>, decor: Pick<BoardDecorSKU, 'category' | 'family'>): boolean =>
  style.decors.includes(decor.category) || (decor.family !== undefined && style.decors.includes(decor.family));

const ALL_FRONT_DECORS = ['wood_melamine', 'natural_veneer', 'unicolor_matte', 'high_gloss', 'textile_leather',
  'stone_mineral', 'metallic_brushed', 'glass_mirror'] as const satisfies readonly DecorCategory[];

export const FRONT_STYLES = [
  { key: 'slab', name: 'Slab', geometry: 'slab', numbers: { edge: 'square', profileMm: 10 },
    decors: ALL_FRONT_DECORS, materialProfile: 'slab' },
  { key: 'shaker', name: 'Shaker', geometry: 'shaker', numbers: { build: 'routed', stileMm: 65, railMm: 65, recessMm: 6, innerProfile: 'square' },
    decors: ['unicolor_matte', 'natural_veneer'], materialProfile: 'micro_shaker' },
  { key: 'profiled', name: 'Profiled edge', geometry: 'slab', numbers: { edge: 'moulded', profileMm: 10 },
    decors: ['unicolor_matte', 'natural_veneer'] },
  { key: 'rail', name: 'Handle rail', geometry: 'grip', numbers: { kind: 'routed', side: 'top', heightMm: 30, depthMm: 20 },
    decors: ['wood_melamine', 'unicolor_matte', 'high_gloss', 'natural_veneer'] },
  { key: 'rounded', name: 'Rounded corners', geometry: 'rounded', numbers: { curve: 'arc', cornerMm: 40, which: 'all' },
    decors: ['wood_melamine', 'unicolor_matte', 'high_gloss', 'natural_veneer'] },
  { key: 'slim', name: 'Slim Shaker', geometry: 'shaker',
    numbers: { build: 'five-piece', stileMm: 28, railMm: 28, recessMm: 4, innerProfile: 'square' },
    decors: ['wood_melamine', 'unicolor_matte', 'natural_veneer'] },
  { key: 'fluted', name: 'Fluted', geometry: 'grooved',
    numbers: { grooveShape: 'round', grooveWidthMm: 18, grooveDepthMm: 5, pitchMm: 26, direction: 'vertical', remainder: 'ends', rhythm: 'leaf' },
    decors: ['unicolor_matte', 'natural_veneer'] },
  { key: 'slatted', name: 'Slatted', geometry: 'slatted',
    numbers: { slatWidthMm: 34, gapMm: 10, slatDepthMm: 8, direction: 'vertical', backing: 'board', remainder: 'ends', rhythm: 'leaf' },
    decors: ['wood_melamine', 'unicolor_matte', 'natural_veneer'] },
  { key: 'arched', name: 'Arched', geometry: 'arched', numbers: { frameMm: 56, recessMm: 7, archMm: 110 },
    decors: ['unicolor_matte', 'natural_veneer'] },
] as const satisfies readonly FrontStyleDef[];
/** A front style's id: a platform style's key or a business's own (`b:<business>:<id>`), as the catalog knows it. */
export type FrontStyle = string;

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

/** The most leaves one door opening can be split into: one hinged on each side, so every leaf hangs on a board. */
export const MAX_LEAVES = 2;

/** Per-leaf handle override; absent fields follow the cabinet's handle settings. */
export interface LeafHandleOverride {
  readonly kind?: HandleKind | undefined;
  readonly size?: HandleSize | undefined;
  readonly finish?: HandleFinish | undefined;
}

/** What a person set on one door opening (`bay.row`) or on one leaf of it (`bay.row.leaf`). Absent fields follow the
 * cabinet: leaves split automatically and hinge on the side nearer the wardrobe's end. */
export interface LeafSettings {
  /** A concealed travel stop on each hinge of this leaf, opening to square. */
  readonly stop90?: boolean | undefined;
  /** How many leaves the opening is split into (only on an opening's key); 0 leaves it open, with no door. */
  readonly leaves?: number | undefined;
  readonly hinge?: 'left' | 'right' | undefined;
  /** The hinge it hangs on (HINGES or an own hinge id); absent: chosen for it. */
  readonly hingeKind?: string | undefined;
  /** Its own front decor (a glass or mirror leaf among wood ones); absent: the cabinet's front decor. */
  readonly decor?: string | undefined;
  /** Its own front style (Slab, Shaker, Profiled edge, Handle rail); absent: the cabinet's front style. */
  readonly style?: FrontStyle | undefined;
  /** Its own handle override (kind, size, finish, or push-to-open); absent: the cabinet's handle. */
  readonly handle?: LeafHandleOverride | undefined;
  /** Only on an opening's key: its door carries on over the opening above it and/or to its right, across the board
   * between (door-groups.ts). */
  readonly join?: readonly DoorJoin[] | undefined;
  /** The type of the front over the opening (front-types.ts): saved on a kitchen fitting's opening (a fridge's door, a
   * flap, a blind corner's front, a cover panel: kitchen/fitting-fronts.ts); absent: its fitting's own, or a hinged door. */
  readonly type?: FrontTypeKey | undefined;
}
/** The sides a door opening's door can be joined on, as saved: up and right (down and left are the neighbour's). */
export const DOOR_JOINS = ['up', 'right'] as const;
export type DoorJoin = typeof DOOR_JOINS[number];

/** The track counts a sliding front runs on: two (leaves alternate back and front) or three (three leaves, one on each). */
export const SLIDING_TRACKS = [2, 3] as const;
export type SlidingTracks = typeof SLIDING_TRACKS[number];
/** The most leaves a sliding front is split into. */
export const MAX_SLIDING_LEAVES = 6;
/** A wardrobe's doors as sliding leaves running across its whole front on a track (sliding-doors.ts), instead of hinged
 * doors over its openings. Every field is optional: absent is the default. */
export interface SlidingFronts {
  /** How many leaves run across the front; absent: the fewest no wider than a leaf one hand moves (sliding-doors.ts). */
  readonly leaves?: number | undefined;
  /** The tracks they run on; absent: 2. Three only for three leaves. */
  readonly tracks?: SlidingTracks | undefined;
  /** A leaf's own front decor (a mirror leaf), keyed by its place from the left ("0", "1", …). */
  readonly decors?: Readonly<Record<string, string>> | undefined;
  /** What carries the leaves: rollers on a bottom track ('bottom', the default) or hangers in the head track ('top'). */
  readonly carriage?: 'bottom' | 'top' | undefined;
  /** How a leaf is made: a frameless board ('board', the default) or an aluminium frame round its infill ('aluminium'). */
  readonly build?: 'aluminium' | 'board' | undefined;
  /** Soft-close dampers at each end of every leaf's run; absent: true. */
  readonly softClose?: boolean | undefined;
  /** An aluminium leaf split into panels by transoms, keyed by its place from the left: the transoms' heights from the
   * leaf's bottom edge (cm) and each panel's own decor from the bottom (absent: the leaf's). */
  readonly panels?: Readonly<Record<string, SlidingPanels>> | undefined;
}
/** One aluminium leaf's panels: where its transoms are and what each panel is made of. */
export interface SlidingPanels {
  readonly at: readonly number[];
  readonly decors?: readonly (string | null | undefined)[] | undefined;
}

/** A cabinet's fronts as saved. Every field is optional: absent is the default, and defaults are never written. */
export interface DesignFronts {
  readonly style?: FrontStyle | undefined;
  readonly overlay?: FrontOverlay | undefined;
  /** Millimetres. */
  readonly reveal?: number | undefined;
  /** Keyed by `leafKey`: bay index from the left, door opening from the bottom, and optionally the leaf from the left. */
  readonly leaves?: Readonly<Record<string, LeafSettings>> | undefined;
  /** An opening with no leaf count of its own has no door: the person puts doors where they want them. Absent: every
   * opening has doors, split automatically (designs saved before doors were placed one by one). */
  readonly openByDefault?: boolean | undefined;
  /** Which hinge fills each rule role on this piece, stamped for business studios; absent: platform role defaults. */
  readonly hinges?: Readonly<Partial<Record<HingeRole, string>>> | undefined;
  /** The doors slide on a track across the whole front (present, even empty: they slide). Hinged leaves' settings in
   * `leaves` stay saved for when the doors hinge again. */
  readonly sliding?: SlidingFronts | undefined;
}

/** A stable key for a door opening (bay index from the left, row from the bottom) or one leaf of it. */
export const leafKey = (bay: number, row: number, leaf?: number) => leaf === undefined ? `${bay}.${row}` : `${bay}.${row}.${leaf}`;
const LEAF_KEY = /^(\d)\.(\d{1,2})(?:\.(\d))?$/;
export const parseLeafKey = (key: string): { bay: number; row: number; leaf?: number } | undefined => {
  const m = LEAF_KEY.exec(key);
  return m ? { bay: Number(m[1]), row: Number(m[2]), ...(m[3] === undefined ? {} : { leaf: Number(m[3]) }) } : undefined;
};

/** The ids `known` offers in `collection`, joined for a "use …" text. */
export function offeredIds<K extends CollectionKey>(studioCtx: StudioContext, collection: K, keep?: (item: CollectionItem<K>) => boolean): string {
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
  const saved = {
    ...(style ? { style } : {}),
    ...(fronts.overlay === undefined || fronts.overlay === firstOverlay ? {} : { overlay: fronts.overlay }),
    ...(fronts.reveal === undefined || fronts.reveal === frontRevealFallbackMm(design) ? {} : { reveal: fronts.reveal }),
    ...(Object.keys(leaves).length ? { leaves } : {}),
    ...(fronts.openByDefault ? { openByDefault: true } : {}),
    ...(Object.keys(hinges).length ? { hinges } : {}),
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
