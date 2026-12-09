/** The families a person browses wall paint by, worked out from the colour itself so every brand sorts the same way.
 * Lightness, chroma and hue are OKLab's (perceptual): a pale grey and a pale beige differ by hue, not by name. */
export type PaintFamily = 'white' | 'beige' | 'grey' | 'green' | 'blue' | 'yellow' | 'brown' | 'red' | 'purple' | 'dark';

/** Row titles in the order a person looks: whites and soft neutrals first, then colours, darks last. */
export const PAINT_FAMILIES: readonly { readonly id: PaintFamily; readonly title: string }[] = [
  { id: 'white', title: 'Whites' }, { id: 'beige', title: 'Beige & greige' }, { id: 'grey', title: 'Greys' },
  { id: 'green', title: 'Greens' }, { id: 'blue', title: 'Blues' }, { id: 'yellow', title: 'Yellows' },
  { id: 'brown', title: 'Terracotta & browns' }, { id: 'red', title: 'Pinks & reds' }, { id: 'purple', title: 'Purples' },
  { id: 'dark', title: 'Deep & dark' },
];

const linear = (c: number) => (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);

/** OKLab lightness (0 black to 1 white), chroma and hue in degrees of a #rrggbb colour. */
export function oklch(hex: string): { l: number; c: number; h: number } {
  const n = parseInt(hex.slice(1), 16), r = linear((n >> 16 & 255) / 255), g = linear((n >> 8 & 255) / 255), b = linear((n & 255) / 255);
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b);
  const m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b);
  const s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  const L = .2104542553 * l + .793617785 * m - .0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s;
  const B = .0259040371 * l + .7827717662 * m - .808675766 * s;
  return { l: L, c: Math.hypot(A, B), h: (Math.atan2(B, A) * 180 / Math.PI + 360) % 360 };
}

/** Pale and barely tinted reads as white on a wall; below DARK_L a colour reads as deep. Warm neutrals (beige, greige)
 * stay neutral up to a higher chroma than cool ones: a sage is green before a beige is yellow. */
const WHITE = { l: .9, c: .03 }, DARK_L = .45, WARM_NEUTRAL_C = .035, COOL_NEUTRAL_C = .022;
const warm = (h: number) => h >= 40 && h < 115;

export function paintFamily(hex: string): PaintFamily {
  const { l, c, h } = oklch(hex);
  if (l >= WHITE.l && c < WHITE.c) return 'white';
  if (l < DARK_L) return 'dark';
  // Soft neutrals: warm ones (yellow to orange hues) are beige and greige, the rest grey.
  if (c < (warm(h) ? WARM_NEUTRAL_C : COOL_NEUTRAL_C)) return warm(h) && c >= .012 ? 'beige' : 'grey';
  if (h >= 345 || h < 40) return 'red';
  if (h < 75) return 'brown';
  if (h < 120) return 'yellow';
  if (h < 200) return 'green';
  if (h < 290) return 'blue';
  return 'purple';
}
