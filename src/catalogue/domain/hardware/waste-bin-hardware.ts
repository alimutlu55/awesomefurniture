import type { HardwareEntry, HardwareVariantSpec, SetSizeGeometry } from './hardware-types';

/** 19% German VAT, which the shop prices below include: a hardware price is before VAT. */
const beforeVat = (eur: number) => Math.round(eur / 1.19 * 100) / 100;
/** What a list writes of it: the cabinet's width, its own height, all it holds and each bin: "600 × 545 mm, 90.5 l (38 + 38 + 12 + 2.5)". */
const sizeLabel = ({ cabinetMm, heightMm, binsL }: SetSizeGeometry) => {
  const each = binsL.flat(), all = Math.round(each.reduce((sum, l) => sum + l, 0) * 10) / 10;
  return `${cabinetMm} × ${heightMm} mm, ${all} l (${each.join(' + ')})`;
};
const row = (set: SetSizeGeometry, shopEur?: number): HardwareVariantSpec => ({
  key: `${set.heightMm}-${set.cabinetMm}`,
  name: `Waste bins for a ${set.cabinetMm / 10} cm cabinet`,
  sizeLabel: sizeLabel(set),
  set, ...(shopEur === undefined ? {} : { priceEur: beforeVat(shopEur) }),
});

/**
 * Waste bins on a pull-out frame, bought whole: THE ONE TABLE of the sets there are. Which cabinet takes which set, the
 * fitting's narrowest and widest opening, its least depth and height, its bins and its weight are all read from here.
 *
 * Tall sets, 545 mm: Hailo AS Euro Cargo. Low sets, 370 mm: Hailo AS Cargo, and for a 40 cm cabinet, which that line
 * leaves out, Vauth-Sagel VS ENVI Space Pro. Widths, depths, heights, litres and prices with VAT (December 2026) are those of
 *   https://hafelethailand.com/wp-content/uploads/2026/08/Hailo-2026.pdf and
 *   https://www.moebelplus.de/hailo-as-euro-cargo-<cabinet>-<article>-einbau-abfallsammler.html (3619421, 3619471, 3619531,
 *   3619621), https://www.moebelplus.de/hailo-as-cargo-<cabinet>-<article>-einbau-abfallsammler.html (3610811, 3610821, 3610851);
 *   https://allhandlesandpulls.co.uk/envi-space-400-2-wastesorting.html (its depth and sides; its price is published in
 *   pounds only, so the entry's `costEur` stands in).
 * No set for an 80 cm cabinet is here: no page gives its bins or its inside width.
 */
const SETS: readonly HardwareVariantSpec[] = [
  row({ cabinetMm: 400, insideMm: { min: 362, max: 368 }, depthMm: 528, insideDepthMm: 528, heightMm: 545, binsL: [[38, 7]] }, 189.90),
  row({ cabinetMm: 450, insideMm: { min: 412, max: 418 }, depthMm: 528, insideDepthMm: 528, heightMm: 545, binsL: [[38, 38]] }, 188.80),
  row({ cabinetMm: 500, insideMm: { min: 462, max: 468 }, depthMm: 528, insideDepthMm: 528, heightMm: 545, binsL: [[38, 38]] }, 198.90),
  row({ cabinetMm: 600, insideMm: { min: 562, max: 568 }, depthMm: 528, insideDepthMm: 528, heightMm: 545, binsL: [[38, 38], [12, 2.5]], liddedL: 12 }, 209.90),
  row({ cabinetMm: 400, insideMm: { min: 362, max: 368 }, depthMm: 464, insideDepthMm: 470, heightMm: 370, binsL: [[10], [10]] }),
  row({ cabinetMm: 450, insideMm: { min: 412, max: 418 }, depthMm: 434, insideDepthMm: 450, heightMm: 370, binsL: [[21, 17]] }, 174.90),
  row({ cabinetMm: 500, insideMm: { min: 462, max: 468 }, depthMm: 434, insideDepthMm: 450, heightMm: 370, binsL: [[28, 17]] }, 178.90),
  row({ cabinetMm: 600, insideMm: { min: 562, max: 568 }, depthMm: 434, insideDepthMm: 450, heightMm: 370, binsL: [[28], [13, 13]] }, 193.40),
];

/** The least of a size over the sets, centimetres. */
const least = (of: (set: SetSizeGeometry) => number) => Math.min(...SETS.map(v => of(v.set!))) / 10;
/** The narrowest and widest opening any of them goes in, the shallowest piece and the lowest opening: the fitting's own
 * limits (fittings.ts `bins`). Which goes in between them is fitting-sets.ts's to say. Centimetres. */
export const WASTE_BIN_ROOM = {
  fits: { minWidth: least(s => s.insideMm.min), maxWidth: -least(s => -s.insideMm.max), minDepth: least(s => s.insideDepthMm) },
  height: least(s => s.heightMm),
} as const;

/** Waste bins on a pull-out frame: a steel frame on runners of its own, screwed to the cabinet's sides, its front fixed to it. */
export const WASTE_BINS_ENTRY: HardwareEntry = {
  key: 'wasteBins',
  category: 'runner',
  name: 'Waste bins on a pull-out frame',
  unit: 'set',
  mountsOn: ['side', 'partition', 'front'],
  sizesMm: [...new Set(SETS.map(v => v.set!.cabinetMm))],
  variants: SETS,
  defaultVariant: '545-600',
  variantChoice: 'sizes',
  rules: {
    clearanceMm: { side: 12.5 },
    // As the other sets screwed to a cabinet's sides; what its boards may leave between them is the table's inside width.
    boardThicknessMm: { min: 16, max: 25, standard: [16, 18, 19] },
    minCarcassDepthMm: Math.min(...SETS.map(v => v.set!.insideDepthMm)),
    // The 40 cm low set, the one with no price in euros: about what the low sets beside it cost, to confirm with a workshop.
    costEur: 150,
    // The tall line: 110 lb, https://s3.amazonaws.com/s3-absupply-net/pdf/hafele/503-70-555-pdf-3-22.pdf. No page gives the
    // low sets' load: they hold less, and the same figure stands for them, to confirm with a workshop.
    ratedLoadKg: 49.8,
  },
  // No page gives its hole positions: it is screwed on with the maker's template.
  drilling: [],
  // Counted as the other sets on side runners are; how many the maker asks for is to confirm with a workshop.
  fixings: [{ target: 'side', fromFace: 'inside', fastenerKind: 'screw', size: '4 × 16', qtyPerUnit: 4 }],
  motion: { kind: 'slide', axis: 'z', travelRatio: 1 },
  assembly: {
    stage: 'inside',
    tools: ['pozidriv'],
    cue: 'Screw the frame to both sides',
    requires: ['back'],
    phase: 'after-place',
    approachFrom: [0, 0, 1],
    instructions: {
      title: 'Mount the waste bins',
      summary: 'Screw the frame to both sides with the maker\'s template, fix the front to the frame, then set the bins in it.',
    },
  },
  display: {
    model3d: {
      family: 'runner-telescope',
      primitives: [
        { shape: 'box', sizeMm: [530, 20, 500], offsetMm: [0, 0, 0], axis: 'z', lod: 'all' },
        { shape: 'box', sizeMm: [380, 440, 210], offsetMm: [-70, 240, 120], axis: 'z', lod: 'all' },
        { shape: 'box', sizeMm: [380, 440, 210], offsetMm: [-70, 240, -100], axis: 'z', lod: 'all' },
        { shape: 'box', sizeMm: [130, 300, 210], offsetMm: [195, 170, 120], axis: 'z', lod: 'make' },
      ],
      approachVector: [0, 0, 1],
    },
    drawingMark: { symbol: 'runner-dashed', strokeDash: [4, 3], label: 'Waste bins' },
    listLine: { label: 'Waste bins on a pull-out frame', unit: 'set', defaultSpec: 'on its own soft-close runners' },
  },
  source: 'Makers\' pages for Hailo AS Euro Cargo and AS Cargo and Vauth-Sagel VS ENVI Space Pro (addresses in waste-bin-hardware.ts); check the maker\'s template.',
};
