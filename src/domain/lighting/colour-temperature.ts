/**
 * The colour of light from its correlated colour temperature, as a lighting designer specifies a lamp (2700 K warm white,
 * 4000 K neutral, 6500 K daylight). Pure: plain numbers, no renderer.
 *
 * Planckian locus in CIE 1931 xy by the cubic fit of Kim et al. (US patent 7024034, 1667–25000 K), to XYZ at equal
 * luminance, to linear sRGB (D65) and scaled so the strongest channel is 1. 6500 K comes out near white, as it should.
 */
export const MIN_KELVIN = 1667, MAX_KELVIN = 25000;

/** Chromaticity (x, y) of a black body at `kelvin`. */
export function planckianXy(kelvin: number): readonly [number, number] {
  const t = Math.min(MAX_KELVIN, Math.max(MIN_KELVIN, kelvin)), t2 = t * t, t3 = t2 * t;
  const x = t <= 4000
    ? -0.2661239e9 / t3 - 0.2343589e6 / t2 + 0.8776956e3 / t + 0.179910
    : -3.0258469e9 / t3 + 2.1070379e6 / t2 + 0.2226347e3 / t + 0.240390;
  const x2 = x * x, x3 = x2 * x;
  const y = t <= 2222 ? -1.1063814 * x3 - 1.34811020 * x2 + 2.18555832 * x - 0.20219683
    : t <= 4000 ? -0.9549476 * x3 - 1.37418593 * x2 + 2.09137015 * x - 0.16748867
    : 3.0817580 * x3 - 5.87338670 * x2 + 3.75112997 * x - 0.37001483;
  return [x, y];
}

/** Linear-light sRGB of a black body at `kelvin`, strongest channel 1. */
export function kelvinToLinearRgb(kelvin: number): readonly [number, number, number] {
  const [x, y] = planckianXy(kelvin), X = x / y, Z = (1 - x - y) / y;
  const rgb = [3.2406 * X - 1.5372 - 0.4986 * Z, -0.9689 * X + 1.8758 + 0.0415 * Z, 0.0557 * X - 0.2040 + 1.0570 * Z].map(c => Math.max(0, c));
  const top = Math.max(...rgb);
  return [rgb[0]! / top, rgb[1]! / top, rgb[2]! / top];
}

const encode = (c: number) => c <= .0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - .055;
/** The same colour as an sRGB number (0xRRGGBB), as the renderer's light settings take it. */
export function kelvinToSrgb(kelvin: number): number {
  const [r, g, b] = kelvinToLinearRgb(kelvin).map(c => Math.round(encode(c) * 255));
  return (r! << 16) | (g! << 8) | b!;
}
export const kelvinToHex = (kelvin: number) => '#' + kelvinToSrgb(kelvin).toString(16).padStart(6, '0');
