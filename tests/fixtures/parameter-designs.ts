import { createEditorState } from '../../src/application/projects/editor-state';
import { KITCHEN_PRESETS, createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { KITCHEN_UNIT_KEYS } from '../../src/domain/kitchen/kitchen-units';
import { PIECE_PRESETS } from '../../src/domain/furniture/piece-presets';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { studioContext } from '../../src/domain/catalog/studio-context';
import type { Catalog } from '../../src/domain/catalog/resolve-catalog';
import { PLATFORM_CATALOG } from '../helpers/platform-catalog';

/**
 * The designs the parameter registry is compared on (parameters.test.ts and parameter-baseline.json): every kitchen
 * unit, every kitchen preset, every storage preset and a few wardrobes and saved settings. The baseline was recorded
 * from the code that read these settings before the registry; adding a design here needs a matching baseline entry,
 * so add to the end only and record from the registry's own readers, never over an existing entry.
 */
/** A kitchen unit as it was saved before units hung doors: no doors, and a plain preset (named as its unit) empty. These
 * are saved designs: the files they were written as are the baseline (parameter-saved.json). */
function savedBefore(design: EditorDesign, plain = false): EditorDesign {
  const { fronts: _fronts, ...rest } = design;
  return { ...rest, doors: 'none', ...(plain ? { secs: design.secs.map(() => []) } : {}) };
}

export function parameterDesigns(catalog: Catalog = PLATFORM_CATALOG): Record<string, EditorDesign> {
  const known = studioContext(catalog), port = catalogPort(catalog);
  const designs: Record<string, EditorDesign> = {};
  for (const unit of KITCHEN_UNIT_KEYS) designs['unit:' + unit] = savedBefore(createKitchenDesign(known, unit));
  for (const preset of KITCHEN_PRESETS) designs['kitchen-preset:' + preset.key] = savedBefore(createKitchenDesign(known, preset.unit, preset.key), preset.key === preset.unit);
  for (const preset of PIECE_PRESETS) {
    designs['piece-preset:' + preset.id] = { ...createEditorState(port), ...preset.size, piecePreset: preset.id, doors: preset.doors } as EditorDesign;
  }
  const base = savedBefore(createKitchenDesign(known, 'base')), tall = savedBefore(createKitchenDesign(known, 'tall', 'fridge')), upper = savedBefore(createKitchenDesign(known, 'upper'));
  const wardrobe: EditorDesign = { ...createEditorState(port), w: 200, n: 2, wt: [100, 100, 100, 100, 100, 100],
    secs: [[{ k: 'shelf', h: 30 }, { k: 'shelf', h: 30 }], [{ k: 'long', h: 160 }], [], [], [], []],
    dividers: [{ i: 0, orientation: 'vertical', x: 100, y0: 0, y1: 200 }] };
  Object.assign(designs, {
    'kitchen:everything-saved': { ...base, plinthHeight: 12, cornerStrip: 6, leftPanelThickness: 1.8, rightPanelThickness: 2.4,
      frontThickness: 2.2, worktopThickness: 3.8, ventilationWidth: 40, ventilationHeight: 8, fridgeSplit: 100 },
    'kitchen:legacy-end-panels': { ...base, endPanelThickness: 2, endPanelSides: [-1] },
    'kitchen:end-panels-both': { ...base, endPanelThickness: 1.8, leftPanelThickness: 3 },
    'kitchen:corner-strip-zero': { ...base, cornerStrip: 0 },
    'kitchen:no-materials': { ...base, materials: undefined },
    'kitchen:thin-front': { ...base, frontThickness: .4, worktopThickness: 1 },
    'kitchen:fridge-saved': { ...tall, plinthHeight: 14, ventilationWidth: 50, ventilationHeight: 10, fridgeSplit: 120 },
    'kitchen:wall-unit-stray-plinth': { ...upper, plinthHeight: 5 },
    'kitchen:stray-board-stock': { ...base, construction: { joints: 'confirmat', back: 'nailed', panelThicknessMm: 30 } },
    'wardrobe:default': createEditorState(port),
    'wardrobe:stock-30': { ...wardrobe, construction: { joints: 'confirmat', back: 'grooved', panelThicknessMm: 30 } },
    'wardrobe:stock-18-saved': { ...wardrobe, construction: { joints: 'cam', back: 'nailed', panelThicknessMm: 18 } },
    'wardrobe:shelf-25': { ...wardrobe, construction: { joints: 'confirmat', back: 'nailed', shelfThicknessMm: 25 } },
    'wardrobe:shelf-25-stock-22': { ...wardrobe, construction: { joints: 'dowel', back: 'grooved', shelfThicknessMm: 25, panelThicknessMm: 22 } },
    // A shelf saved at the default thickness is not kept next to a thicker stock: the stock rules.
    'wardrobe:shelf-18-stock-30': { ...wardrobe, construction: { joints: 'confirmat', back: 'grooved', shelfThicknessMm: 18, panelThicknessMm: 30 } },
    'wardrobe:invalid-saved': { ...wardrobe, construction: { joints: 'confirmat', back: 'nailed', shelfThicknessMm: 50, panelThicknessMm: 12 } },
    'wardrobe:part-overrides': { ...wardrobe, construction: { joints: 'confirmat', back: 'nailed', panelThicknessMm: 24 },
      secs: [[{ k: 'shelf', h: 30, thicknessMm: 36 }, { k: 'shelf', h: 30 }], [{ k: 'long', h: 160 }], [], [], [], []],
      dividers: [{ i: 0, orientation: 'vertical', x: 100, y0: 0, y1: 200, thicknessMm: 22 }] },
  });
  return designs;
}

/** A design as the editor holds it in a scene. */
export const editorState = (design: EditorDesign) => ({ ...design, sel: 0, item: -1, divider: -1, space: null, open: false });

/** Saved values written by hand into a project file (the first unit, the first wardrobe) to see what the codec does with them. */
export const CODEC_CASES: readonly { name: string; on: 'unit:base' | 'wardrobe:default'; field: string; value: number }[] = [
  { name: 'front thinner than any board', on: 'unit:base', field: 'frontThickness', value: .1 },
  { name: 'worktop thinner than any board', on: 'unit:base', field: 'worktopThickness', value: .5 },
  { name: 'front at its minimum', on: 'unit:base', field: 'frontThickness', value: .4 },
  { name: 'corner strip not set', on: 'unit:base', field: 'cornerStrip', value: 0 },
  { name: 'corner strip below its minimum', on: 'unit:base', field: 'cornerStrip', value: .05 },
  { name: 'plinth of zero', on: 'unit:base', field: 'plinthHeight', value: 0 },
  { name: 'plinth too tall', on: 'unit:base', field: 'plinthHeight', value: 31 },
  { name: 'negative panel', on: 'unit:base', field: 'leftPanelThickness', value: -1 },
  { name: 'panel too thick', on: 'unit:base', field: 'rightPanelThickness', value: 10.5 },
  { name: 'end panel at its maximum', on: 'unit:base', field: 'endPanelThickness', value: 10 },
  { name: 'grille too wide', on: 'unit:base', field: 'ventilationWidth', value: 151 },
  { name: 'fridge door at its maximum', on: 'unit:base', field: 'fridgeSplit', value: 270 },
  { name: 'stock of 17 mm', on: 'wardrobe:default', field: 'construction.panelThicknessMm', value: 17 },
  { name: 'stock of 18 mm', on: 'wardrobe:default', field: 'construction.panelThicknessMm', value: 18 },
  { name: 'stock of 40 mm', on: 'wardrobe:default', field: 'construction.panelThicknessMm', value: 40 },
  { name: 'stock of 41 mm', on: 'wardrobe:default', field: 'construction.panelThicknessMm', value: 41 },
  { name: 'stock of 20.5 mm', on: 'wardrobe:default', field: 'construction.panelThicknessMm', value: 20.5 },
  { name: 'shelf of 25 mm', on: 'wardrobe:default', field: 'construction.shelfThicknessMm', value: 25 },
  { name: 'shelf of 50 mm', on: 'wardrobe:default', field: 'construction.shelfThicknessMm', value: 50 },
];
