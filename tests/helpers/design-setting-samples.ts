/**
 * A piece and the same piece with one setting changed, for every setting of a design (design/domain/design-settings.ts): what
 * follows a design's settings is held to every one of them. A setting added to `EditorDesign` needs its sample here.
 */
import { DESIGN_SETTINGS } from '../../src/design/domain/design-settings';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import type { EditorState } from '../../src/editing/application/projects/editor-scene';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { PLATFORM_STUDIO } from './platform-catalog';

export type Setting = keyof EditorDesign;
export const SETTINGS = Object.keys(DESIGN_SETTINGS) as Setting[];

export const wardrobe = (): EditorState => createEditorState(PLATFORM_STUDIO);
export const kitchen = (unit: Parameters<typeof createKitchenDesign>[1] = 'base'): EditorState => ({ ...wardrobe(), ...createKitchenDesign(PLATFORM_STUDIO, unit) });

/** A piece and the same piece with one setting changed to another value a person could give it. */
export const SAMPLES: { readonly [K in Setting]-?: readonly [piece: () => EditorState, value: (design: EditorState) => EditorDesign[K]] } = {
  construction: [wardrobe, () => ({ joints: 'dowel', back: 'grooved', wallStripOverMm: 20, topSideReachMm: 20, worktopOverhangMm: 40 })],
  plinthHeight: [kitchen, () => 12],
  plinthSetback: [kitchen, () => 5],
  stands: [wardrobe, () => 'floor'],
  drawerFronts: [wardrobe, () => 'overlay'],
  frontThickness: [kitchen, () => 2.2],
  worktopThickness: [kitchen, () => 2.8],
  hobKind: [kitchen, () => 'gas'],
  cornerStrip: [kitchen, () => 6],
  leftPanelThickness: [kitchen, () => 2.5],
  rightPanelThickness: [kitchen, () => 2.5],
  endPanelThickness: [kitchen, () => 2.5],
  endPanelSides: [kitchen, () => [1]],
  fridgeSplit: [() => kitchen('tall'), () => 90],
  ventilationWidth: [kitchen, () => 20],
  ventilationHeight: [kitchen, () => 5],
  materials: [wardrobe, d => ({ ...d.materials!, carcassDecorId: 'egger-w1000-st9', frontDecorId: 'egger-h1180-st37' })],
  w: [wardrobe, d => d.w + 10],
  h: [wardrobe, d => d.h - 10],
  d: [wardrobe, d => d.d + 5],
  n: [wardrobe, d => d.n + 1],
  wt: [wardrobe, d => d.wt.map((width, i) => i ? width : width + 20)],
  secs: [wardrobe, d => d.secs.map((bay, i) => i ? bay : [{ k: 'shelf', h: 30 }])],
  dividers: [wardrobe, () => [{ i: 0, orientation: 'horizontal', x0: 0, x1: 30, y: 100 }]],
  openFloors: [wardrobe, () => [0]],
  wallStrips: [wardrobe, () => ({ left: 5 })],
  // The colour names of the first designs count where no boards are chosen.
  fin: [() => ({ ...wardrobe(), materials: undefined }), d => d.fin === 'Oak' ? 'White' : 'Oak'],
  doors: [wardrobe, d => d.doors === 'glass' ? 'hinged' : 'glass'],
  fronts: [wardrobe, d => ({ ...d.fronts, style: 'shaker' })],
  doorHang: [wardrobe, () => 'left'],
  profile: [wardrobe, d => ({ ...d.profile, longDrop: d.profile.longDrop - 10 })],
  proposal: [wardrobe, () => ({ title: 'Balanced', summary: 'Even bays' })],
  reachLine: [wardrobe, () => true],
  shape: [wardrobe, d => ({ template: 'custom', top: [{ x: 0, y: d.h - 60 }, { x: 1, y: d.h }] })],
  corners: [wardrobe, () => ({ topLeft: true })],
  // The save format takes a unit only with its product, so the piece without it has everything else of a kitchen unit.
  product: [() => { const { product: _, ...rest } = kitchen(); return rest; }, () => 'kitchen'],
  unit: [kitchen, () => 'upper'],
  unitType: [kitchen, () => 'b:studio:base-60'],
  piecePreset: [wardrobe, () => 'bookcase'],
};
/** A piece before and after a setting changes: the setting's own sample, or the piece given here. */
export const changed = (key: Setting, piece: () => EditorState = SAMPLES[key][0]): readonly [EditorState, EditorState] => {
  const value = SAMPLES[key][1];
  return [piece(), { ...piece(), [key]: value(piece()) }];
};
