import type { FieldProblem } from '../construction/field-descriptors';
import type { HardwareEntry, HardwareVariantSpec } from './hardware-types';

const CENTRES = [96, 128, 160, 192, 320] as const;

const HANDLE_VARIANTS: readonly HardwareVariantSpec[] = [
  { key: 'bar', name: 'Bar handle', sizeLabel: '128 mm', sizesMm: CENTRES, fixing: 'through', projectionMm: 30 },
  { key: 'knob', name: 'Knob', sizeLabel: 'single', sizesMm: [], fixing: 'single', projectionMm: 28 },
  { key: 'edge', name: 'Edge pull', sizeLabel: '128 mm', sizesMm: CENTRES, fixing: 'back', projectionMm: 15 },
  { key: 'recessed', name: 'Recessed pull', sizeLabel: '128 mm', sizesMm: [96, 128, 160, 192], fixing: 'none', projectionMm: 0 },
  { key: 'profile', name: 'Profile pull', sizeLabel: 'full', sizesMm: [], fullSpan: true, fixing: 'none', projectionMm: 0 },
  { key: 'full', name: 'Full-height bar', sizeLabel: 'full', sizesMm: [], fullSpan: true, fixing: 'through', projectionMm: 30 },
  { key: 'bridge', name: 'Bridge pull', sizeLabel: '128 mm', sizesMm: CENTRES, fixing: 'through', projectionMm: 32 },
  { key: 'bow', name: 'Bow pull', sizeLabel: '128 mm', sizesMm: [96, 128, 160, 192], fixing: 'through', projectionMm: 30 },
  { key: 'tbar', name: 'T-bar knob', sizeLabel: 'single', sizesMm: [], fixing: 'single', projectionMm: 32 },
];

/** How a metal takes light: its look in 3D (roughness and metalness). A rendering property, fixed by the platform (B82). */
export const FINISH_SHEENS = [
  { value: 'matte', label: 'Matte' }, { value: 'satin', label: 'Satin' }, { value: 'polished', label: 'Polished' },
] as const;
export type FinishSheen = typeof FINISH_SHEENS[number]['value'];

/** A metal finish: a handle's, or the fittings' inside (accessory finishes). A business adds its own (B82). */
export interface MetalFinishDef {
  readonly key: string;
  readonly name: string;
  /** An own finish's product code. */
  readonly code?: string | undefined;
  /** Its colour in 3D and on its swatch. */
  readonly colour: string;
  readonly sheen: FinishSheen;
  /** A picture for the picker; absent: a dot in its colour. */
  readonly swatch?: string | undefined;
}

/** A handle finish; on a sliding leaf, also the colour of its aluminium frame (absent: `#242426`). */
export interface HandleFinishDef extends MetalFinishDef {
  readonly frameColour?: string | undefined;
}

/** Handle finishes, and how the 3D view draws each. Push-to-open has no handle at all: a latch opens the front. */
export const HANDLE_FINISH_CATALOG: readonly HandleFinishDef[] = [
  { key: 'matte_black', name: 'Matte black', colour: '#242426', sheen: 'matte' },
  { key: 'brushed_brass', name: 'Brushed brass', colour: '#b99a57', sheen: 'satin' },
  { key: 'anodized_champagne', name: 'Anodized champagne', colour: '#c2b69c', sheen: 'satin', frameColour: '#c2b69c' },
  { key: 'handleless_tip_on', name: 'Handleless · push-to-open', colour: '#242426', sheen: 'satin' },
  { key: 'satin_nickel', name: 'Satin nickel', colour: '#b7b6af', sheen: 'satin', frameColour: '#b7b6af' },
  { key: 'dark_bronze', name: 'Dark bronze', colour: '#66483a', sheen: 'satin', frameColour: '#66483a' },
];

/** The door handle's height from the floor when the piece saves none (the handleHeight parameter's fallback), and a
 * kitchen unit's always. Millimetres. */
export const HANDLE_HEIGHT_MM = 1000;

/**
 * Cabinet handles, including full-span pulls and single-screw knobs.
 * All dimensions in millimetres (mm).
 */
export const HANDLE_ENTRY = {
  key: 'handle',
  category: 'handle',
  name: 'Handle',
  unit: 'pc',
  mountsOn: ['door', 'front'],
  sizesMm: CENTRES,
  defaultVariant: 'bar',
  variantChoice: 'alternatives',
  itemsIn: 'handles',
  variants: HANDLE_VARIANTS,
  ownVariant: {
    fields: [
      { kind: 'choice', key: 'role', label: 'Role', from: { options: HANDLE_VARIANTS.map(v => ({ value: v.key, label: v.name })) } },
      { kind: 'choice', key: 'sizes', label: 'Sizes', multiple: true, optional: true, from: { options: CENTRES.map(c => ({ value: String(c), label: `${c} mm` })) } },
      { kind: 'number', key: 'projectionMm', label: 'Projection', unit: 'mm', min: 0, max: 60, step: 1 },
    ],
    build(values, id, { asset }) {
      const role = values['role'] as string;
      const platform = HANDLE_VARIANTS.find(v => v.key === role)!;
      const sizesMm = Array.isArray(values['sizes']) ? (values['sizes'] as string[]).map(Number).sort((a, b) => a - b) : [];
      const picture = values['picture'] as string | undefined;
      return {
        key: id,
        role,
        name: values['name'] as string,
        code: values['code'] as string,
        supplier: values['supplier'] as string,
        ...(picture ? { picture: asset(picture) } : {}),
        sizeLabel: platform.fullSpan ? 'full' : sizesMm.length ? `${sizesMm[0]} mm` : platform.sizeLabel,
        sizesMm,
        ...(platform.fullSpan ? { fullSpan: true } : {}),
        ...(platform.fixing ? { fixing: platform.fixing } : {}),
        projectionMm: values['projectionMm'] as number,
      };
    },
    check(variant) {
      const problems: FieldProblem[] = [];
      const rule = 'handle rules';
      const platform = HANDLE_VARIANTS.find(v => v.key === variant.role);
      const allowed = platform?.sizesMm ?? [];
      const sizes = variant.sizesMm ?? [];
      if (allowed.length === 0 && sizes.length > 0) {
        problems.push({ path: 'sizes', message: `${platform?.name ?? variant.role} takes no centre sizes (${rule})` });
      } else if (allowed.length > 0 && sizes.length === 0) {
        problems.push({ path: 'sizes', message: `${platform?.name ?? variant.role} requires at least one size from ${allowed.join(', ')} mm (${rule})` });
      } else if (allowed.length > 0 && sizes.some(s => !allowed.includes(s))) {
        problems.push({ path: 'sizes', message: `sizes must be among ${allowed.join(', ')} mm for ${platform?.name ?? variant.role} (${rule})` });
      }
      if (platform?.projectionMm === 0 && (variant.projectionMm ?? 0) > 0) {
        problems.push({ path: 'projectionMm', message: `${platform.name} sits flush in the front and must have 0 mm projection (${rule})` });
      }
      return problems;
    },
  },
  rules: {
    clearanceMm: {
      side: 40,
      topDrop: 60,
      endCutShort: 100,
      edgeLip: 1.5,
    },
    boardThicknessMm: { min: 16, max: 28, standard: [16, 18, 19, 22] },
    edgeInsetMm: 40,
    exclusions: [
      {
        material: 'glass',
        forbidsHoles: true,
        reason: 'Do not drill handle screw holes through tempered glass leaves.',
      },
    ],
    costEur: 6,
  },
  drilling: [
    {
      reference: 'centre',
      lineMm: 40,
      face: 'front',
      kind: 'handle',
      dMm: 5,
      depthMm: 0,
      through: true,
    },
    {
      reference: 'front-edge',
      lineMm: 10,
      face: 'back',
      kind: 'handle',
      dMm: 2,
      depthMm: 10,
    },
  ],
  fixings: [
    {
      target: 'door',
      fromFace: 'back',
      fastenerKind: 'screw',
      size: 'M4 × 25',
      qtyPerUnit: 2,
      pilotHole: { kind: 'handle', dMm: 5, depthMm: 0 },
    },
    {
      target: 'front',
      fromFace: 'back',
      fastenerKind: 'screw',
      size: '3.5 × 15',
      qtyPerUnit: 2,
      // A pilot the 3.5 mm screw's thread still bites in.
      pilotHole: { kind: 'handle', dMm: 2, depthMm: 10 },
    },
  ],
  assembly: {
    stage: 'doors',
    tools: ['pozidriv'],
    cue: 'Screw on from behind',
    requires: ['fronts', 'doors'],
    phase: 'after-place',
    approachFrom: [0, 0, 1],
    instructions: {
      title: 'Fit the handles',
      summary: 'Fasten each handle through its Ø5 mm clearance holes or screw edge pulls into the back of the front.',
      drill: 'Drill Ø5 mm through-holes at the handle centre-to-centre spacing (or Ø4 × 10 mm back pilot holes for edge pulls).',
      place: 'Align the handle posts on the front face or top/side edge.',
      fix: 'Drive the M4 handle machine screws from the inside face of the door or drawer front.',
    },
  },
  display: {
    model3d: {
      family: 'handle',
      primitives: [
        { shape: 'cylinder', sizeMm: [12, 160, 12], offsetMm: [0, 0, 24], axis: 'y', lod: 'all' },
        { shape: 'cylinder', sizeMm: [8.4, 24, 8.4], offsetMm: [0, -64, 12], axis: 'z', lod: 'all' },
        { shape: 'cylinder', sizeMm: [8.4, 24, 8.4], offsetMm: [0, 64, 12], axis: 'z', lod: 'all' },
      ],
      approachVector: [0, 0, 1],
    },
    drawingMark: {
      symbol: 'handle-bar',
      label: 'Handle',
    },
    listLine: {
      label: 'Handle',
      unit: 'pc',
      defaultSpec: 'Bar handle 128 mm · brushed brass',
    },
    make: { icon: 'M5 9h14M7 9v6M17 9v6' },
  },
  source: 'common practice; check the maker\'s template',
} satisfies HardwareEntry;

/**
 * Push-to-open latch for handleless fronts (`handleless_tip_on`).
 */
export const PUSH_TO_OPEN_ENTRY = {
  key: 'pushLatch',
  category: 'handle',
  name: 'Push-to-open mechanism',
  unit: 'pc',
  mountsOn: ['side', 'partition', 'top', 'base'],
  sizesMm: [10],
  variants: [{ key: 'push-latch', name: 'Push-to-open mechanism', sizeLabel: 'compatible with hinge/runner; 2mm shadow gaps' }],
  defaultVariant: 'push-latch',
  variantChoice: 'parts',
  rules: {
    clearanceMm: { reveal: 2, standoff: 3 },
    boardThicknessMm: { min: 16, max: 25, standard: [18, 25] },
    costEur: 10,
  },
  drilling: [],
  fixings: [
    {
      target: 'side',
      fromFace: 'inside',
      fastenerKind: 'screw',
      size: '3.5 × 15',
      qtyPerUnit: 2,
    },
  ],
  assembly: {
    stage: 'doors',
    tools: ['pozidriv'],
    cue: 'Screw on, then press to test',
    requires: ['carcass'],
    phase: 'after-place',
    approachFrom: [0, 0, 1],
    instructions: {
      title: 'Mount push-to-open latches',
      summary: 'Fix the push latch on the opening side opposite the hinges with a 2 mm trigger gap.',
    },
  },
  display: {
    model3d: {
      family: 'fastener',
      primitives: [{ shape: 'cylinder', sizeMm: [10, 50, 10], offsetMm: [0, 0, 0], axis: 'z', lod: 'all' }],
      approachVector: [0, 0, 1],
    },
    drawingMark: {
      symbol: 'handle-bar',
      label: 'Tip-on',
    },
    listLine: {
      label: 'Push-to-open mechanism',
      unit: 'pc',
      defaultSpec: 'compatible with hinge/runner; 2mm shadow gaps',
    },
    make: null,
  },
  source: HANDLE_ENTRY.source,
} satisfies HardwareEntry;
