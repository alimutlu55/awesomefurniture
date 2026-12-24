import type { FieldProblem } from '../construction/field-descriptors';
import type { HardwareEntry, HardwareVariantSpec } from './hardware-types';

const CUP = { d: 35, depth: 13, fromEdge: 22.5 } as const;
const HINGE_BOARD_LIMITS = { min: 16, max: 28, standard: [16, 18, 19, 22] } as const;
// Common concealed-hinge cup practice; check against the maker's datasheet.
const HINGE_CUP_LIMITS = { d: { min: 26, max: 40 }, rim: { min: 3, max: 7 }, behind: 3 } as const;

const HINGE_VARIANTS: readonly HardwareVariantSpec[] = [
  {
    key: 'standard',
    name: 'Concealed hinge, 110°',
    sizeLabel: '110°',
    angleDeg: 110,
    cup: CUP,
    use: 'Most doors',
    loadKg: 4,
  },
  {
    key: 'wide',
    name: 'Concealed hinge, 155°',
    sizeLabel: '155°',
    angleDeg: 155,
    cup: CUP,
    use: 'Door beside another cabinet',
    loadKg: 4,
  },
  {
    key: 'widest',
    name: 'Concealed hinge, 170°',
    sizeLabel: '170°',
    angleDeg: 170,
    cup: CUP,
    use: 'Door that must fold right back',
    loadKg: 4,
  },
  {
    key: 'zero',
    name: 'Zero-protrusion hinge, 155°',
    sizeLabel: '155° zero protrusion',
    angleDeg: 155,
    cup: CUP,
    use: 'Pull-outs behind the door',
    loadKg: 4,
  },
  {
    key: 'thick',
    name: 'Thick-door hinge, 95°',
    sizeLabel: '95° thick door',
    angleDeg: 95,
    cup: { d: 35, depth: 15, fromEdge: 22.5 },
    use: 'Doors thicker than 25 mm',
    loadKg: 5,
    // "Thicker than 25 mm" in whole millimetres, up to the entry's thickest door. Its minimum is where the thick-door rule
    // starts (hinge-rules.ts HINGE_RULES).
    boardThicknessMm: { min: 26, max: 28 },
  },
  {
    key: 'glass',
    name: 'Glass/mirror door hinge',
    sizeLabel: 'glass',
    angleDeg: 95,
    cup: null,
    use: 'Glass and mirror doors, clamped',
    loadKg: 3,
  },
  {
    key: 'corner',
    name: 'Blind-corner hinge, 95°',
    sizeLabel: '95° blind corner',
    angleDeg: 95,
    cup: CUP,
    use: 'A door beside a blind corner',
    loadKg: 4,
  },
];

/**
 * Concealed cabinet hinges (standard 110°, wide 155°, widest 170°, zero-protrusion 155°,
 * thick-door 95°, glass/mirror clamp 95°, blind-corner 95°). All dimensions in millimetres (mm).
 */
export const HINGE_ENTRY = {
  key: 'hinge',
  category: 'hinge',
  name: 'Concealed hinge, 110°',
  unit: 'pc',
  mountsOn: ['door', 'front', 'side', 'partition'],
  sizesMm: [35],
  defaultVariant: 'standard',
  variantChoice: 'alternatives',
  itemsIn: 'hinges',
  variants: HINGE_VARIANTS,
  ownVariant: {
    fields: [
      { kind: 'choice', key: 'role', label: 'Role', from: { options: HINGE_VARIANTS.map(v => ({ value: v.key, label: v.name })) } },
      { kind: 'number', key: 'angleDeg', label: 'Opening angle', unit: 'deg', min: 85, max: 175, step: 1 },
      { kind: 'number', key: 'loadKg', label: 'Load per hinge', unit: 'kg', min: 1, max: 20, step: 0.5 },
      { kind: 'choice', key: 'softClose', label: 'Soft close', from: { options: [
        { value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' },
      ] } },
      { kind: 'number', key: 'cupDiameterMm', label: 'Cup diameter', unit: 'mm', min: 1, max: 60, step: 1, optional: true },
      { kind: 'number', key: 'cupDepthMm', label: 'Cup depth', unit: 'mm', min: 1, max: 30, step: 0.5, optional: true },
      { kind: 'number', key: 'cupRimMm', label: 'Cup rim distance', unit: 'mm', min: 0, max: 20, step: 0.5, optional: true },
      { kind: 'number', key: 'boardMinMm', label: 'Minimum door thickness', unit: 'mm', min: 3, max: 60, step: 1 },
      { kind: 'number', key: 'boardMaxMm', label: 'Maximum door thickness', unit: 'mm', min: 3, max: 60, step: 1 },
    ],
    build(values, id, { asset }) {
      const role = values['role'] as string;
      const angleDeg = values['angleDeg'] as number;
      const cupD = values['cupDiameterMm'] as number | undefined;
      const cupDepth = values['cupDepthMm'] as number | undefined;
      const cupRim = values['cupRimMm'] as number | undefined;
      const hasCup = cupD !== undefined || cupDepth !== undefined || cupRim !== undefined;
      const allCup = cupD !== undefined && cupDepth !== undefined && cupRim !== undefined;
      const cup = !hasCup ? null : allCup
        ? { d: cupD, depth: cupDepth, fromEdge: cupD / 2 + cupRim }
        : { d: cupD ?? Number.NaN, depth: cupDepth ?? Number.NaN, fromEdge: Number.NaN };
      const picture = values['picture'] as string | undefined;
      const platform = HINGE_VARIANTS.find(v => v.key === role);
      return {
        key: id,
        role,
        name: values['name'] as string,
        code: values['code'] as string,
        supplier: values['supplier'] as string,
        ...(picture ? { picture: asset(picture) } : {}),
        sizeLabel: `${angleDeg}°`,
        angleDeg,
        cup,
        use: platform?.use ?? '',
        loadKg: values['loadKg'] as number,
        softClose: values['softClose'] === 'yes',
        boardThicknessMm: { min: values['boardMinMm'] as number, max: values['boardMaxMm'] as number },
      };
    },
    check(variant) {
      const problems: FieldProblem[] = [];
      const rule = 'concealed hinge rules';
      const isGlass = variant.role === 'glass';
      if (isGlass && variant.cup !== null) {
        problems.push({ path: 'cupDiameterMm', message: `a glass-role hinge takes no cup (${rule})` });
      } else if (!isGlass && variant.cup === null) {
        problems.push({ path: 'cupDiameterMm', message: `a cup diameter, depth and rim distance are required (${rule})` });
      } else if (!isGlass && variant.cup) {
        const { d, depth, fromEdge } = variant.cup;
        if (!Number.isFinite(d) || !Number.isFinite(depth) || !Number.isFinite(fromEdge)) {
          problems.push({ path: 'cupDiameterMm', message: `give all three cup values: diameter, depth and rim distance (${rule})` });
        } else {
          const rim = Number((fromEdge - d / 2).toPrecision(12));
          if (d < HINGE_CUP_LIMITS.d.min || d > HINGE_CUP_LIMITS.d.max) {
            problems.push({ path: 'cupDiameterMm', message: `the cup must be ${HINGE_CUP_LIMITS.d.min}–${HINGE_CUP_LIMITS.d.max} mm across (${rule})` });
          }
          if (rim < HINGE_CUP_LIMITS.rim.min || rim > HINGE_CUP_LIMITS.rim.max) {
            problems.push({ path: 'cupRimMm', message: `the cup rim must be ${HINGE_CUP_LIMITS.rim.min}–${HINGE_CUP_LIMITS.rim.max} mm from the edge (${rule})` });
          }
          if (variant.boardThicknessMm && (depth <= 0 || depth > variant.boardThicknessMm.min - HINGE_CUP_LIMITS.behind)) {
            problems.push({ path: 'cupDepthMm', message: `the cup must leave at least ${HINGE_CUP_LIMITS.behind} mm of door behind it (${rule})` });
          }
        }
      }
      if (variant.boardThicknessMm) {
        const { min, max } = variant.boardThicknessMm;
        if (min < HINGE_BOARD_LIMITS.min || min > HINGE_BOARD_LIMITS.max) {
          problems.push({ path: 'boardMinMm', message: `door thickness must be ${HINGE_BOARD_LIMITS.min}–${HINGE_BOARD_LIMITS.max} mm (${rule})` });
        }
        if (max < HINGE_BOARD_LIMITS.min || max > HINGE_BOARD_LIMITS.max) {
          problems.push({ path: 'boardMaxMm', message: `door thickness must be ${HINGE_BOARD_LIMITS.min}–${HINGE_BOARD_LIMITS.max} mm (${rule})` });
        }
        if (min > max) {
          problems.push({ path: 'boardMinMm', message: `minimum door thickness must not exceed maximum (${rule})` });
        }
      }
      return problems;
    },
  },
  rules: {
    clearanceMm: {
      frontSetback: 37,
      standoff: 12,
      reveal: 3,
      side: 100,
      // Half the mounting plate (about 50 mm long) and its arm, plus room to pass: a drawer behind the door slides past
      // the hinge on its side only clear of it (a flat-pack wardrobe's drawers go a hole higher with hinged doors).
      pullout: 30,
      bumper: 3,
      spacer: 26,
    },
    boardThicknessMm: HINGE_BOARD_LIMITS,
    cupMm: HINGE_CUP_LIMITS,
    maxLeafMm: { width: 600, height: 2400 },
    quantityByHeightMm: [
      [900, 2],
      [1600, 3],
      [2000, 4],
      [Infinity, 5],
    ],
    edgeInsetMm: 100,
    minEdgeInsetMm: 70,
    systemLineMm: 37,
    pitchMm: 32,
    exclusions: [
      {
        material: 'glass',
        forbidsHoles: true,
        fallbackVariant: 'glass',
        reason: 'Tempered glass cannot be bored for a 35 mm cup; use the glass-door clamp hinge.',
      },
    ],
    costEur: 4.5,
  },
  drilling: [
    {
      reference: 'front-edge',
      lineMm: 22.5,
      face: 'back',
      kind: 'cup',
      dMm: 35,
      depthMm: 13,
    },
  ],
  fixings: [
    // The cup is pressed into its 35 mm hole and held by a screw through each ear of its flange.
    {
      target: 'door',
      fromFace: 'back',
      fastenerKind: 'screw',
      size: '3.5 × 16',
      qtyPerUnit: 2,
    },
  ],
  motion: {
    kind: 'swing',
    axis: 'y',
    maxAngleDeg: 110,
    standoffMm: 12,
  },
  assembly: {
    stage: 'doors',
    tools: ['pozidriv'],
    cue: 'Press the cup in, screw it down',
    requires: ['inside', 'drawer-test'],
    phase: 'lying-before-place',
    adjustAxes: ['side', 'height', 'depth'],
    approachFrom: [0, 0, 1],
    instructions: {
      title: 'Press the hinge cups and hang the doors',
      summary: 'Press each 35 mm hinge cup square into the door back, clip the arms onto the mounting plates, and adjust 3-way.',
      drill: 'Bore Ø35 × 13 mm hinge cups centred 22.5 mm in from the hinge edge (none in glass).',
      place: 'Hold the door leaf in front of the cabinet and align each hinge arm with its mounting plate.',
      fix: 'Clip the hinges home and turn the side, height, and depth adjustment screws until all reveals are even.',
    },
  },
  display: {
    model3d: {
      family: 'hinge-cup',
      primitives: [
        { shape: 'cylinder', sizeMm: [35, 12, 35], offsetMm: [0, 6, 0], axis: 'y', lod: 'all' },
        { shape: 'box', sizeMm: [14, 40, 9], offsetMm: [0, -20, 0], axis: 'y', lod: 'all' },
      ],
      approachVector: [0, 0, 1],
    },
    drawingMark: {
      symbol: 'hinge-pivot',
      strokeDash: [6, 3],
      label: 'Hinge',
    },
    listLine: {
      label: 'Concealed hinge, 110°',
      unit: 'pc',
      defaultSpec: '35 mm cup',
    },
    make: { icon: 'M7 12a4 4 0 1 0 .01 0zM11 12h9M16 9v6', name: 'Hinge' },
  },
  source: 'common practice; check the maker\'s template',
} satisfies HardwareEntry;

/**
 * System 32 cruciform mounting plate for concealed hinges.
 */
export const PLATE_ENTRY = {
  key: 'plate',
  category: 'hinge',
  name: 'Mounting plate',
  unit: 'pc',
  mountsOn: ['side', 'partition'],
  sizesMm: [32],
  variants: [{ key: 'clip-plate', name: 'Mounting plate', sizeLabel: 'System 32 (37 mm line)' }],
  defaultVariant: 'clip-plate',
  variantChoice: 'parts',
  rules: {
    clearanceMm: { frontSetback: 37 },
    boardThicknessMm: { min: 16, max: 25, standard: [18, 25] },
    systemLineMm: 37,
    pitchMm: 32,
    costEur: 0.8,
  },
  drilling: [
    {
      reference: 'system32',
      lineMm: 37,
      pitchMm: 32,
      face: 'inside',
      kind: 'plate',
      dMm: 5,
      depthMm: 12,
      stationsMm: [-16, 16],
    },
  ],
  fixings: [
    {
      target: 'side',
      fromFace: 'inside',
      fastenerKind: 'screw',
      // A Euro screw: its 6.3 mm thread cuts into the 5 mm System 32 hole, and it stops short of the hole's 12 mm.
      size: 'Euro 6.3 × 11.5',
      qtyPerUnit: 2,
      pilotHole: { kind: 'plate', dMm: 5, depthMm: 12 },
    },
  ],
  assembly: {
    stage: 'doors',
    tools: ['pozidriv'],
    cue: 'Screw onto the side panel',
    requires: ['carcass', 'partitions'],
    phase: 'before-place',
    // Two Euro screws into holes already drilled: its hinge takes the adjusting time.
    minutes: 1.5,
    approachFrom: [1, 0, 0],
    instructions: {
      title: 'Fix the hinge mounting plates',
      summary: 'Screw the mounting plates to the side panels and partitions on the 37 mm System 32 line before hanging the doors.',
      drill: 'Drill paired Ø5 × 12 mm System 32 holes 32 mm apart, 37 mm back from the front edge.',
      place: 'Set each mounting plate over its two System 32 holes.',
      fix: 'Drive the two Ø5 × 12 mm Euro screws into each plate.',
    },
  },
  display: {
    model3d: {
      family: 'mounting-plate',
      primitives: [{ shape: 'box', sizeMm: [42, 6, 42], offsetMm: [0, -3, 0], axis: 'y', lod: 'all' }],
      approachVector: [1, 0, 0],
    },
    drawingMark: {
      symbol: 'hinge-pivot',
      label: 'Mounting plate',
    },
    listLine: {
      label: 'Mounting plate',
      unit: 'pc',
      defaultSpec: 'System 32 (37 mm line)',
    },
    make: { icon: 'M5 8h14v8H5zM9 12h.01M15 12h.01', name: 'Hinge plate' },
  },
  source: HINGE_ENTRY.source,
} satisfies HardwareEntry;
