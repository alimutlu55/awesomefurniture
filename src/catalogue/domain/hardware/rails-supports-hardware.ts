import type { HardwareEntry } from './hardware-types';
import { withOwnProducts } from './own-product-fields';

/**
 * Oval wardrobe hanging rail (30 × 15 mm / Ø24 mm equivalent, cut 4 mm shorter than clear bay width).
 * All dimensions in millimetres (mm).
 */
export const RAIL_ENTRY = withOwnProducts({
  key: 'rail',
  category: 'rail',
  name: 'Hanging rail, oval',
  unit: 'pc',
  mountsOn: ['side', 'partition'],
  sizesMm: [400, 500, 600, 800, 1000, 1200],
  variants: [{ key: 'oval-rail', name: 'Hanging rail, oval', sizeLabel: 'cut 4 mm under clear bay width' }],
  defaultVariant: 'oval-rail',
  variantChoice: 'alternatives',
  collection: { key: 'wardrobe-rails', label: 'Hanging rails' },
  rules: {
    clearanceMm: {
      topDrop: 60,
      endCutShort: 4,
      side: 12,
    },
    boardThicknessMm: { min: 16, max: 25, standard: [18, 25] },
    minCarcassDepthMm: 530,
    frontFacingMm: { minWidth: 550, minDepth: 350 },
    // 1.2 m between its end supports under shirts and jackets; 0.9 m under coats and long dresses, which weigh
    // 18 kg a metre of rail (possessions.ts) and bow a longer one.
    maxSpanMm: 1200,
    heavySpan: { fromKgPerMetre: 16, maxSpanMm: 900 },
    costEur: 6,
  },
  drilling: [],
  fixings: [],
  assembly: {
    stage: 'inside',
    tools: ['hand'],
    cue: 'Rest in its end supports',
    requires: ['back'],
    phase: 'after-place',
    approachFrom: [0, 0, 1],
    instructions: {
      title: 'Drop the hanging rails into their end supports',
      summary: 'Cut the oval hanging rail 4 mm shorter than the bay width and drop it into the two end flanges.',
      place: 'Lower each rail into its left and right end supports.',
    },
  },
  display: {
    model3d: {
      family: 'rail-tube',
      primitives: [{ shape: 'cylinder', sizeMm: [25, 600, 25], offsetMm: [0, 0, 0], axis: 'x', lod: 'all' }],
      approachVector: [0, 0, 1],
    },
    drawingMark: {
      symbol: 'rail-bar',
      label: 'Hanging rail',
    },
    listLine: {
      label: 'Hanging rail, oval',
      unit: 'pc',
      defaultSpec: 'cut 4 mm under clear bay width',
    },
    make: { icon: 'M3 10h18v4H3z', name: 'Hanging rail' },
  },
  source: 'Oval hanging rail 60 mm below top board, 530 mm minimum clear hanging depth, 1200 mm max span (900 mm for heavy coats) — common practice; check the maker\'s template.',
} satisfies HardwareEntry);

/**
 * Rail end support flange/socket mounted to the carcass side or partition.
 */
export const RAIL_SUPPORT_ENTRY = {
  key: 'support',
  category: 'support',
  name: 'Rail end support',
  unit: 'pc',
  mountsOn: ['side', 'partition'],
  sizesMm: [40],
  variants: [{ key: 'rail-end-support', name: 'Rail end support', sizeLabel: 'for oval rail' }],
  defaultVariant: 'rail-end-support',
  variantChoice: 'parts',
  rules: {
    clearanceMm: { topDrop: 60 },
    boardThicknessMm: { min: 16, max: 25, standard: [18, 25] },
    costEur: 1.5,
  },
  drilling: [],
  fixings: [
    {
      target: 'side',
      fromFace: 'inside',
      fastenerKind: 'screw',
      size: '3.5 × 16',
      qtyPerUnit: 2,
    },
  ],
  assembly: {
    stage: 'inside',
    tools: ['pozidriv'],
    cue: 'Screw onto the side panel',
    requires: ['back'],
    phase: 'after-place',
    approachFrom: [0, 0, 1],
    instructions: {
      title: 'Fit the rail end supports',
      summary: 'Fix an end support flange on each side of the bay 60 mm below the top board.',
      fix: 'Fasten each end support level with the opposite side of the bay.',
    },
  },
  display: {
    model3d: {
      family: 'rail-support',
      primitives: [{ shape: 'disc', sizeMm: [40, 4, 40], offsetMm: [0, 0, 0], axis: 'x', lod: 'all' }],
      approachVector: [0, 0, 1],
    },
    drawingMark: {
      symbol: 'rail-bar',
      label: 'Rail support',
    },
    listLine: {
      label: 'Rail end support',
      unit: 'pc',
      defaultSpec: 'for oval rail',
    },
    make: { icon: 'M8 6v8a4 4 0 0 0 8 0V6', name: 'Rail support' },
  },
  source: RAIL_ENTRY.source,
} satisfies HardwareEntry;

/**
 * System 32 plug-in shelf support pin (Ø5 × 16 mm steel pin in 5 × 10 mm blind holes on the 37 mm line).
 */
export const SHELF_PIN_ENTRY = withOwnProducts({
  key: 'pin',
  category: 'support',
  name: 'Shelf support',
  unit: 'pc',
  mountsOn: ['side', 'partition', 'shelf'],
  sizesMm: [5],
  variants: [{ key: 'shelf-pin', name: 'Shelf support', sizeLabel: 'Ø5 mm plug-in pin' }],
  defaultVariant: 'shelf-pin',
  variantChoice: 'alternatives',
  collection: { key: 'shelf-supports', label: 'Shelf supports' },
  rules: {
    clearanceMm: { frontSetback: 37 },
    boardThicknessMm: { min: 16, max: 25, standard: [18, 25] },
    maxSpanMm: { 18: 800, 25: 1000 },
    systemLineMm: 37,
    pitchMm: 32,
    costEur: 0.1,
  },
  drilling: [
    {
      reference: 'system32',
      lineMm: 37,
      pitchMm: 32,
      face: 'inside',
      kind: 'pin',
      dMm: 5,
      depthMm: 10,
      stationsMm: [-64, -32, 0, 32, 64],
    },
  ],
  fixings: [
    {
      target: 'side',
      fromFace: 'inside',
      fastenerKind: 'pin',
      size: 'Ø5 × 16',
      qtyPerUnit: 1,
      pilotHole: { kind: 'pin', dMm: 5, depthMm: 10 },
    },
  ],
  assembly: {
    stage: 'inside',
    tools: ['hand'],
    cue: 'Push into its hole',
    requires: ['back'],
    phase: 'before-place',
    fittedFirst: true,
    approachFrom: [1, 0, 0],
    instructions: {
      title: 'Push in the shelf support pins',
      summary: 'Push four Ø5 mm shelf support pins into matching System 32 holes before lowering each adjustable shelf.',
      drill: 'Drill 5-hole vertical adjustment rows (Ø5 × 10 mm at 32 mm pitch) on the front and rear 37 mm System 32 lines.',
      place: 'Push four shelf pins home at the chosen height for each adjustable shelf.',
    },
  },
  display: {
    model3d: {
      family: 'shelf-pin',
      primitives: [{ shape: 'cylinder', sizeMm: [5, 16, 5], offsetMm: [0, -2.5, 0], axis: 'y', lod: 'all' }],
      approachVector: [1, 0, 0],
    },
    drawingMark: {
      symbol: 'pin-tick',
      label: 'Shelf pin',
    },
    listLine: {
      label: 'Shelf support',
      unit: 'pc',
      defaultSpec: 'Ø5 mm plug-in pin',
    },
    make: { icon: 'M9 6h6v5H9zM12 11v8', name: 'Shelf pin' },
  },
  source: 'System 32 Ø5 × 10 mm shelf pin rows on 37 mm setback lines; max shelf span 800 mm for 18 mm board, 1000 mm for 25 mm board — common practice; check the maker\'s template.',
} satisfies HardwareEntry);
