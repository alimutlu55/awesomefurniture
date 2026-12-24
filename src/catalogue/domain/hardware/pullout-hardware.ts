import type { HardwareEntry } from './hardware-types';
import { withOwnProducts } from './own-product-fields';
import type { PullOutSlides } from './runner-geometry';

/** The slides a pull-out bought whole comes on (a laundry basket, a wire basket, a trouser rack): its maker's, never the
 * runners the piece's drawers have. Usual ones: full extension, 12.5 mm wide each. */
export const SET_SLIDES: PullOutSlides & { readonly sideMm: number } = {
  lengths: [250, 270, 300, 350, 400, 450, 500, 550, 600].map(lengthMm => ({ lengthMm })), depthBeyondMm: 10, opens: 1, sideMm: 12.5,
};

/**
 * Counterbalanced pull-down wardrobe lift rail mechanism.
 */
export const PULL_DOWN_RAIL_ENTRY = withOwnProducts({
  key: 'pullDownRail',
  category: 'lift',
  name: 'Pull-down rail mechanism',
  unit: 'set',
  mountsOn: ['side', 'partition'],
  sizesMm: [600, 800, 1000],
  variants: [{ key: 'pull-down-rail', name: 'Pull-down rail mechanism', sizeLabel: 'telescopic, damped return', loadKg: 12 }],
  defaultVariant: 'pull-down-rail',
  variantChoice: 'alternatives',
  collection: { key: 'pull-down-rails', label: 'Pull-down rails' },
  rules: {
    clearanceMm: { topDrop: 60, side: 40 },
    boardThicknessMm: { min: 18, max: 25, standard: [18, 25] },
    minCarcassDepthMm: 530,
    maxSpanMm: 1000,
    costEur: 95, ratedLoadKg: 12, // lifts are sold by the load they lift; 12 kg is common for the standard size
  },
  drilling: [
    {
      reference: 'system32',
      lineMm: 37,
      pitchMm: 32,
      face: 'inside',
      kind: 'screw',
      dMm: 5,
      depthMm: 12,
    },
  ],
  fixings: [
    {
      target: 'side',
      fromFace: 'inside',
      fastenerKind: 'screw',
      size: '5 × 16 Euro screw',
      qtyPerUnit: 8,
    },
  ],
  motion: {
    kind: 'lift',
    axis: 'x',
    maxAngleDeg: 85,
  },
  assembly: {
    stage: 'inside',
    tools: ['pozidriv'],
    cue: 'Screw onto both sides',
    requires: ['back'],
    phase: 'after-place',
    approachFrom: [0, 0, 1],
    instructions: {
      title: 'Mount the pull-down wardrobe lift',
      summary: 'Screw the left and right damped pivot housings to the uprights and adjust the telescopic crossbar.',
    },
  },
  display: {
    model3d: {
      family: 'lift-stay',
      primitives: [
        { shape: 'box', sizeMm: [18, 450, 20], offsetMm: [0, -200, 10], axis: 'y', lod: 'all' },
        { shape: 'cylinder', sizeMm: [12, 650, 12], offsetMm: [0, -325, 230], axis: 'y', lod: 'all' },
      ],
      approachVector: [0, 0, 1],
    },
    drawingMark: {
      symbol: 'lift-arc',
      strokeDash: [5, 3],
      label: 'Pull-down lift',
    },
    listLine: {
      label: 'Pull-down rail mechanism',
      unit: 'set',
      defaultSpec: 'telescopic, damped return',
    },
    make: { icon: 'M4 6h16M6 6v9a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3V6', name: 'Pull-down rail' },
  },
  source: 'Counterbalanced wardrobe lift on System 32 side housings — common practice; check the maker\'s template.',
} satisfies HardwareEntry);

/**
 * Pull-out trouser rack on side-mounted full-extension slides.
 */
export const TROUSER_RACK_ENTRY = withOwnProducts({
  key: 'trouserRack',
  category: 'runner',
  name: 'Trouser pull-out rack',
  unit: 'set',
  mountsOn: ['side', 'partition'],
  sizesMm: [450, 500],
  variants: [{ key: 'trouser-rack', name: 'Trouser pull-out rack', sizeLabel: 'on full-extension runners' }],
  defaultVariant: 'trouser-rack',
  variantChoice: 'alternatives',
  collection: { key: 'trouser-racks', label: 'Trouser racks' },
  rules: {
    clearanceMm: { side: 25, frontSetback: 37, topDrop: 70 },
    boardThicknessMm: { min: 16, max: 25, standard: [18, 25] },
    minCarcassDepthMm: 480,
    costEur: 65,
  },
  drilling: [
    {
      reference: 'system32',
      lineMm: 37,
      pitchMm: 32,
      face: 'inside',
      kind: 'runner',
      dMm: 5,
      depthMm: 12,
    },
  ],
  fixings: [
    {
      target: 'side',
      fromFace: 'inside',
      fastenerKind: 'screw',
      size: '4 × 16',
      qtyPerUnit: 4,
    },
  ],
  motion: {
    kind: 'slide',
    axis: 'z',
    travelRatio: 0.7,
  },
  assembly: {
    stage: 'inside',
    tools: ['pozidriv'],
    cue: 'Screw the runners on, slide the rack in',
    requires: ['back'],
    phase: 'after-place',
    approachFrom: [0, 0, 1],
    instructions: {
      title: 'Mount the trouser pull-out rack',
      summary: 'Fix the side slides on the 37 mm System 32 line and clip the trouser frame onto the runners.',
    },
  },
  display: {
    model3d: {
      family: 'runner-telescope',
      primitives: [{ shape: 'box', sizeMm: [500, 15, 450], offsetMm: [0, 0, -10], axis: 'z', lod: 'all' }],
      approachVector: [0, 0, 1],
    },
    drawingMark: {
      symbol: 'runner-dashed',
      strokeDash: [4, 3],
      label: 'Trouser rack',
    },
    listLine: {
      label: 'Trouser pull-out rack',
      unit: 'set',
      defaultSpec: 'on full-extension runners',
    },
    make: { icon: 'M4 7h16M7 7v10M11 7v10M15 7v10M19 7v10', name: 'Trouser rack' },
  },
  source: 'Pull-out trouser frame on System 32 side runners — common practice; check the maker\'s template.',
} satisfies HardwareEntry);

/**
 * Pull-out wire basket on side-mounted runners.
 */
export const WIRE_BASKET_ENTRY = withOwnProducts({
  key: 'basket',
  category: 'runner',
  name: 'Pull-out wire basket on runners',
  unit: 'set',
  mountsOn: ['side', 'partition'],
  sizesMm: [400, 450, 500],
  variants: [{ key: 'pull-out-basket', name: 'Pull-out wire basket on runners', sizeLabel: 'with side runners' }],
  defaultVariant: 'pull-out-basket',
  variantChoice: 'alternatives',
  collection: { key: 'pull-out-baskets', label: 'Pull-out baskets' },
  rules: {
    clearanceMm: { side: 30, frontSetback: 37 },
    boardThicknessMm: { min: 16, max: 25, standard: [18, 25] },
    minCarcassDepthMm: 450,
    costEur: 45,
  },
  drilling: [
    {
      reference: 'system32',
      lineMm: 37,
      pitchMm: 32,
      face: 'inside',
      kind: 'runner',
      dMm: 5,
      depthMm: 12,
    },
  ],
  fixings: [
    {
      target: 'side',
      fromFace: 'inside',
      fastenerKind: 'screw',
      size: '4 × 16',
      qtyPerUnit: 4,
    },
  ],
  motion: {
    kind: 'slide',
    axis: 'z',
    travelRatio: 0.7,
  },
  assembly: {
    stage: 'inside',
    tools: ['pozidriv'],
    cue: 'Screw the runners on, slide the basket in',
    requires: ['back'],
    phase: 'after-place',
    approachFrom: [0, 0, 1],
    instructions: {
      title: 'Mount the pull-out wire basket',
      summary: 'Screw the basket roller slides to the uprights on the 37 mm line and drop the wire basket into its guides.',
    },
  },
  display: {
    model3d: {
      family: 'runner-telescope',
      primitives: [{ shape: 'box', sizeMm: [500, 180, 450], offsetMm: [0, 0, 0], axis: 'z', lod: 'all' }],
      approachVector: [0, 0, 1],
    },
    drawingMark: {
      symbol: 'runner-dashed',
      strokeDash: [4, 3],
      label: 'Wire basket',
    },
    listLine: {
      label: 'Pull-out wire basket on runners',
      unit: 'set',
      defaultSpec: 'with side runners',
    },
    make: { icon: 'M4 8h16l-2 10H6zM9 8v10M15 8v10', name: 'Pull-out basket' },
  },
  source: 'Pull-out wire basket on System 32 side runners — common practice; check the maker\'s template.',
} satisfies HardwareEntry);
