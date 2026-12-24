import type { FieldDescriptor } from '../construction/field-descriptors';
import type { HardwareEntry, HardwareVariantSpec } from './hardware-types';
import { LEG_FORMS, type LegFormKey } from './leg-shapes';
import { withOwnProducts, type OwnProductExtra } from './own-product-fields';

/** The heights our furniture legs come in, millimetres: the ones shops sell most (to confirm with a workshop). */
const HEIGHTS = [100, 150, 200] as const;
const NAMES: Readonly<Record<LegFormKey, string>> = { tapered: 'Tapered', turned: 'Turned', square: 'Square', slim: 'Slim metal', frame: 'Metal frame' };

/** One of our legs: its look, what one carries (kg) and what it costs (euros before VAT, one leg or one whole frame). */
const leg = (key: string, name: string, form: LegFormKey, loadKg: number, priceEur: number): HardwareVariantSpec =>
  ({ key, name, short: NAMES[form], sizeLabel: '150', loadKg, priceEur, leg: { form, heightsMm: HEIGHTS } });

const mm = (key: string, label: string, optional = false): FieldDescriptor => ({ kind: 'number', key, label, unit: 'mm', min: 50, max: 300, step: 1, ...(optional ? { optional } : {}) });
/** A business's own leg: which of the shapes it has, and the one to three heights it is sold in. */
const OWN_LEG: OwnProductExtra = {
  fields: [
    { kind: 'choice', key: 'form', label: 'What it looks like', from: { options: Object.entries(NAMES).map(([value, label]) => ({ value, label })) } },
    mm('heightMm', 'Height'), mm('secondHeightMm', 'Second height', true), mm('thirdHeightMm', 'Third height', true),
  ],
  build(values) {
    const heights = ['heightMm', 'secondHeightMm', 'thirdHeightMm'].flatMap(key => typeof values[key] === 'number' ? [values[key]] : []);
    return { leg: { form: values['form'] as LegFormKey, heightsMm: [...new Set(heights)].sort((a, b) => a - b) } };
  },
  check: () => [],
};

/**
 * The legs a person sees under a piece of furniture: tapered, turned, square or slim metal legs, each screwed to the base by
 * its plate, or a welded steel frame the whole piece stands on (leg-shapes.ts has their lines, make/leg-places.ts where they
 * stand). Apart from the adjustable leg hidden behind a plinth board (legs-brackets-hardware.ts).
 */
export const FURNITURE_LEG_ENTRY = withOwnProducts({
  key: 'furnitureLeg',
  category: 'leg',
  name: 'Furniture leg',
  unit: 'pc',
  mountsOn: ['base', 'floor'],
  sizesMm: HEIGHTS,
  variants: [
    // A straight beech leg Ø 50 × 150 mm carries 150 kg (bauhaus.at); one that leans is pushed over by its load, so 100 kg is
    // counted. To confirm with a workshop.
    leg('tapered-leg', 'Tapered leg', 'tapered', 100, 7),
    // Its neck and ankle are slimmer than the straight leg's: 100 kg, to confirm with a workshop.
    leg('turned-leg', 'Turned leg', 'turned', 100, 10),
    // A straight square wooden cabinet leg: 150 kg straight down (prettypegs.com, a slim ash one).
    leg('square-leg', 'Square leg', 'square', 150, 8),
    // Hettich's steel foot 49 × 49 × 150 mm carries 150 kg; this bar is slimmer and bends when knocked: 100 kg, to confirm
    // with a workshop.
    leg('slim-metal-leg', 'Slim metal leg', 'slim', 100, 6),
    // The whole frame, on its four corner legs: to confirm with a workshop.
    leg('metal-frame', 'Metal frame', 'frame', 300, 95),
  ],
  defaultVariant: 'tapered-leg',
  variantChoice: 'alternatives',
  collection: { key: 'furniture-legs', label: 'Furniture legs' },
  rules: {
    clearanceMm: {},
    boardThicknessMm: { min: 16, max: 38, standard: [18, 25] },
    ratedLoadKg: 100,
    costEur: 7,
  },
  drilling: [],
  fixings: [{ target: 'base', fromFace: 'bottom', fastenerKind: 'screw', size: '4 × 16', qtyPerUnit: 4 }],
  assembly: {
    stage: 'legs',
    tools: ['pozidriv'],
    cue: 'Screw on under the base',
    requires: [],
    phase: 'after-place',
    approachFrom: [0, -1, 0],
    minutes: 4,
    instructions: {
      title: 'Screw on the legs',
      summary: 'With the carcass still lying down, screw each leg to the base by its plate, leaning ones with the foot out to the corner.',
      fix: 'Set the leg or the frame where it is marked, a leaning leg with its foot out to the corner, and drive its screws up into the base. '
        + 'When the piece stands, a felt pad takes up the gap under a leg in the middle that does not reach the floor.',
    },
  },
  display: {
    model3d: { family: 'cabinet-leg', primitives: [{ shape: 'cylinder', sizeMm: [46, 150, 46], offsetMm: [0, 75, 0], axis: 'y', lod: 'all' }], approachVector: [0, -1, 0] },
    drawingMark: { symbol: 'leg-foot', label: 'Leg' },
    listLine: { label: 'Furniture leg', unit: 'pc', defaultSpec: '150' },
    make: { icon: 'M5 4h14v2H5zM8 6h7L13 21h-2z' },
  },
  source: 'Bought furniture legs with a screwed plate, 100, 150 and 200 mm, and a welded frame of 20 mm square steel tube: common retail practice; '
    + 'loads from bauhaus.at, shop.hettich.com and prettypegs.com where a leg of that kind has one.',
} satisfies HardwareEntry, OWN_LEG);

/** The leg's shape. Every product of the entry states one. */
export const legSpec = (product: HardwareVariantSpec) => product.leg!;
export const legForm = (product: HardwareVariantSpec) => LEG_FORMS[legSpec(product).form];
