import { createItemCommands } from '../../src/application/commands/item-commands';
import type { EditorState } from '../../src/application/projects/editor-scene';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import type { KitchenUnitKey } from '../../src/domain/kitchen/kitchen-units';
import { createInitialDesign } from '../../src/domain/wardrobe/default-design';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { fitting, type FittingDef, type HeightSetKind } from '../../src/domain/wardrobe/fittings';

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
export function pieceFor(kind: HeightSetKind, heights?: Heights): EditorState {
  const def = fitting(kind) as FittingDef;
  const construction = heights ? { fittingHeightsMm: { [kind]: heights } } : undefined;
  let design: EditorDesign;
  if (def.kitchen) {
    const units = def.kitchen.units as readonly KitchenUnitKey[];
    const unit = units.includes('tall') ? 'tall' : units[0]!;
    const base = createKitchenDesign(unit);
    const w = Math.max(Math.min(base.w, def.maxWidth ?? Infinity), def.minWidth + 4);
    design = { ...base, w, secs: base.secs.map(() => []) };
  } else {
    const base = createInitialDesign();
    design = { ...base, w: 120, n: 2, wt: [1, 1, 1, 1, 1, 1], secs: base.secs.map(() => []), profile: { ...base.profile, allowLift: true } };
  }
  return { ...structuredClone(design), ...(construction ? { construction } : {}), sel: 0, item: -1, divider: -1, space: null } as EditorState;
}

/** The editor's item commands and wardrobe rules on one piece, with what they reported. */
export function editorOn(state: EditorState) {
  const rules = createWardrobeGeometry(() => state as never);
  const reports: string[] = [];
  const effects = { changed: () => {}, report: (m: string) => { reports.push(m); }, milestone: () => {}, closeInspector: () => {},
    requestUndo: () => {}, checkpoint: () => {} };
  const commands = createItemCommands({ getDesign: () => state, run: fn => fn(), effects: effects as never, rules: rules as never,
    callbacks: { addShelfBoard: () => {} } as never });
  return { rules, commands, reports };
}

/** The height Add item gives a new `kind` in the piece's first (empty) space, or undefined when it adds none. */
export function addedHeight(state: EditorState, kind: HeightSetKind): number | undefined {
  const { commands } = editorOn(state);
  Object.assign(state, { sel: 0, item: -1, space: null });
  const before = state.secs[0]!.length;
  commands.addMod(kind);
  return state.secs[0]!.length > before ? state.secs[0]!.at(-1)!.h : undefined;
}
