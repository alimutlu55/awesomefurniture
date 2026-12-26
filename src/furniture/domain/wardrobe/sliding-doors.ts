import type { HandleSize } from '../../../design/domain/wardrobe/material-choices';
import { MAX_SLIDING_LEAVES, type SlidingFronts, type SlidingTracks } from '../../../design/domain/wardrobe/front-settings';
import { takesSlidingDoors } from '../../../design/domain/furniture/furniture-traits';
/**
 * Sliding doors: leaves that run across a wardrobe's whole front on a track, instead of hinged doors over its openings.
 *
 * THE ONE PLACE A SLIDING FRONT'S GEOMETRY COMES FROM. The 3D view, the boards and cutting list, Make, the drawings, the
 * rules and the access check (sliding-access.ts) all ask this module; the gear's sizes come from the hardware registry
 * (`SLIDING_TRACK_ENTRY` and its variants, `SLIDING_PROFILE_ENTRY`), never written here.
 *
 * How it is built (centimetres, x from the left outer face, y from the floor, z from the back):
 * - The tracks sit inside the carcass at its front, each let into a groove routed in the top's underside and the base's top
 *   face, flush (`trackGrooves`), so with the doors shut nothing of the gear shows. Each track takes one lane of depth from
 *   the front; partitions, shelves and fittings stop behind the lanes (`slidingDepth`), so the leaves pass in front of them.
 * - The leaves run between the sides, a reveal clear of each. Neighbours on different tracks overlap so no gap shows.
 *   On two tracks they alternate back, front, back…; on three each of the three leaves has its own track.
 * - A leaf is a board (a slab in the front's decor) or an aluminium frame round an infill: a board, a mirror or glass,
 *   in one panel or several split by transoms.
 */
import { SLIDING_PROFILE_ENTRY, SLIDING_TRACK_ENTRY } from '../../../catalogue/domain/hardware/sliding-hardware';
import type { SlidingTrackGeometry, TrackGroove } from '../../../catalogue/domain/hardware/hardware-types';
import { getDecor } from '../../../catalogue/domain/materials/decor-catalog';
import { boardKgM2 } from '../../../catalogue/domain/materials/substrate';
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import { hasLegacyWholePieceStock } from '../../../catalogue/domain/make/board-values';
import { interiorFloorOf, wardrobePanelThickness, type PanelStockDesign } from './carcass';
import { topThickness } from './top-values';
import { HANDLE_FINISH_DEFS, HANDLES, resolveHandle } from '../../../catalogue/domain/wardrobe/handles';
import { isRegularShape } from './shape/wardrobe-shape';
import { type CorneredDesign, hasRoundedCorner } from '../../../design/domain/wardrobe/shape/piece-corners';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
type SlidingDesign = Pick<EditorDesign, 'w' | 'h' | 'd' | 'doors' | 'fronts' | 'materials' | 'product' | 'shape' | 'construction'> & CorneredDesign;

const RULES = SLIDING_TRACK_ENTRY.rules;
/** The gear's limits, centimetres. */
export const SLIDING_LIMITS = {
  /** Neighbouring leaves on different tracks overlap this much when closed. */
  overlap: RULES.overlapMm / 10,
  /** The gap between an end leaf and the side it runs against. */
  side: RULES.clearanceMm.reveal / 10,
  leafWidth: { min: RULES.minLeafWidthMm / 10, max: RULES.maxLeafMm.width / 10 },
  leafHeight: RULES.maxLeafMm.height / 10,
  /** The longest track. */
  span: RULES.maxSpanMm / 10,
  /** The shallowest carcass a track goes in. */
  depth: RULES.minCarcassDepthMm / 10,
} as const;
/** A leaf one hand moves easily: the default leaf count is the fewest no wider than this. Centimetres. */
export const PREFERRED_LEAF_WIDTH = 100;

/** An aluminium frame's profiles, centimetres (SLIDING_PROFILE_ENTRY). */
const FRAME_MM = SLIDING_PROFILE_ENTRY.rules.frameProfileMm!;
export const FRAME = {
  stile: FRAME_MM.stileMm / 10, rail: FRAME_MM.railMm / 10, transom: FRAME_MM.transomMm / 10, depth: FRAME_MM.depthMm / 10,
  infill: { board: FRAME_MM.infillMm.board / 10, glass: FRAME_MM.infillMm.glass / 10 }, engage: FRAME_MM.engageMm / 10,
  transomEngage: Math.min(FRAME_MM.engageMm, (FRAME_MM.transomMm - FRAME_MM.transomWebMm) / 2) / 10,
} as const;

/** The infill of each panel of an aluminium leaf as cut: the opening between its profiles and rails (or transoms), and
 * as far again as it runs into their channels on every edge; with `inChannels` false, the opening alone, what is seen of
 * it. Centimetres, on the front. */
export function infillRects(leaf: SlidingLeaf, inChannels = true): { x0: number; x1: number; y0: number; y1: number; decorId: string }[] {
  if (leaf.build !== 'aluminium') return [];
  const last = leaf.panels.length - 1, deep = inChannels ? FRAME.engage : 0, rail = FRAME.rail - deep, transom = FRAME.transom / 2 - (inChannels ? FRAME.transomEngage : 0);
  return leaf.panels.map((p, k) => ({
    x0: leaf.x0 + FRAME.stile - deep, x1: leaf.x1 - FRAME.stile + deep, y0: p.y0 + (k === 0 ? rail : transom), y1: p.y1 - (k === last ? rail : transom),
    decorId: p.decorId,
  }));
}
/** The aluminium an aluminium leaf takes, as cut: two upright handle profiles its full height, a top and a bottom rail and
 * each transom between them. Centimetres. */
export function profileCuts(leaf: SlidingLeaf): { name: string; length: number; qty: number }[] {
  if (leaf.build !== 'aluminium') return [];
  const across = leaf.x1 - leaf.x0 - 2 * FRAME.stile, transoms = leaf.panels.length - 1;
  return [{ name: 'Handle profile', length: leaf.y1 - leaf.y0, qty: 2 }, { name: 'Top and bottom rail', length: across, qty: 2 },
    ...(transoms ? [{ name: 'Transom', length: across, qty: transoms }] : [])];
}

/**
 * The pull on a sliding leaf, from the handle registry (handles.ts): the design's own handle when it lies flush (a recessed
 * or profile pull), else the registry's recessed pull in the design's finish — a handle standing proud would catch the
 * leaf passing in front of it. Push-to-open does not work on a sliding leaf, so it gets the recessed pull too.
 */
export function slidingPull(studioCtx: StudioContext, design: Pick<EditorDesign, 'materials' | 'doors'>): ReturnType<typeof resolveHandle> {
  const chosen = resolveHandle(studioCtx, resolveMaterials(design));
  if (!chosen.none && chosen.kind.projectionMm === 0) return chosen;
  const kind = HANDLES.find(h => h.projectionMm === 0 && h.fixing === 'none' && h.sizes.length > 1) ?? chosen.kind;
  const sizes = kind.sizes as readonly HandleSize[], size = chosen.size !== undefined && sizes.includes(chosen.size) ? chosen.size : sizes[Math.min(1, sizes.length - 1)];
  return { ...chosen, kind, size, finish: chosen.none ? HANDLE_FINISH_DEFS[0]!.key : chosen.finish, none: false };
}

/** How the leaves are carried: rollers on a bottom track, or hangers in the head track. */
export type SlidingCarriage = SlidingTrackGeometry['carriage'];
export const SLIDING_CARRIAGES: readonly { readonly key: SlidingCarriage; readonly name: string; readonly use: string }[] = [
  { key: 'bottom', name: 'Bottom-running', use: 'Rollers on a track let into the base carry the leaves; a groove under the top guides them. Heavier leaves, nothing hangs from the top.' },
  { key: 'top', name: 'Top-hung', use: 'Hangers in a track let into the top carry the leaves; a guide in a groove in the base keeps them plumb. The top carries the weight.' },
];
/** How a leaf is made. */
export type SlidingLeafBuild = 'aluminium' | 'board';
export const SLIDING_LEAF_BUILDS: readonly { readonly key: SlidingLeafBuild; readonly name: string; readonly use: string }[] = [
  { key: 'board', name: 'Plain', use: 'A frameless slab in the front\'s decor, with a recessed pull: it looks like the rest of the fronts.' },
  { key: 'aluminium', name: 'Aluminium frame', use: 'A profile round a board, mirror or glass infill; its upright profile is the grip. Takes split panels.' },
];

/** A sliding gear, as the registry describes its variant. */
export interface SlidingSystem {
  readonly key: string;
  readonly name: string;
  readonly use: string;
  readonly carriage: SlidingCarriage;
  readonly tracks: SlidingTracks;
  readonly loadKg: number;
  /** Track lengths sold, millimetres. */
  readonly lengthsMm: readonly number[];
  /** Centimetres. */
  readonly lane: number; readonly head: number; readonly floor: number; readonly leafTop: number; readonly leafBottom: number;
  /** The groove each track is let into under the top and in the base (`w` across the board, `depth` into it), and the
   * least board one may leave under it. Centimetres. */
  readonly grooves: { readonly head: TrackGrooveCm; readonly floor: TrackGrooveCm; readonly minBoard: number };
}
export interface TrackGrooveCm { readonly w: number; readonly depth: number }
const grooveCm = (g: TrackGroove): TrackGrooveCm => ({ w: g.widthMm / 10, depth: g.depthMm / 10 });
export const SLIDING_SYSTEMS: readonly SlidingSystem[] = SLIDING_TRACK_ENTRY.variants.filter(v => v.track).map(v => ({
  key: v.key, name: v.name, use: v.use ?? '', carriage: v.track!.carriage, tracks: v.track!.tracks, loadKg: v.loadKg ?? 50,
  lengthsMm: v.sizesMm ?? SLIDING_TRACK_ENTRY.sizesMm,
  lane: v.track!.laneMm / 10, head: v.track!.headMm / 10, floor: v.track!.floorMm / 10, leafTop: v.track!.leafTopMm / 10, leafBottom: v.track!.leafBottomMm / 10,
  grooves: { head: grooveCm(v.track!.headGroove), floor: grooveCm(v.track!.floorGroove), minBoard: v.track!.minBoardUnderMm / 10 },
}));
export const slidingSystem = (carriage: SlidingCarriage, tracks: SlidingTracks): SlidingSystem =>
  SLIDING_SYSTEMS.find(s => s.carriage === carriage && s.tracks === tracks) ?? SLIDING_SYSTEMS[0]!;
/** What a piece's sliding front is when its fronts set nothing: board leaves, bottom-running, on two tracks. */
export const SLIDING_START_BUILD: SlidingLeafBuild = 'board', SLIDING_START_CARRIAGE: SlidingCarriage = 'bottom';

/** The carriages a business offers (in SLIDING_CARRIAGES order) and the track counts it offers for each (ascending): a
 * carriage and a track count name one system (`slidingSystem`), so the offered systems say both. */
export function offeredSlidingGear(systems: readonly SlidingSystem[]): { carriages: SlidingCarriage[]; tracks(carriage: SlidingCarriage): SlidingTracks[] } {
  return {
    carriages: SLIDING_CARRIAGES.map(c => c.key).filter(key => systems.some(s => s.carriage === key)),
    tracks: carriage => [...new Set(systems.filter(s => s.carriage === carriage).map(s => s.tracks))].sort((a, b) => a - b),
  };
}

/**
 * The sliding fronts a piece starts sliding on, given the leaf builds and systems a business offers: `{}` (board leaves on
 * the bottom-running two tracks) where it offers both, else the first offered build and the carriage of the first offered
 * two-track system in their place. Undefined when it offers no build or no two-track system: it offers no sliding doors.
 * The one rule for where a piece starts: the command that turns them on and the design spec ask it.
 */
export function slidingStart(builds: readonly string[], systems: readonly SlidingSystem[]): SlidingFronts | undefined {
  const known = builds.flatMap(id => SLIDING_LEAF_BUILDS.filter(b => b.key === id).map(b => b.key)), pair = systems.filter(s => s.tracks === 2);
  if (!known.length || !pair.length) return undefined;
  const start = slidingSystem(SLIDING_START_CARRIAGE, 2);
  return {
    ...(known.includes(SLIDING_START_BUILD) ? {} : { build: known[0]! }),
    ...(pair.some(s => s.key === start.key) ? {} : { carriage: pair[0]!.carriage }),
  };
}

/** Whether a design's doors slide: it has doors, its fronts say they slide, and its kind takes sliding doors. */
export const slides = (design: Pick<EditorDesign, 'doors' | 'fronts' | 'product'>): boolean =>
  design.doors !== 'none' && !!design.fronts?.sliding && takesSlidingDoors(design);

/** The run the leaves share between the sides, a reveal clear of each. */
export function slidingSpan(studioCtx: StudioContext, design: Pick<EditorDesign, 'w'> & PanelStockDesign): { x0: number; x1: number } {
  return { x0: wardrobePanelThickness(studioCtx, design) + SLIDING_LIMITS.side, x1: design.w - wardrobePanelThickness(studioCtx, design) - SLIDING_LIMITS.side };
}
/** How wide each of `leaves` leaves is over a run `span` long, neighbours overlapping. */
export const slidingLeafWidth = (span: number, leaves: number) => (span + (leaves - 1) * SLIDING_LIMITS.overlap) / leaves;

/** The leaf counts a design's front can be split into: each leaf within the gear's widths. Empty when none fits. */
export function slidingLeafCounts(studioCtx: StudioContext, design: Pick<EditorDesign, 'w'> & PanelStockDesign): number[] {
  const { x0, x1 } = slidingSpan(studioCtx, design), out: number[] = [];
  for (let n = 2; n <= MAX_SLIDING_LEAVES; n++) {
    const each = slidingLeafWidth(x1 - x0, n);
    if (each <= SLIDING_LIMITS.leafWidth.max + 1e-9 && each >= SLIDING_LIMITS.leafWidth.min - 1e-9) out.push(n);
  }
  return out;
}
/** The leaf count when none is set: the fewest no wider than PREFERRED_LEAF_WIDTH, else the most that fit. */
export function autoSlidingLeaves(studioCtx: StudioContext, design: Pick<EditorDesign, 'w'> & PanelStockDesign): number {
  const counts = slidingLeafCounts(studioCtx, design), { x0, x1 } = slidingSpan(studioCtx, design);
  return counts.find(n => slidingLeafWidth(x1 - x0, n) <= PREFERRED_LEAF_WIDTH + 1e-9) ?? counts.at(-1) ?? 2;
}

/** A design's sliding front with every default filled in. */
export interface SlidingSetup {
  readonly system: SlidingSystem;
  readonly leaves: number;
  readonly build: SlidingLeafBuild;
  readonly softClose: boolean;
}
export function slidingSetup(studioCtx: StudioContext, design: Pick<EditorDesign, 'w' | 'fronts'> & PanelStockDesign, change: SlidingFronts = {}): SlidingSetup {
  const set = { ...design.fronts?.sliding, ...change }, leaves = set.leaves ?? autoSlidingLeaves(studioCtx, design);
  const tracks: SlidingTracks = set.tracks === 3 && leaves === 3 ? 3 : 2;
  return { system: slidingSystem(set.carriage ?? SLIDING_START_CARRIAGE, tracks), leaves, build: set.build ?? SLIDING_START_BUILD, softClose: set.softClose ?? true };
}

/** How deep a leaf is front to back: an aluminium frame's profile, or the board. */
function leafDepthOf(studioCtx: StudioContext, design: Pick<EditorDesign, 'materials' | 'doors'> & PanelStockDesign, setup: SlidingSetup): number {
  if (setup.build === 'aluminium') return FRAME.depth;
  if (hasLegacyWholePieceStock(studioCtx, design)) return wardrobePanelThickness(studioCtx, design);
  return design.materials ? getDecor(studioCtx, resolveMaterials(design).frontDecorId).thicknessMm / 10 : 1.8;
}
/** Depth the tracks take from inside the carcass, from its front edge: one lane per track, and the back leaf's own depth
 * where it is deeper than its lane. Partitions, shelves and fittings stop behind it. 0 when the doors do not slide. */
export function slidingDepth(studioCtx: StudioContext, design: Pick<EditorDesign, 'w' | 'doors' | 'fronts' | 'product' | 'materials' | 'construction'>): number {
  if (!slides(design)) return 0;
  const setup = slidingSetup(studioCtx, design), { lane, tracks } = setup.system;
  return (tracks - 1) * lane + Math.max(lane, leafDepthOf(studioCtx, design, setup) + .3);
}

/** One panel of a leaf, from its bottom up: its decor, and its face's height range. */
export interface SlidingPanel { readonly y0: number; readonly y1: number; readonly decorId: string }
/** One sliding leaf: its place from the left, its track (0 is the front one), its face on the front, the depth of its
 * middle from the back (`z`), how deep it is, the side its grip is on, and its panels (one for a board leaf). */
export interface SlidingLeaf {
  readonly index: number; readonly of: number; readonly track: number;
  readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number;
  readonly z: number; readonly depth: number;
  readonly build: SlidingLeafBuild;
  /** The leaf's own decor, when it has one; panels say what each is. */
  readonly decorId?: string | undefined;
  readonly grip: 'left' | 'right';
  readonly panels: readonly SlidingPanel[];
}

/** The track a leaf runs on, 0 being the front one: alternating back and front on two tracks (the end leaves at the back,
 * so each meets its neighbour in front of it), one each on three (the left leaf at the back). */
export const trackOf = (index: number, tracks: number) => tracks === 3 ? 2 - index : (index % 2 === 0 ? 1 : 0);

/** Where the leaves' faces start and end up the front: their running gaps above the base and under the top, the tracks
 * being let into both. */
export function slidingHeights(studioCtx: StudioContext, design: Pick<EditorDesign, 'h' | 'w' | 'fronts' | 'product' | 'construction' | 'shape' | 'corners'>, setup = slidingSetup(studioCtx, design)) {
  const floor = interiorFloorOf(studioCtx, design), top = design.h - topThickness(studioCtx, design);
  return { y0: floor + setup.system.leafBottom, y1: top - setup.system.leafTop, floor, top };
}

/** One groove a track is let into: under the top ('head') or in the base ('floor'), for track `track` (0 the front one),
 * across the run between the sides, `z0`–`z1` from the back, `depth` into the board. Centimetres. */
export interface TrackGrooveCut { readonly at: 'head' | 'floor'; readonly track: number; readonly x0: number; readonly x1: number; readonly z0: number; readonly z1: number; readonly depth: number }
/** The grooves routed for a sliding front's tracks: one under the top and one in the base for each track, centred on its
 * leaves' plane and running the width between the sides (the track is cut to the run and pressed in). None when the
 * doors do not slide. */
export function trackGrooves(studioCtx: StudioContext, design: Pick<EditorDesign, 'w' | 'd' | 'doors' | 'fronts' | 'product' | 'construction'>): TrackGrooveCut[] {
  if (!slides(design)) return [];
  const { system } = slidingSetup(studioCtx, design), out: TrackGrooveCut[] = [];
  for (let track = 0; track < system.tracks; track++) {
    const z = design.d - (track + .5) * system.lane;
    for (const at of ['head', 'floor'] as const) {
      const g = system.grooves[at];
      out.push({ at, track, x0: wardrobePanelThickness(studioCtx, design), x1: design.w - wardrobePanelThickness(studioCtx, design), z0: z - g.w / 2, z1: z + g.w / 2, depth: g.depth });
    }
  }
  return out;
}

/** The leaves of a design with sliding doors (none otherwise), from the left. */
export function slidingLeaves(studioCtx: StudioContext, design: SlidingDesign): SlidingLeaf[] {
  if (!slides(design)) return [];
  const setup = slidingSetup(studioCtx, design), { x0, x1 } = slidingSpan(studioCtx, design), n = setup.leaves, each = slidingLeafWidth(x1 - x0, n);
  const { y0, y1 } = slidingHeights(studioCtx, design, setup), depth = leafDepthOf(studioCtx, design, setup), set = design.fronts?.sliding ?? {};
  const front = resolveMaterials(design).frontDecorId;
  return Array.from({ length: n }, (_, index): SlidingLeaf => {
    const track = trackOf(index, setup.system.tracks), a = x0 + index * (each - SLIDING_LIMITS.overlap), b = index === n - 1 ? x1 : a + each;
    const decorId = set.decors?.[String(index)];
    const grip = index === 0 ? 'left' : index === n - 1 ? 'right' : (a + b) / 2 <= design.w / 2 ? 'left' : 'right';
    const panels = leafPanels(set, index, setup.build, y0, y1, decorId ?? front);
    return { index, of: n, track, x0: a, x1: b, y0, y1, z: design.d - (track + .5) * setup.system.lane, depth, build: setup.build,
      ...(decorId ? { decorId } : {}), grip, panels };
  });
}
/** A leaf's panels, bottom up. A board leaf is one panel; an aluminium one is split at its transoms (`panels` in the
 * saved fronts: heights from the leaf's bottom edge, centimetres), each panel in its own decor or the leaf's. */
function leafPanels(set: SlidingFronts, index: number, build: SlidingLeafBuild, y0: number, y1: number, decorId: string): SlidingPanel[] {
  const split = build === 'aluminium' ? set.panels?.[String(index)] : undefined;
  const cuts = (split?.at ?? []).map(h => y0 + h).filter(y => y > y0 + FRAME.rail + 10 && y < y1 - FRAME.rail - 10).sort((a, b) => a - b);
  const edges = [y0, ...cuts, y1];
  return edges.slice(1).map((top, k) => ({ y0: edges[k]!, y1: top, decorId: split?.decors?.[k] ?? decorId }));
}

/** A split-panel layout a person picks for an aluminium leaf: its transom heights as shares of the leaf's height, from its
 * bottom edge, ascending. A platform entry or a business's own (`panel-layouts`, front-collections.ts). */
export interface PanelLayoutDef { readonly key: string; readonly name: string; readonly shares: readonly number[] }
/** A layout's id: a platform key or a business's own id. */
export type PanelLayout = string;
/** The platform's split-panel layouts. */
export const PANEL_LAYOUTS: readonly PanelLayoutDef[] = [
  { key: 'one', name: 'One panel', shares: [] },
  { key: 'two', name: 'Two panels', shares: [.5] },
  { key: 'three', name: 'Three panels', shares: [1 / 3, 2 / 3] },
  { key: 'five', name: 'Five panels', shares: [.2, .4, .6, .8] },
];
/** The most transoms a layout splits a leaf with, the band its transoms stay in and the least share between neighbours. */
export const PANEL_LAYOUT_LIMITS = { transoms: 9, lowest: .1, highest: .9, apart: .1 } as const;
/** The transom heights a layout's `shares` give a design's leaves: centimetres from a leaf's bottom edge, to a millimetre. */
export function panelHeights(studioCtx: StudioContext, design: Parameters<typeof slidingHeights>[1], shares: readonly number[]): number[] {
  const { y0, y1 } = slidingHeights(studioCtx, design);
  return shares.map(s => Math.round((y1 - y0) * s * 10) / 10);
}
/** The layout leaf `index` is split as: the first of `layouts` whose heights are the leaf's saved ones (within half a
 * millimetre), or one with no transoms for a leaf with no split; undefined when none is. */
export function panelLayoutOf(studioCtx: StudioContext, design: Parameters<typeof slidingHeights>[1], index: number, layouts: readonly Pick<PanelLayoutDef, 'key' | 'shares'>[]): string | undefined {
  const at = design.fronts?.sliding?.panels?.[String(index)]?.at ?? [];
  return layouts.find(l => {
    const heights = panelHeights(studioCtx, design, l.shares);
    return heights.length === at.length && heights.every((h, k) => Math.abs(h - at[k]!) < .05 + 1e-9);
  })?.key;
}
/** What is wrong with a layout's transoms: too many, one outside the leaf's band, or two too close. */
export function panelLayoutProblems(layout: Pick<PanelLayoutDef, 'shares'>): { path: string; message: string }[] {
  const { transoms, lowest, highest, apart } = PANEL_LAYOUT_LIMITS, shares = layout.shares, out: { path: string; message: string }[] = [];
  const pct = (s: number) => `${Math.round(s * 100)} %`;
  if (shares.length > transoms) out.push({ path: 'transoms', message: `A leaf takes at most ${transoms} transoms, not ${shares.length}.` });
  shares.forEach((s, k) => {
    if (s < lowest - 1e-9 || s > highest + 1e-9) out.push({ path: 'transoms', message: `A transom stands ${pct(lowest)} to ${pct(highest)} up the leaf, not ${pct(s)}.` });
    const below = shares[k - 1];
    if (below !== undefined && s - below < apart - 1e-9) out.push({ path: 'transoms', message: `Transoms at ${pct(below)} and ${pct(s)} are closer than ${pct(apart)}: each panel is at least a tenth of the leaf.` });
  });
  return out;
}

/** A leaf's mass, kilograms: its board or its infill panels weighed as every board is (`boardKgM2`: a mirror thicker
 * than a pane is the mirror on its carrier board), and an aluminium frame at 0.5 kg a metre. */
export function leafKg(studioCtx: StudioContext, leaf: SlidingLeaf): number {
  const area = (leaf.x1 - leaf.x0) * (leaf.y1 - leaf.y0) / 1e4;
  if (leaf.build === 'board') return area * boardKgM2(studioCtx, leaf.panels[0]!.decorId, thicknessCm(studioCtx, leaf.panels[0]!.decorId));
  const infill = leaf.panels.reduce((s, p) => s + (leaf.x1 - leaf.x0) * (p.y1 - p.y0) / 1e4 * boardKgM2(studioCtx, p.decorId, infillCm(studioCtx, p.decorId)), 0);
  const metres = (2 * (leaf.y1 - leaf.y0) + 2 * (leaf.x1 - leaf.x0) + (leaf.panels.length - 1) * (leaf.x1 - leaf.x0)) / 100;
  return infill + metres * .5;
}
const isGlass = (studioCtx: StudioContext, id: string) => { try { return getDecor(studioCtx, id).category === 'glass_mirror'; } catch { return false; } };
const thicknessCm = (studioCtx: StudioContext, id: string) => { try { return getDecor(studioCtx, id).thicknessMm / 10; } catch { return 1.8; } };
/** Infill thickness in an aluminium frame: glass or mirror, else the frame's board. Centimetres. */
export const infillCm = (studioCtx: StudioContext, decorId: string) => isGlass(studioCtx, decorId) ? FRAME.infill.glass : FRAME.infill.board;

/** Why a design cannot have sliding doors as `change` would set them: in a sentence, and what it needs in the few words a card holds. */
interface SlidingRefusal { readonly why: string; readonly needs: string }
function refusal(studioCtx: StudioContext, design: SlidingDesign, change: SlidingFronts = {}): SlidingRefusal | undefined {
  const no = (needs: string, why: string): SlidingRefusal => ({ needs, why });
  if (!takesSlidingDoors(design)) return no('Not on kitchen units', 'Kitchen units take hinged or lift-up fronts, not sliding doors.');
  if (!isRegularShape(design.shape)) return no('Needs a flat top', 'Sliding doors run on a straight track: they need a flat top, and this piece\'s top is shaped.');
  if (hasRoundedCorner(design)) return no('Needs square corners', 'Sliding doors run on a straight track past square corners: make the piece\'s corners square first.');
  if (design.d < SLIDING_LIMITS.depth - 1e-9) return no('Needs a deeper piece', `A sliding track needs a piece at least ${SLIDING_LIMITS.depth} cm deep; this one is ${round(design.d)} cm.`);
  const { x0, x1 } = slidingSpan(studioCtx, design);
  if (x1 - x0 > SLIDING_LIMITS.span + 1e-9) return no('Too wide for one track', `A sliding track runs ${SLIDING_LIMITS.span} cm at most; this front is ${round(x1 - x0)} cm. Split it into two pieces.`);
  const counts = slidingLeafCounts(studioCtx, design);
  if (!counts.length) return no('Needs a wider piece', `Two sliding leaves need a front at least ${round(2 * SLIDING_LIMITS.leafWidth.min - SLIDING_LIMITS.overlap + 2 * (wardrobePanelThickness(studioCtx, design) + SLIDING_LIMITS.side))} cm wide.`);
  const setup = slidingSetup(studioCtx, design, change), { y0, y1 } = slidingHeights(studioCtx, design, setup);
  if (leafDepthOf(studioCtx, design, setup) + .3 > setup.system.lane + 1e-9 && design.construction?.panelThicknessMm !== undefined) {
    return no('Needs thinner doors', 'The sliding tracks need clearance between the leaves. Choose a thinner board or aluminium frames.');
  }
  if (y1 - y0 > SLIDING_LIMITS.leafHeight + 1e-9) return no('Needs a lower piece', `A sliding leaf is ${SLIDING_LIMITS.leafHeight} cm tall at most; these would be ${round(y1 - y0)} cm. Make the piece lower.`);
  if (y1 - y0 < 30) return no('Needs a taller piece', 'This piece is too low for sliding doors.');
  const g = setup.system.grooves, deepest = Math.max(g.head.depth, g.floor.depth);
  // The head track is let into the top, which may be a board of its own; the floor track into the base.
  if (topThickness(studioCtx, design) - g.head.depth < g.minBoard - 1e-9 || wardrobePanelThickness(studioCtx, design) - g.floor.depth < g.minBoard - 1e-9)
    return no('Needs thicker boards', `The tracks are let into ${round(deepest * 10)} mm grooves in the top and base: they need boards at least ${round((deepest + g.minBoard) * 10)} mm thick.`);
  const leaves = change.leaves ?? design.fronts?.sliding?.leaves;
  if (leaves !== undefined && !counts.includes(leaves)) {
    const each = slidingLeafWidth(x1 - x0, leaves);
    return no('Needs another number of doors', `${leaves} leaves would each be ${round(each)} cm wide; a sliding leaf is ${SLIDING_LIMITS.leafWidth.min} to ${SLIDING_LIMITS.leafWidth.max} cm. This front takes ${counts.join(', ')}.`);
  }
  const tracks = change.tracks ?? design.fronts?.sliding?.tracks;
  if (tracks === 3 && setup.leaves !== 3) return no('Needs 3 doors', 'Three tracks carry three leaves, one on each. Choose 3 leaves first.');
  return undefined;
}
/** Why a design cannot have sliding doors as `change` would set them, in a sentence; undefined when it can. */
export const slidingProblem = (studioCtx: StudioContext, design: SlidingDesign, change?: SlidingFronts): string | undefined => refusal(studioCtx, design, change)?.why;
/** The same in the few words its card holds ("Needs a flat top"). */
export const slidingNeeds = (studioCtx: StudioContext, design: SlidingDesign): string | undefined => refusal(studioCtx, design)?.needs;
const round = (v: number) => Math.round(v * 10) / 10;

/** Where each leaf stands when the piece is shown open, as a shift along the front from where it closes (cm): every
 * front-track leaf slides over its neighbour on the left, and on three tracks the two front leaves stack over the left
 * one, so the openings show. */
export function slidingOpenShift(leaves: readonly SlidingLeaf[]): number[] {
  if (!leaves.length) return [];
  const tracks = new Set(leaves.map(l => l.track)).size;
  if (tracks === 3) return leaves.map(l => leaves[0]!.x0 - l.x0);
  return leaves.map((l, i) => l.track === 0 && i > 0 ? leaves[i - 1]!.x0 - l.x0 : 0);
}
/** The leaf that slides when leaf `index` is opened: itself, or for one that stays where it closes, the leaf beside it that
 * slides over it (slidingOpenShift). */
export function slidingOpener(leaves: readonly SlidingLeaf[], index: number): number {
  const shift = slidingOpenShift(leaves);
  return [index, index + 1, index - 1].find(k => shift[k]) ?? index;
}
