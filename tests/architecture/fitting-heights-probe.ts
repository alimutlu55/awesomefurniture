import { type StudioContext, studioContext } from '../../src/catalogue/domain/studio-context';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { fittingFit } from '../../src/furniture/domain/fitting-fit';
import { createItemCommands } from '../../src/furniture/application/commands/item-commands';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { fitting, type FittingDef, type HeightSetKind } from '../../src/design/domain/wardrobe/fittings';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { choosing, pieceOf } from '../helpers/worked';
import { type ChosenInside } from '../../src/editing/application/projects/editor-scene';
const platform = studioContext(platformCatalog());

/** B50 probes: a piece for each kind with height settings, with saved heights, and what the editor's paths give it. */

export type Heights = { readonly min?: number; readonly max?: number };
const up5 = (mm: number) => Math.ceil(mm / 5) * 5, down5 = (mm: number) => Math.floor(mm / 5) * 5;

/** The entry's heights narrowed by a quarter of their span at each end, in mm on the 5 mm step. */
export function narrowed(kind: HeightSetKind): { min: number; max: number } {
  const { min, max } = fitting(kind)!, quarter = (max - min) * 10 / 4;
  return { min: up5(min * 10 + quarter), max: down5(max * 10 - quarter) };
}

/** A piece the kind goes in, emptied: a two-bay wardrobe (pull-down rails allowed), else the tallest kitchen unit it fits
 * in, as wide as the kind allows. Saved heights for `kind` when given. */
export function pieceFor(kind: HeightSetKind, heights?: Heights, known: StudioContext = PLATFORM_STUDIO): EditorDesign {
  const def = fitting(kind) as FittingDef;
  const construction = heights ? { fittingHeightsMm: { [kind]: heights } } : undefined;
  let design: EditorDesign;
  if (def.kitchen && !def.kitchen.inWardrobes) {
    // A kitchen kind in the unit it fits (fitting-fit.ts), a tall one first.
    const unit = (['tall', 'base', 'upper'] as const).find(u => fittingFit(known, createKitchenDesign(known, u), kind).ok) ?? 'tall';
    const base = createKitchenDesign(known, unit);
    const w = Math.max(Math.min(base.w, def.fits.maxWidth ?? Infinity), def.fits.minWidth + 4);
    const wide = (w: number) => ({ ...base, w, secs: base.secs.map(() => []) });
    // A kind made in set widths (waste bins) goes in the unit's usual width where the widest is between two of them.
    design = fittingFit(known, wide(w), kind).ok ? wide(w) : wide(base.w);
  } else {
    const base = createInitialDesign();
    design = { ...base, w: 120, n: 2, wt: [1, 1, 1, 1, 1, 1], secs: base.secs.map(() => []), profile: { ...base.profile, allowLift: true } };
  }
  return { ...structuredClone(design), ...(construction ? { construction } : {}) } as EditorDesign;
}

/** The editor's item commands and wardrobe rules on one piece, with what they reported; `chosen` is what is chosen in it. */
export function editorOn(state: EditorDesign, known: StudioContext = PLATFORM_STUDIO, chosen: Partial<ChosenInside> = {}) {
  const piece = pieceOf(state, chosen);
  const rules = createWardrobeGeometry(known, () => state as never);
  const reports: string[] = [];
  const effects = { changed: () => {}, report: (m: string) => { reports.push(m); }, milestone: () => {}, closeInspector: () => {},
    requestUndo: () => {}, checkpoint: () => {} };
  const commands = createItemCommands({ studioCtx: known, materials: () => platform.offered('materials').map(entry => entry.item), ...choosing(piece), run: fn => fn(), effects: effects as never, rules: rules as never,
    callbacks: { addShelfBoard: () => {} } as never, limits: platform.limits });
  return { rules, commands, reports, piece };
}

/** The height Add item gives a new `kind` in the piece's first (empty) space, or undefined when it adds none. */
export function addedHeight(state: EditorDesign, kind: HeightSetKind, known: StudioContext = PLATFORM_STUDIO): number | undefined {
  const { commands } = editorOn(state, known);
  const before = state.secs[0]!.length;
  commands.addMod(kind);
  return state.secs[0]!.length > before ? state.secs[0]!.at(-1)!.h : undefined;
}

/** What the editor offers for `kind` in the piece's first space, emptied (B50's acceptance table): the height Add item
 * gives it; the top-edge drag's and the height field's lowest and highest for one item standing there; and whether the
 * move check refuses it 1 cm under its lowest height and keeps it at it. */
export function editorPaths(piece: EditorDesign, kind: HeightSetKind, known: StudioContext = PLATFORM_STUDIO) {
  const state = structuredClone(piece);
  state.secs[0] = [];
  const add = addedHeight(state, kind, known);
  const { rules, commands } = editorOn(state, known, { item: 0 }), mn = rules.effectiveMin(kind), mx = rules.effectiveMax(kind);
  state.secs[0] = [{ k: kind, h: add ?? mn, purpose: fitting(kind)!.purpose }];
  // The height field moves the top edge by the edge rule, which replaces the section: read the fitting afresh each time.
  const g = rules.itemGeom(0, 0)!, it = () => state.secs[0]![0]!;
  const drag = (delta: number) => rules.itemEdgeSize(g, 'top', delta, rules.resizeObstacles(0), 0, rules.itemMinW(it()), mn, mx).h;
  const field = (h: number) => { commands.setItemH(h); return it().h; };
  const moveAt = (h: number) => { it().h = h; return rules.planItemMove({ i: 0, j: 0 }, 0, 0).valid; };
  return {
    add, drag: [drag(-1000), drag(1000)], field: [field(0), field(1000)],
    move: { refused: Math.round((mn - 1) * 10) / 10, refusedValid: moveAt(mn - 1), valid: mn, validValid: moveAt(mn) },
  };
}
