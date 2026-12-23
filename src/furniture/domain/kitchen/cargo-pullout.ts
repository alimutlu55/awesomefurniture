import { CARGO_MECHANISM_ENTRY } from '../../../catalogue/domain/hardware/hardware-registry';
import { cargoTierOptions, cargoFrame, cargoMount, isTallCargo, cargoTierCount, cargoBasketWidth, cargoBasketDepth, cargoRunnerLength, cargoBracketCount, type CargoMount } from './cargo-sizes';

export interface Box3D {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
  readonly z0: number;
  readonly z1: number;
}

const CARGO_BRACKET_PRIM = CARGO_MECHANISM_ENTRY.display.model3d.primitives[0]!;
const CARGO_BRACKET_DRILL = CARGO_MECHANISM_ENTRY.drilling[1]!;

/** GTV Cargo Movix 150 / 200 side-mount manual specifications (centimetres unless noted), from `CARGO_MECHANISM_ENTRY`. */
export const CARGO_MOVIX_SPECS = {
  /** Vertical spacing between lower and upper slides: 374 mm (Manual Pages 2 & 3). */
  slideVerticalSpacing: (CARGO_MECHANISM_ENTRY.rules.pitchMm ?? 374) / 10,
  /** Lower slide minimum distance from cabinet interior bottom: *min 50 mm undermount / *35 mm ball-bearing (Page 2). */
  lowerSlideOffset: (CARGO_MECHANISM_ENTRY.rules.clearanceMm.bottomGap ?? 50) / 10,
  /** First slide screw hole setback from cabinet front edge: 45 mm undermount / 36 mm ball-bearing (Page 2). */
  slideFrontSetback: (CARGO_MECHANISM_ENTRY.rules.systemLineMm ?? 45) / 10,
  /** Span between front (2–3 pręt) and rear (16–17 pręt) slide brackets: 192 mm (Pages 2 & 3). */
  slideBracketSpan: (CARGO_MECHANISM_ENTRY.rules.maxSpacingMm ?? 192) / 10,
  /** Lower front fixing bracket height from bottom: *142 mm undermount / *106 mm ball-bearing (Page 2). */
  lowerFrontBracketOffset: (CARGO_MECHANISM_ENTRY.rules.edgeInsetMm ?? 142) / 10,
  /** Vertical spacing between lower and upper front fixing brackets: 374 mm (Page 2). */
  frontBracketSpacing: (CARGO_MECHANISM_ENTRY.rules.pitchMm ?? 374) / 10,
  /** Horizontal screw spacing on Mocowania frontu: 78 mm = ±3.9 cm (Pages 2 & 3). */
  frontBracketScrewSpacing: (CARGO_BRACKET_DRILL.pitchMm ?? 78) / 10,
  /** Front fixing bracket body dimensions: 103.5 × 36.5 mm (Page 3). */
  frontBracketWidth: CARGO_BRACKET_PRIM.sizeMm[0] / 10,
  frontBracketHeight: CARGO_BRACKET_PRIM.sizeMm[1] / 10,
  /** Maximum rated cargo load: 15 kg (Page 1). */
  maxLoadKg: CARGO_MECHANISM_ENTRY.variants?.[0]?.loadKg ?? 15,
  /** Nominal slide length 450 mm / full extension travel 430 mm (Pages 1 & 7). */
  nominalSlideMm: CARGO_MECHANISM_ENTRY.sizesMm[0] ?? 450,
  extensionTravelMm: 430,
} as const;

export interface CargoBasketTier {
  readonly index: number;
  readonly y: number;
  readonly base: Box3D;
  readonly rail: Box3D;
  readonly railHeight: number;
  /** Clip-on transverse wire divider (6. Separatory, Manual Pages 1 & 7). */
  readonly separator: Box3D;
}

export interface CargoSlideBracket {
  readonly level: 'bottom' | 'top';
  readonly position: 'front' | 'rear';
  readonly wire: '2-3' | '16-17';
  readonly box: Box3D;
  /** Position of the vertical M4 × 6 locking screw (3. Wkręty montażowe M4×6, Manual Page 4). */
  readonly screwAt: readonly [number, number, number];
}

export interface CargoBracket {
  readonly y: number;
  readonly at: readonly [number, number, number];
  readonly screws: readonly (readonly [number, number, number])[];
  readonly width: number;
  readonly height: number;
  readonly cover: string;
}

export interface CargoPulloutOptions {
  readonly tiers?: number | undefined;
  readonly basketStyle?: 'wire' | 'solid' | undefined;
  readonly mount?: CargoMount | undefined;
  readonly isTall?: boolean | undefined;
}

export interface CargoPullout {
  readonly isTall: boolean;
  readonly tiers: number;
  readonly basketStyle: 'wire' | 'solid';
  readonly mount: CargoMount;
  readonly basketW: number;
  readonly basketD: number;
  readonly maxLoadKg: number;
  readonly frame: {
    readonly uprights: readonly Box3D[];
    readonly crossbars: readonly Box3D[];
  };
  readonly runners: {
    readonly bottom: Box3D;
    readonly top?: Box3D | undefined;
    readonly length: number;
    /** The member of each runner screwed to the carcass, and the one that rides in it with the frame. */
    readonly still: readonly Box3D[];
    readonly moving: readonly Box3D[];
  };
  readonly slideBrackets: readonly CargoSlideBracket[];
  readonly baskets: readonly CargoBasketTier[];
  readonly separators: readonly Box3D[];
  readonly brackets: readonly CargoBracket[];
}

/** Only a cargo frame has baskets to count. */
export const hasBaskets = (item: { readonly k: string }): boolean => item.k === 'cargo';
/** Why a fitting cannot take this many baskets, or null: only a cargo frame has them, and only the counts made for
 * its height (cm). */
export function cargoTiersProblem(item: { k: string; h: number }, tiers: number): string | null {
  if (!hasBaskets(item)) return 'Only a cargo pull-out has baskets.';
  return cargoTierOptions(item.h).includes(tiers) ? null : 'A pull-out this high takes ' + cargoTierOptions(item.h).join(', ') + ' baskets.';
}

/** High-precision geometry of a kitchen cargo pull-out system following GTV Cargo Movix 150/200 manual. Centimetres. */
export function cargoPulloutGeometry(
  cx: number,
  y: number,
  sw: number,
  hh: number,
  d: number,
  options: CargoPulloutOptions = {}
): CargoPullout {
  const isTall = options.isTall ?? isTallCargo(hh);
  const tiers = cargoTierCount(hh, options.tiers, isTall);
  const basketStyle = options.basketStyle ?? 'wire';
  const mount = cargoMount(sw, options.mount);
  // Into the opening from the side panel the slides are screwed to; 0 for a frame standing on the base.
  const into = mount === 'left' ? 1 : mount === 'right' ? -1 : 0, slide = cargoFrame().slideMm / 10, face = cx - into * sw / 2;
  const basketW = cargoBasketWidth(sw);
  // The frame and its baskets stand in the middle of the room the slide leaves; the front stays centred on the opening.
  const bx = cx + into * slide / 2;
  const basketD = cargoBasketDepth(d);
  const length = cargoRunnerLength(d);
  const z1 = d - 3.5;
  const z0 = z1 - basketD;
  const runnerZ0 = z1 - length;

  // Front Fixing Bracket Heights (GTV Manual Page 2: lower at *142 mm, upper at +374 mm = 516 mm)
  const bracketCount = cargoBracketCount(hh);
  const bracketHeights: number[] = [];
  if (isTall) {
    if (bracketCount === 4) {
      bracketHeights.push(y + 8, y + hh * 0.38, y + hh * 0.68, y + hh - 8);
    } else {
      bracketHeights.push(y + 8, y + hh * 0.5, y + hh - 8);
    }
  } else if (hh >= 58) {
    const lowerY = y + CARGO_MOVIX_SPECS.lowerFrontBracketOffset;
    bracketHeights.push(lowerY, lowerY + CARGO_MOVIX_SPECS.frontBracketSpacing);
  } else {
    const span = Math.min(CARGO_MOVIX_SPECS.frontBracketSpacing, Math.max(12, hh - 12));
    const midY = y + hh / 2;
    bracketHeights.push(midY - span / 2, midY + span / 2);
  }

  // Slide Vertical Positions (GTV Manual Page 2: lower slide at min 50 mm, upper slide at +374 mm = 424 mm)
  const lowerSlideY = y + CARGO_MOVIX_SPECS.lowerSlideOffset;
  const upperSlideY = isTall
    ? y + hh - 2.7
    : Math.min(y + hh - 5, lowerSlideY + CARGO_MOVIX_SPECS.slideVerticalSpacing);

  // Frame construction
  const uprights: Box3D[] = [];
  const crossbars: Box3D[] = [];
  const frameTop = y + hh - 4;
  const frameBottom = y + 2.5;
  const postX = isTall || !into ? bx : face + into * (slide + 1.4);

  if (isTall) {
    // Tall larder pull-out: central rectangular steel ladder frame with longitudinal top/bottom guide rails
    const postW = 2.2;
    for (const side of [-1, 1]) {
      const px = bx + side * 2.8;
      uprights.push(
        { x0: px - postW / 2, x1: px + postW / 2, y0: frameBottom, y1: frameTop, z0: z0 + 1, z1: z0 + 3.2 },
        { x0: px - postW / 2, x1: px + postW / 2, y0: frameBottom, y1: frameTop, z0: z1 - 3.2, z1: z1 - 1 }
      );
    }
    crossbars.push(
      { x0: bx - 4, x1: bx + 4, y0: frameBottom, y1: frameBottom + 2.4, z0: z0 + 1, z1: z1 - 1 },
      { x0: bx - 4, x1: bx + 4, y0: frameTop - 2.4, y1: frameTop, z0: z0 + 1, z1: z1 - 1 }
    );
    for (const cy_ of [frameBottom + 2, y + hh * 0.38, y + hh * 0.68, frameTop - 2]) {
      crossbars.push(
        { x0: bx - 4, x1: bx + 4, y0: cy_ - 1, y1: cy_ + 1, z0: z0 + 1, z1: z0 + 3.2 }
      );
    }
    for (const by of bracketHeights) {
      crossbars.push(
        { x0: Math.min(cx, bx) - 2.2, x1: Math.max(cx, bx) + 2.2, y0: by - 1, y1: by + 1, z0: z1 - 3.2, z1: d - .5 }
      );
    }
  } else {
    // Base cargo pull-out: rigid steel chassis spanning full depth with direct bracket coupling arms
    uprights.push(
      { x0: postX - 1.2, x1: postX + 1.2, y0: frameBottom, y1: frameTop, z0: z0 + 1, z1: z0 + 3 },
      { x0: postX - 1.2, x1: postX + 1.2, y0: frameBottom, y1: frameTop, z0: z1 - 3.2, z1: z1 - 1.2 }
    );
    crossbars.push(
      { x0: postX - 1.4, x1: postX + 1.4, y0: frameBottom, y1: frameBottom + 2.2, z0: z0 + 1, z1: z1 - 0.8 },
      { x0: postX - 1.2, x1: postX + 1.2, y0: upperSlideY - 1.1, y1: upperSlideY + 1.1, z0: z0 + 1, z1: z1 - 0.8 },
      { x0: postX - 1.2, x1: postX + 1.2, y0: frameTop - 2, y1: frameTop, z0: z0 + 1, z1: z1 - 0.8 },
      // Rear basket support crossbars
      { x0: Math.min(postX, bx - basketW / 2), x1: Math.max(postX, bx + basketW / 2), y0: frameBottom + 1, y1: frameBottom + 2.8, z0: z0 + 1, z1: z0 + 3 },
      { x0: Math.min(postX, bx - basketW / 2), x1: Math.max(postX, bx + basketW / 2), y0: frameTop - 2.8, y1: frameTop - 1, z0: z0 + 1, z1: z0 + 3 }
    );
    // Front horizontal connector arms extending from the chassis upright directly into the door brackets
    for (const by of bracketHeights) {
      const minX = Math.min(postX, cx - 2.5);
      const maxX = Math.max(postX, cx + 2.5);
      crossbars.push(
        { x0: minX, x1: maxX, y0: by - 1.1, y1: by + 1.1, z0: z1 - 3.2, z1: z1 - 1.2 },
        { x0: cx - 2.2, x1: cx + 2.2, y0: by - 1.0, y1: by + 1.0, z0: z1 - 2.5, z1: d - .5 }
      );
    }
  }

  // 4 Clip-on Slide Brackets (4. Mocowanie do prowadnicy kulkowej / 7. Mocowanie do prowadnicy dolnego montażu)
  // Clipped onto 2–3 pręt (front) and 16–17 pręt (+192 mm rear) on both lower and upper slide levels, locked by M4 × 6 screws.
  const slideBrackets: CargoSlideBracket[] = [];
  const frontBracketZ = z1 - CARGO_MOVIX_SPECS.slideFrontSetback;
  const rearBracketZ = frontBracketZ - CARGO_MOVIX_SPECS.slideBracketSpan;
  // From the moving member of a side slide to the frame, or on the frame standing on the base.
  const [grip0, grip1] = into ? [face + into * slide, (isTall ? bx - into * 1.7 : postX - into * .2)] : [cx - 1.2, cx + 1.2];
  for (const [level, sy] of [['bottom', lowerSlideY], ['top', upperSlideY]] as const) {
    for (const [position, wire, sz] of [['front', '2-3', frontBracketZ], ['rear', '16-17', rearBracketZ]] as const) {
      const box: Box3D = {
        x0: Math.min(grip0, grip1),
        x1: Math.max(grip0, grip1),
        y0: sy - 0.6,
        y1: sy + 0.6,
        z0: sz - 1.6,
        z1: sz + 1.6,
      };
      slideBrackets.push({
        level,
        position,
        wire,
        box,
        screwAt: [(grip0 + grip1) / 2, sy + 0.6, sz] as const,
      });
      crossbars.push(box);
    }
  }

  // Runners, each two members: on the side panel, the lower slide at *min 50 mm and the upper 374 mm above it (Pages 2 & 3);
  // or under the frame on the base. A tall frame's upper guide hangs from the board over it.
  const along = { z0: runnerZ0, z1 }, under = { x0: bx - 3.5, x1: bx + 3.5, ...along };
  const side = (y_: number): Box3D => ({ x0: Math.min(face, face + into * slide), x1: Math.max(face, face + into * slide), y0: y_ - 1.5, y1: y_ + 1.5, ...along });
  const bottomRunner: Box3D = into ? side(lowerSlideY) : { ...under, y0: y, y1: frameBottom };
  const topRunner: Box3D | undefined = isTall ? { ...under, y0: frameTop, y1: y + hh } : into ? side(upperSlideY) : undefined;
  const still: Box3D[] = [], moving: Box3D[] = [];
  for (const r of topRunner ? [bottomRunner, topRunner] : [bottomRunner]) {
    const mid = (r.y0 + r.y1) / 2, line = face + into * slide / 2, upper = r.y0 === frameTop;
    if (into && !(isTall && upper)) {
      still.push({ ...r, x0: Math.min(face, line), x1: Math.max(face, line) });
      moving.push({ ...r, x0: Math.min(line, face + into * slide), x1: Math.max(line, face + into * slide), y0: mid - 1.2, y1: mid + 1.2 });
    } else {
      still.push(upper ? { ...r, y0: mid } : { ...r, y1: mid });
      moving.push(upper ? { ...r, y1: mid } : { ...r, y0: mid });
    }
  }

  // Baskets / Tiers + Clip-on Transverse Wire Separators (6. Separatory, Manual Pages 1 & 7)
  const lowestY = y + 4;
  const highestY = isTall ? y + hh - 18 : y + hh - 22;
  const step = tiers > 1 ? (highestY - lowestY) / (tiers - 1) : 0;
  const baskets: CargoBasketTier[] = [];
  const separators: Box3D[] = [];

  for (let k = 0; k < tiers; k++) {
    const ty = lowestY + k * step;
    const railHeight = k === 0 ? 8.5 : 6;
    const sepZ = (z0 + z1) / 2 + (k % 2 === 0 ? -3 : 3);
    const separator: Box3D = {
      x0: bx - basketW / 2 + 0.15,
      x1: bx + basketW / 2 - 0.15,
      y0: ty + 0.8,
      y1: ty + railHeight + 0.2,
      z0: sepZ - 0.25,
      z1: sepZ + 0.25,
    };
    separators.push(separator);
    baskets.push({
      index: k,
      y: ty,
      base: {
        x0: bx - basketW / 2,
        x1: bx + basketW / 2,
        y0: ty,
        y1: ty + (basketStyle === 'solid' ? 1.2 : 0.6),
        z0,
        z1,
      },
      rail: {
        x0: bx - basketW / 2 + 0.15,
        x1: bx + basketW / 2 - 0.15,
        y0: ty + 0.6,
        y1: ty + railHeight,
        z0: z0 - 0.2,
        z1: z1 + 0.2,
      },
      railHeight,
      separator,
    });
  }

  // Each basket rests on front (2–3 pręt) and rear (16–17 pręt) tier bridges connected to the chassis posts.
  for (const basket of baskets) for (const z of [z0 + 2, z1 - 2]) {
    crossbars.push({ x0: bx - basketW / 2, x1: bx + basketW / 2, y0: basket.base.y0 - .6, y1: basket.base.y0, z0: z - .6, z1: z + .6 });
  }

  // Front Fixing Brackets (2. Mocowania frontu: 103.5 × 36.5 mm, 78 mm screw spacing = ±3.9 cm, "GTV move" cover)
  const screwOffset = CARGO_MOVIX_SPECS.frontBracketScrewSpacing / 2;
  const brackets: CargoBracket[] = bracketHeights.map(by => ({
    y: by,
    at: [cx, by, d] as const,
    screws: [
      [cx - screwOffset, by, d] as const,
      [cx + screwOffset, by, d] as const,
    ],
    width: CARGO_MOVIX_SPECS.frontBracketWidth,
    height: CARGO_MOVIX_SPECS.frontBracketHeight,
    cover: 'GTV move',
  }));

  return {
    isTall,
    tiers,
    basketStyle,
    mount,
    basketW,
    basketD,
    maxLoadKg: CARGO_MOVIX_SPECS.maxLoadKg,
    frame: { uprights, crossbars },
    runners: { bottom: bottomRunner, top: topRunner, length, still, moving },
    slideBrackets,
    baskets,
    separators,
    brackets,
  };
}

/** A front carried by a pull-out frame on its own runners, with baskets hung on it: a cargo pull-out's, and a pantry
 * pull-out's, which is the same mechanism at larder height. Make sets both out the same way. */
export const onPulloutFrame = (b: { readonly name: string } | undefined): boolean => b?.name === 'Cargo front' || b?.name === 'Pantry front';
